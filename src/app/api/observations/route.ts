// src/app/api/observations/route.ts
// Milestone 4: Manager observation runtime

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { notifyObservationCreated } from "@/lib/notifications/observation-notifications";
import { randomUUID } from "crypto";
import { parseObservationListQuery } from "@/features/observations/schemas";
import { queryObservationList } from "@/features/observations/server/queries";

// ── GET /api/observations ─────────────────────────────────────────────────────
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = {
    id: session.user.id,
    roles: (session.user as { roles?: string[] }).roles ?? [],
  };

  try {
    const input = parseObservationListQuery(new URL(req.url).searchParams);
    return NextResponse.json(await queryObservationList(user, input));
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("GET /api/observations error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ── POST /api/observations ────────────────────────────────────────────────────
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = {
    id: session.user.id,
    roles: (session.user as { roles?: string[] }).roles ?? [],
  };
  const isAdmin = user.roles.includes("admin");
  const isManager = user.roles.includes("manager");

  if (!isAdmin && !isManager) {
    return NextResponse.json(
      { error: "Only managers can create observations." },
      { status: 403 },
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const staffId = body.staffId?.trim();
    const rubricId = body.rubricId?.trim();
    const workflowId = body.workflowId?.trim();
    const managerId = isAdmin ? body.managerId?.trim() || user.id : user.id;

    if (!staffId || !rubricId) {
      return NextResponse.json(
        { error: "staffId and rubricId are required." },
        { status: 400 },
      );
    }

    if (!isAdmin && staffId === user.id) {
      return NextResponse.json(
        { error: "Managers cannot create observations for themselves." },
        { status: 400 },
      );
    }

    const staff = (await queryOne(
      `SELECT
         u.id,
         u.email,
         p.full_name AS "fullName",
         p.department_id AS "departmentId",
         bool_or(ur.role = 'staff') AS "hasStaffRole"
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       WHERE u.id = $1 AND u.status = 'active'
       GROUP BY u.id, u.email, p.full_name, p.department_id`,
      [staffId],
    )) as any;

    if (!staff) {
      return NextResponse.json(
        { error: "Staff member not found." },
        { status: 404 },
      );
    }

    if (!staff.hasStaffRole) {
      return NextResponse.json(
        { error: "Selected user must have the staff role." },
        { status: 400 },
      );
    }

    if (!isAdmin) {
      const sameDepartment = await queryOne(
        `SELECT 1
         FROM profiles manager_profile
         WHERE manager_profile.user_id = $1
           AND manager_profile.department_id = $2`,
        [user.id, staff.departmentId],
      );

      if (!sameDepartment) {
        return NextResponse.json(
          {
            error:
              "Managers can only create observations for staff in their department.",
          },
          { status: 403 },
        );
      }
    }

    const rubric = (await queryOne(
      `SELECT rt.id, rt.name, rt.template_type AS "templateType",
              json_agg(
                json_build_object(
                  'id', rs.id, 'name', rs.name,
                  'indicators', (
                    SELECT json_agg(json_build_object('id', ri.id, 'name', ri.name))
                    FROM rubric_indicators ri WHERE ri.section_id = rs.id
                  )
                )
              ) FILTER (WHERE rs.id IS NOT NULL) AS sections
       FROM rubric_templates rt
       LEFT JOIN rubric_sections rs ON rs.template_id = rt.id
       WHERE rt.id = $1
       GROUP BY rt.id`,
      [rubricId],
    )) as any;

    if (!rubric) {
      return NextResponse.json({ error: "Rubric not found." }, { status: 404 });
    }

    if (rubric.templateType === "KPI_APPRAISAL") {
      return NextResponse.json(
        { error: "Cannot use a KPI Appraisal rubric for an observation." },
        { status: 400 },
      );
    }

    const assignment = (await queryOne(
      `SELECT rwa.workflow_id AS "workflowId"
       FROM role_workflow_assignments rwa
       JOIN workflow_definitions wd ON wd.id = rwa.workflow_id
       JOIN department_roles dr ON dr.id = rwa.department_role_id
       JOIN profiles sp ON sp.user_id = $1
       JOIN user_roles sur ON sur.user_id = $1 AND sur.role = dr.role
       WHERE rwa.rubric_id = $2
         AND rwa.is_active = true
         AND wd.type = 'CLASSROOM_OBSERVATION'
         AND (dr.department_id = sp.department_id OR dr.department_id IS NULL)
         AND ($3::text IS NULL OR rwa.workflow_id = $3)
       LIMIT 1`,
      [staffId, rubricId, workflowId || null],
    )) as any;

    if (!assignment) {
      return NextResponse.json(
        {
          error:
            "This observation form is not assigned to the selected staff member's role.",
        },
        { status: 403 },
      );
    }

    const obsId = randomUUID();

    const observation = (await queryOne(
      `INSERT INTO observations
         (id, "staffId", "managerId", template_id, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'draft', NOW(), NOW())
       RETURNING *`,
      [obsId, staffId, managerId, rubricId],
    )) as any;

    if (!observation) {
      return NextResponse.json(
        { error: "Failed to create observation." },
        { status: 500 },
      );
    }

    await queryOne(
      `INSERT INTO observation_updates
         (id, observation_id, updated_by_id, status_from, status_to, event_type, notes, created_at)
       VALUES ($1, $2, $3, NULL, 'draft', 'created', $4, NOW())
       RETURNING id`,
      [randomUUID(), obsId, user.id, "Observation created"],
    );

    const sections = rubric.sections ?? [];
    const indicators = sections.flatMap((s: any) => s.indicators ?? []);
    for (const indicator of indicators) {
      await queryOne(
        `INSERT INTO observation_answers (id, observation_id, indicator_id, score, note)
         VALUES ($1, $2, $3, 0, '')
         ON CONFLICT (observation_id, indicator_id) DO NOTHING`,
        [randomUUID(), obsId, indicator.id],
      ).catch(() => {});
    }

    await notifyObservationCreated(
      staff.email,
      staff.fullName || staff.email,
      rubric.name,
      obsId,
    ).catch((err: unknown) => console.error("Notification error:", err));

    return NextResponse.json(observation, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("POST /api/observations error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
