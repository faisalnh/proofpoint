// src/app/api/observations/[id]/submit/route.ts
// Milestone 4: Only the manager who owns the observation can submit it.
// On submit, status moves draft → submitted, and staff is notified.

import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pool, query, queryOne } from "@/lib/db";
import { getObservationPermissions } from "@/features/observations/server/permissions";
import { assertObservationTransition } from "@/features/observations/server/lifecycle";
import { findIncompleteRequiredIndicators } from "@/features/observations/server/validation";
import type {
  ObservationIndicatorForProgress,
  ObservationQuestionType,
} from "@/features/observations/types";
import { notifyObservationSubmitted } from "@/lib/notifications/observation-notifications";
import { randomUUID } from "crypto";

export async function PATCH(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const user = {
      id: session.user.id,
      roles: (session.user as any).roles ?? [],
    };
    const isAdmin = user.roles.includes("admin");
    const { id } = await params;

    // Load observation
    const observation = (await queryOne(
      `SELECT o.id, o."staffId", o."managerId", o.template_id AS "templateId", o.status,
              su.email as staff_email, sp.full_name as staff_name,
              rt.name as rubric_name
       FROM observations o
       LEFT JOIN users su ON su.id = o."staffId"
       LEFT JOIN profiles sp ON sp.user_id = su.id
       LEFT JOIN rubric_templates rt ON rt.id = o.template_id
       WHERE o.id = $1`,
      [id],
    )) as any;

    if (!observation)
      return NextResponse.json(
        { error: "Observation not found." },
        { status: 404 },
      );

    const permissions = getObservationPermissions(user, {
      status: observation.status,
      staffId: String(observation.staffId),
      managerId: observation.managerId ? String(observation.managerId) : null,
    });

    if (!permissions.canSubmit)
      return NextResponse.json(
        {
          error:
            observation.status === "draft"
              ? "Forbidden: only the assigned manager can submit this observation."
              : "Only draft observations can be submitted.",
        },
        { status: observation.status === "draft" ? 403 : 400 },
      );

    assertObservationTransition("draft", "submitted");

    const indicatorRows = (await query(
      `SELECT
         rs.id AS section_id,
         rs.name AS section_name,
         ri.id AS indicator_id,
         ri.name AS indicator_name,
         ri.question_type,
         ri.is_required,
         ri.score_options,
         oa.score,
         oa.text_value,
         oa.selected_option
       FROM rubric_sections rs
       JOIN rubric_indicators ri ON ri.section_id = rs.id
       LEFT JOIN observation_answers oa
         ON oa.observation_id = $1 AND oa.indicator_id = ri.id
       WHERE rs.template_id = $2
       ORDER BY rs.sort_order ASC, ri.sort_order ASC`,
      [id, observation.templateId],
    )) as any[];

    const indicators: ObservationIndicatorForProgress[] = indicatorRows.map(
      (row) => ({
        id: row.indicator_id,
        name: row.indicator_name,
        sectionId: row.section_id,
        sectionName: row.section_name,
        questionType: (row.question_type ?? "SCALE") as ObservationQuestionType,
        isRequired: row.is_required ?? true,
        scoreOptions: row.score_options ?? [],
        answer: {
          score: row.score,
          textValue: row.text_value,
          selectedOption: row.selected_option,
        },
      }),
    );
    const incomplete = findIncompleteRequiredIndicators(indicators);

    if (incomplete.length > 0) {
      return NextResponse.json(
        {
          error: "Observation is incomplete.",
          code: "INCOMPLETE_REQUIRED_INDICATORS",
          incomplete,
        },
        { status: 422 },
      );
    }

    const client = await pool.connect();
    let updated: Record<string, unknown>;
    try {
      await client.query("BEGIN");
      const updateResult = await client.query<Record<string, unknown>>(
        `UPDATE observations
         SET status = 'submitted',
             submitted_at = NOW(),
             acknowledged_at = NULL,
             updated_at = NOW()
         WHERE id = $1 AND status = 'draft'
         RETURNING *`,
        [id],
      );
      const updatedRow = updateResult.rows[0];
      if (!updatedRow) throw new Error("Observation status changed before submit.");
      updated = updatedRow;

      await client.query(
        `INSERT INTO observation_updates
           (id, observation_id, updated_by_id, status_from, status_to, event_type, notes, created_at)
         VALUES ($1, $2, $3, 'draft', 'submitted', 'submitted', $4, NOW())`,
        [
          randomUUID(),
          id,
          user.id,
          `Submitted by ${isAdmin ? "admin" : "manager"}`,
        ],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    // Notify staff
    await notifyObservationSubmitted(
      observation.staff_email,
      observation.staff_name ?? observation.staff_email,
      observation.rubric_name ?? "Observation",
      id,
    ).catch((err: unknown) => console.error("Submit notification error:", err));

    return NextResponse.json({
      ...updated,
      permissions: getObservationPermissions(user, {
        status: "submitted",
        staffId: String(observation.staffId),
        managerId: observation.managerId ? String(observation.managerId) : null,
      }),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("PATCH /api/observations/[id]/submit error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
