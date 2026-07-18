import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { observationListQuerySchema } from "@/features/observations/schemas";
import { queryObservationList } from "@/features/observations/server/queries";
import {
  OBSERVATION_ATTENTION_LIMIT,
  OBSERVATION_RECENT_LIMIT,
} from "@/features/observations/config";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const actor = {
    id: session.user.id,
    roles: (session.user as { roles?: string[] }).roles ?? [],
  };

  try {
    const base = observationListQuerySchema.parse({ page: 1, pageSize: 10 });
    const [summaryResult, needsAttentionResult, recentResult] = await Promise.all([
      queryObservationList(actor, base),
      queryObservationList(actor, {
        ...base,
        pageSize: 10,
        actionRequired: "true",
        sort: "due_asc",
      }),
      queryObservationList(actor, {
        ...base,
        pageSize: 10,
        sort: "updated_desc",
      }),
    ]);

    return NextResponse.json({
      counts: summaryResult.summary,
      needsAttention: needsAttentionResult.data.slice(
        0,
        OBSERVATION_ATTENTION_LIMIT,
      ),
      recent: recentResult.data.slice(0, OBSERVATION_RECENT_LIMIT),
      pipeline: [
        { status: "draft", count: summaryResult.summary.draft },
        {
          status: "submitted",
          count: summaryResult.summary.awaitingAcknowledgement,
        },
        { status: "acknowledged", count: summaryResult.summary.completed },
      ],
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("GET /api/observations/summary error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
