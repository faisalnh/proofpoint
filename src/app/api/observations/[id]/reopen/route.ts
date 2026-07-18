import { randomUUID } from "crypto";
import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { pool, queryOne } from "@/lib/db";
import { assertObservationTransition } from "@/features/observations/server/lifecycle";
import { getObservationPermissions } from "@/features/observations/server/permissions";
import type { ObservationStatus } from "@/features/observations/types";

export async function PATCH(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const user = {
      id: session.user.id as string,
      roles: ((session.user as { roles?: string[] }).roles ?? []) as string[],
    };
    const { id } = await params;
    const observation = (await queryOne(
      `SELECT id, "staffId", "managerId", status
       FROM observations
       WHERE id = $1`,
      [id],
    )) as {
      id: string;
      staffId: string;
      managerId: string | null;
      status: ObservationStatus;
    } | null;

    if (!observation) {
      return NextResponse.json(
        { error: "Observation not found." },
        { status: 404 },
      );
    }

    const permissions = getObservationPermissions(user, observation);
    if (!permissions.canReopen) {
      return NextResponse.json(
        { error: "Only admins can reopen submitted or completed observations." },
        { status: 403 },
      );
    }

    assertObservationTransition(observation.status, "draft");

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const updateResult = await client.query(
        `UPDATE observations
         SET status = 'draft',
             reopened_at = NOW(),
             submitted_at = NULL,
             acknowledged_at = NULL,
             updated_at = NOW()
         WHERE id = $1 AND status = $2
         RETURNING id`,
        [id, observation.status],
      );
      if (!updateResult.rows[0]) {
        throw new Error("Observation status changed before reopen.");
      }

      await client.query(
        `INSERT INTO observation_updates
           (id, observation_id, updated_by_id, status_from, status_to, event_type, notes, created_at)
         VALUES ($1, $2, $3, $4, 'draft', 'reopened', $5, NOW())`,
        [
          randomUUID(),
          id,
          user.id,
          observation.status,
          "Reopened by admin for revision",
        ],
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return NextResponse.json({ id, status: "draft" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("PATCH /api/observations/[id]/reopen error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
