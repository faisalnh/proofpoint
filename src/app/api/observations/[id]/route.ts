// src/app/api/observations/[id]/route.ts
// Milestone 5: includes audit trail (observation_updates) in response
// so manager/admin can see acknowledgement status history.

import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { getObservationPermissions } from "@/features/observations/server/permissions";
import { normalizeObservationStatus } from "@/features/observations/server/lifecycle";
import { calculateObservationProgress } from "@/features/observations/server/validation";
import type {
  ObservationDetail,
  ObservationDetailResponse,
  ObservationIndicatorForProgress,
  ObservationQuestionType,
  ObservationRubricSection,
  ObservationStatus,
  ObservationStatusInput,
} from "@/features/observations/types";

interface ObservationRow {
  id: string;
  staffId: string;
  managerId: string | null;
  templateId: string;
  status: ObservationStatusInput;
  title: string | null;
  description: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  observationDate: Date | string | null;
  dueAt: Date | string | null;
  reopenedAt: Date | string | null;
  submittedAt: Date | string | null;
  acknowledgedAt: Date | string | null;
  staff_id: string | null;
  staff_email: string | null;
  staff_name: string | null;
  staff_department_id: string | null;
  staff_department_name: string | null;
  manager_id: string | null;
  manager_email: string | null;
  manager_name: string | null;
}

interface RubricSectionRow {
  section_id: string;
  section_name: string;
  weight: number | string | null;
  section_order: number | null;
  indicator_id: string | null;
  indicator_name: string | null;
  indicator_description: string | null;
  evidence_guidance: string | null;
  indicator_order: number | null;
  question_type: string | null;
  score_options: unknown;
  is_required: boolean | null;
}

interface AnswerRow {
  id: string;
  indicator_id: string;
  observation_id: string;
  score: number | null;
  note: string | null;
  evidence: string | null;
  text_value: string | null;
  selected_option: string | null;
  selected_options: unknown;
  created_at: Date | string;
  updated_at: Date | string;
}

interface AuditRow {
  id: string;
  statusFrom: string | null;
  statusTo: string;
  eventType: string;
  notes: string | null;
  createdAt: Date | string;
  updater_id: string | null;
  updater_email: string | null;
  updater_name: string | null;
}

function serializeDate(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

function serializeNullableDate(value: Date | string | null): string | null {
  return value ? serializeDate(value) : null;
}

function observationStatus(value: string): ObservationStatus {
  return normalizeObservationStatus(value as ObservationStatusInput);
}

function questionType(value: string | null): ObservationQuestionType {
  return value === "TEXT" || value === "CHOICE" ? value : "SCALE";
}

function stringOptions(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((option): option is string => typeof option === "string")
    : [];
}

function hasIndicator(
  row: RubricSectionRow,
): row is RubricSectionRow & { indicator_id: string; indicator_name: string } {
  return Boolean(row.indicator_id && row.indicator_name);
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const user = {
      id: session.user.id as string,
      roles: ((session.user as { roles?: string[] }).roles ?? []) as string[],
    };
    const { id } = await params;

    const observation = await queryOne<ObservationRow>(
      `SELECT
         o.id,
         o."staffId",
         o."managerId",
         o.template_id     AS "templateId",
         o.status,
         o.title,
         o.description,
         o.created_at      AS "createdAt",
         o.updated_at      AS "updatedAt",
         o.observation_date AS "observationDate",
         o.due_at          AS "dueAt",
         o.reopened_at     AS "reopenedAt",
         o.submitted_at    AS "submittedAt",
         o.acknowledged_at AS "acknowledgedAt",
         su.id             AS staff_id,
         su.email          AS staff_email,
         sp.full_name      AS staff_name,
         sp.department_id  AS staff_department_id,
         sd.name           AS staff_department_name,
         mu.id             AS manager_id,
         mu.email          AS manager_email,
         mp.full_name      AS manager_name
       FROM observations o
       LEFT JOIN users su       ON su.id = o."staffId"
       LEFT JOIN profiles sp    ON sp.user_id = su.id
       LEFT JOIN departments sd ON sd.id = sp.department_id
       LEFT JOIN users mu       ON mu.id = o."managerId"
       LEFT JOIN profiles mp ON mp.user_id = mu.id
       WHERE o.id = $1`,
      [id],
    );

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

    if (!permissions.canViewRecord)
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });

    // ── Rubric sections + indicators ──────────────────────────────────────────
    const rubricSections = await query<RubricSectionRow>(
      `SELECT
         rs.id             AS section_id,
         rs.name           AS section_name,
         rs.weight,
         rs.sort_order     AS section_order,
         ri.id             AS indicator_id,
         ri.name           AS indicator_name,
         ri.description    AS indicator_description,
         ri.evidence_guidance,
         ri.sort_order     AS indicator_order,
         ri.question_type,
         ri.score_options,
         ri.is_required
       FROM rubric_sections rs
       LEFT JOIN rubric_indicators ri ON ri.section_id = rs.id
       WHERE rs.template_id = $1
       ORDER BY rs.sort_order ASC, ri.sort_order ASC`,
      [observation.templateId],
    );

    const rubricName = await queryOne<{ name: string }>(
      `SELECT name FROM rubric_templates WHERE id = $1`,
      [observation.templateId],
    );

    const sectionsMap: Record<string, ObservationRubricSection> = {};
    for (const row of rubricSections) {
      if (!sectionsMap[row.section_id]) {
        sectionsMap[row.section_id] = {
          id: row.section_id,
          name: row.section_name,
          weight: row.weight == null ? null : Number(row.weight),
          sortOrder: Number(row.section_order ?? 0),
          indicators: [],
        };
      }
      if (row.indicator_id) {
        sectionsMap[row.section_id].indicators.push({
          id: row.indicator_id,
          name: row.indicator_name ?? "Untitled indicator",
          description: row.indicator_description,
          evidenceGuidance: row.evidence_guidance,
          sortOrder: Number(row.indicator_order ?? 0),
          questionType: questionType(row.question_type),
          scoreOptions: stringOptions(row.score_options),
          isRequired: row.is_required ?? true,
        });
      }
    }

    // ── Answers ───────────────────────────────────────────────────────────────
    const answers = permissions.canViewResponses
      ? await query<AnswerRow>(
          `SELECT * FROM observation_answers WHERE observation_id = $1`,
          [id],
        )
      : [];

    const normalizedAnswers = answers.map((answer) => ({
      id: answer.id,
      indicatorId: answer.indicator_id,
      observationId: answer.observation_id,
      score: answer.score,
      note: answer.note,
      evidence: answer.evidence,
      textValue: answer.text_value,
      selectedOption: answer.selected_option,
      selectedOptions: stringOptions(answer.selected_options).length
        ? stringOptions(answer.selected_options)
        : null,
      createdAt: serializeDate(answer.created_at),
      updatedAt: serializeDate(answer.updated_at),
    }));

    const answersByIndicator = new Map(
      normalizedAnswers.map((answer) => [answer.indicatorId, answer]),
    );
    const progressIndicators: ObservationIndicatorForProgress[] =
      rubricSections
        .filter(hasIndicator)
        .map((row) => ({
          id: row.indicator_id,
          name: row.indicator_name,
          sectionId: row.section_id,
          sectionName: row.section_name,
          questionType: questionType(row.question_type),
          isRequired: row.is_required ?? true,
          scoreOptions: stringOptions(row.score_options),
          answer: answersByIndicator.get(row.indicator_id) ?? null,
        }));
    const progress = permissions.canViewResponses
      ? calculateObservationProgress(progressIndicators)
      : null;

    // ── Audit trail (Milestone 5 AC: manager/admin can see acknowledgement status) ──
    const auditRows = await query<AuditRow>(
      `SELECT
         ou.id,
         ou.status_from  AS "statusFrom",
         ou.status_to    AS "statusTo",
         ou.event_type   AS "eventType",
         ou.notes,
         ou.created_at   AS "createdAt",
         u.id            AS updater_id,
         u.email         AS updater_email,
         p.full_name     AS updater_name
       FROM observation_updates ou
       LEFT JOIN users u    ON u.id = ou.updated_by_id
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE ou.observation_id = $1
       ORDER BY ou.created_at ASC`,
      [id],
    );

    const auditTrail = auditRows.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      statusFrom: row.statusFrom ? observationStatus(row.statusFrom) : null,
      statusTo: observationStatus(row.statusTo),
      notes: row.notes,
      createdAt: serializeDate(row.createdAt),
      updatedBy: row.updater_id
        ? {
            id: row.updater_id,
            email: row.updater_email ?? "",
            profile: { fullName: row.updater_name },
          }
        : null,
    }));
    if (!auditTrail.some((entry) => entry.eventType === "created")) {
      auditTrail.unshift({
        id: `created-${observation.id}`,
        eventType: "created",
        statusFrom: null,
        statusTo: "draft",
        notes: "Observation created",
        createdAt: serializeDate(observation.createdAt),
        updatedBy: null,
      });
    }

    const observationDetail: ObservationDetail = {
      id: String(observation.id),
      staffId: String(observation.staffId),
      managerId: observation.managerId ? String(observation.managerId) : null,
      templateId: String(observation.templateId),
      status: normalizeObservationStatus(
        observation.status,
        observation.acknowledgedAt,
      ),
      title: observation.title,
      description: observation.description,
      createdAt: serializeDate(observation.createdAt),
      updatedAt: serializeDate(observation.updatedAt),
      observationDate: serializeNullableDate(observation.observationDate),
      dueAt: serializeNullableDate(observation.dueAt),
      reopenedAt: serializeNullableDate(observation.reopenedAt),
      submittedAt: serializeNullableDate(observation.submittedAt),
      acknowledgedAt: serializeNullableDate(observation.acknowledgedAt),
      staff: observation.staff_id
        ? {
            id: observation.staff_id,
            email: observation.staff_email ?? "",
            profile: {
              fullName: observation.staff_name,
              department: observation.staff_department_id
                ? {
                    id: observation.staff_department_id,
                    name: observation.staff_department_name ?? "Unassigned",
                  }
                : null,
            },
          }
        : null,
      manager: observation.manager_id
        ? {
            id: observation.manager_id,
            email: observation.manager_email ?? "",
            profile: { fullName: observation.manager_name },
          }
        : null,
      rubric: {
        id: observation.templateId,
        name: rubricName?.name ?? "",
        sections: Object.values(sectionsMap),
      },
      ...(permissions.canViewResponses ? { answers: normalizedAnswers } : {}),
      activity: auditTrail,
      progress,
    };

    const response: ObservationDetailResponse = {
      observation: observationDetail,
      permissions,
    };
    return NextResponse.json(response);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("GET /api/observations/[id] error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
