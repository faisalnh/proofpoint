import { NextResponse } from "next/server";
import { autoAcknowledgeOverdueObservations } from "@/features/observations/server/autoAcknowledgement";

function isAuthorized(request: Request): boolean {
  const secret = process.env.AUTOMATION_SECRET;
  if (!secret) return false;
  const authorization = request.headers.get("authorization");
  return authorization === `Bearer ${secret}`;
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await autoAcknowledgeOverdueObservations();
    return NextResponse.json({ data: result });
  } catch (error) {
    console.error("Observation auto-acknowledgement error:", error);
    return NextResponse.json(
      { error: "Failed to auto-acknowledge observations." },
      { status: 500 },
    );
  }
}
