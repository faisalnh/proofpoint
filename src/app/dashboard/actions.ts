"use server";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  scoreInputSchema,
  scoresWithEvidenceSchema,
  type ScoreInput,
} from "@/lib/validation/evidence";
import { ScoreKind, SubmissionStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

type SavePayload = {
  templateId: string;
  managerId?: string | null;
  directorId?: string | null;
  scores: ScoreInput[];
};

const mapScoreToCreate = (score: ScoreInput) => ({
  kind: ScoreKind.SELF,
  sectionTitle: score.sectionTitle,
  indicatorCode: score.indicatorCode,
  indicatorLabel: score.indicatorLabel,
  value: score.value,
  comment: score.comment ?? null,
  evidences: {
    create: score.evidences.map((evidence) => ({
      description: evidence.description,
      url: evidence.url ?? null,
    })),
  },
});

export async function saveSelfAssessment(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "Unauthorized" };
  }

  const raw = formData.get("payload");
  if (typeof raw !== "string") {
    return { error: "Invalid payload" };
  }

  let parsed: SavePayload;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Malformed payload" };
  }
  if (!parsed.templateId) {
    return { error: "Template is required" };
  }

  let validatedScores: ScoreInput[];
  try {
    validatedScores = scoresWithEvidenceSchema.parse(parsed.scores);
  } catch (err) {
    if (err instanceof Error) {
      return { error: err.message };
    }
    return { error: "Invalid scores" };
  }

  const template = await prisma.rubricTemplate.findUnique({
    where: { id: parsed.templateId },
  });
  if (!template) {
    return { error: "Template not found" };
  }

  const existing = await prisma.submission.findFirst({
    where: {
      ownerId: session.user.id,
      rubricTemplateId: parsed.templateId,
      status: {
        in: [
          SubmissionStatus.DRAFT,
          SubmissionStatus.SUBMITTED,
          SubmissionStatus.MANAGER_REVIEW,
        ],
      },
    },
    select: { id: true },
  });

  const baseData = {
    managerId: parsed.managerId ?? null,
    directorId: parsed.directorId ?? null,
    rubricTemplateId: parsed.templateId,
    status: SubmissionStatus.SUBMITTED,
    submittedAt: new Date(),
    scores: {
      deleteMany: {},
      create: validatedScores.map(mapScoreToCreate),
    },
  };

  try {
    const submission = existing
      ? await prisma.submission.update({
          where: { id: existing.id },
          data: baseData,
        })
      : await prisma.submission.create({
          data: {
            ...baseData,
            ownerId: session.user.id,
          },
        });

    revalidatePath("/dashboard");
    return { submissionId: submission.id };
  } catch (err) {
    console.error("[saveSelfAssessment] failed", err);
    return { error: "Unable to save submission. Please try again." };
  }
}

export async function parseScoreInput(input: unknown) {
  return scoreInputSchema.parse(input);
}

export async function acknowledgeManagerReview(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "Unauthorized" };
  }

  const submissionId = formData.get("submissionId");
  if (typeof submissionId !== "string") {
    return { error: "Invalid submission" };
  }

  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
  });
  if (!submission) {
    return { error: "Submission not found" };
  }
  if (submission.ownerId !== session.user.id) {
    return { error: "Forbidden" };
  }
  if (submission.status !== SubmissionStatus.MANAGER_REVIEW) {
    return { error: "Not ready for acknowledgment" };
  }

  await prisma.submission.update({
    where: { id: submissionId },
    data: {
      status: SubmissionStatus.DIRECTOR_ACK,
      reviewedAt: submission.reviewedAt ?? new Date(),
    },
  });

  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function finalizeDirectorReview(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "Unauthorized" };
  }

  const submissionId = formData.get("submissionId");
  if (typeof submissionId !== "string") {
    return { error: "Invalid submission" };
  }

  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
  });
  if (!submission) {
    return { error: "Submission not found" };
  }

  const isDirector =
    submission.directorId === session.user.id ||
    session.user.role === "DIRECTOR";
  if (!isDirector) {
    return { error: "Forbidden" };
  }
  if (submission.status !== SubmissionStatus.DIRECTOR_ACK) {
    return { error: "Waiting for staff acknowledgment" };
  }

  await prisma.submission.update({
    where: { id: submissionId },
    data: {
      status: SubmissionStatus.FINALIZED,
      finalizedAt: new Date(),
    },
  });

  revalidatePath("/dashboard");
  redirect("/dashboard");
}
