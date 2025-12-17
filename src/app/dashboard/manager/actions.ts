"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { scoresWithEvidenceSchema, type ScoreInput } from "@/lib/validation/evidence";
import { ScoreKind, SubmissionStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";

type ManagerPayload = {
  submissionId: string;
  status: SubmissionStatus;
  scores: ScoreInput[];
};

export async function managerSubmitReview(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Unauthorized" };

  const raw = formData.get("payload");
  if (typeof raw !== "string") return { error: "Invalid payload" };

  let parsed: ManagerPayload;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Malformed payload" };
  }

  const submission = await prisma.submission.findUnique({
    where: { id: parsed.submissionId },
  });
  if (!submission) return { error: "Submission not found" };

  // Authz: manager or director
  const canReview =
    submission.managerId === session.user.id ||
    submission.directorId === session.user.id;
  if (!canReview) return { error: "Forbidden" };

  let managerScores: ScoreInput[];
  try {
    managerScores = scoresWithEvidenceSchema.parse(parsed.scores);
  } catch (err) {
    if (err instanceof Error) return { error: err.message };
    return { error: "Invalid scores" };
  }

  try {
    await prisma.score.deleteMany({
      where: {
        submissionId: submission.id,
        kind: ScoreKind.MANAGER,
      },
    });

    await prisma.score.createMany({
      data: managerScores.map((score) => ({
        submissionId: submission.id,
        kind: ScoreKind.MANAGER,
        sectionTitle: score.sectionTitle,
        indicatorCode: score.indicatorCode,
        indicatorLabel: score.indicatorLabel,
        value: score.value,
        comment: score.comment ?? null,
      })),
    });

    await prisma.submission.update({
      where: { id: submission.id },
      data: {
        status: parsed.status ?? SubmissionStatus.MANAGER_REVIEW,
        reviewedAt: new Date(),
      },
    });
  } catch (err) {
    console.error("[managerSubmitReview] failed", err);
    return { error: "Unable to save review" };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}
