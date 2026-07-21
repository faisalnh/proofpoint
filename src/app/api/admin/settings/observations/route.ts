import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  autoAcknowledgeOverdueObservations,
  getObservationAutoAcknowledgementSettings,
  saveObservationAutoAcknowledgementSettings,
} from "@/features/observations/server/autoAcknowledgement";

async function requireAdmin() {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "Unauthorized", status: 401 as const };
  }
  const roles = (session.user as { roles?: string[] }).roles ?? [];
  if (!roles.includes("admin")) {
    return { error: "Forbidden", status: 403 as const };
  }
  return { session };
}

export async function GET() {
  const admin = await requireAdmin();
  if ("error" in admin) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  try {
    const settings = await getObservationAutoAcknowledgementSettings();
    return NextResponse.json({ data: settings });
  } catch (error) {
    console.error("Observation settings GET error:", error);
    return NextResponse.json(
      { error: "Failed to load observation settings." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const admin = await requireAdmin();
  if ("error" in admin) {
    return NextResponse.json({ error: admin.error }, { status: admin.status });
  }

  try {
    const body = (await request.json()) as {
      enabled?: unknown;
      days?: unknown;
      applyNow?: unknown;
    };
    if (typeof body.enabled !== "boolean") {
      return NextResponse.json(
        { error: "enabled must be a boolean." },
        { status: 400 },
      );
    }
    const days = Number(body.days);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      return NextResponse.json(
        { error: "days must be an integer between 1 and 3650." },
        { status: 400 },
      );
    }

    const settings = await saveObservationAutoAcknowledgementSettings(
      { enabled: body.enabled, days },
      admin.session.user.id,
    );
    const result = body.applyNow
      ? await autoAcknowledgeOverdueObservations()
      : null;

    return NextResponse.json({
      data: {
        ...settings,
        processed: result?.processed ?? 0,
      },
    });
  } catch (error) {
    console.error("Observation settings PUT error:", error);
    return NextResponse.json(
      { error: "Failed to save observation settings." },
      { status: 500 },
    );
  }
}
