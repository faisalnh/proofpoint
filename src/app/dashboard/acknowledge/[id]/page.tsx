import { auth } from "@/auth";
import { acknowledgeManagerReview } from "@/app/dashboard/actions";
import ScoreComparison from "@/components/dashboard/score-comparison";
import { prisma } from "@/lib/prisma";
import { SubmissionStatus } from "@prisma/client";
import { redirect } from "next/navigation";

type Params = {
  id: string;
};

type Section = {
  title: string;
  indicators: { code: string; label: string; weight?: number }[];
};

export default async function AcknowledgePage({
  params,
}: {
  params: Promise<Params>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  const { id } = await params;
  if (!id) {
    redirect("/dashboard");
  }

  const submission = await prisma.submission.findUnique({
    where: { id },
    include: {
      owner: true,
      manager: true,
      director: true,
      rubricTemplate: true,
      scores: { include: { evidences: true }, orderBy: { createdAt: "asc" } },
    },
  });

  if (!submission) {
    redirect("/dashboard");
  }

  if (submission.ownerId !== session.user.id) {
    redirect("/dashboard");
  }

  const sections = submission.rubricTemplate.sections as unknown as Section[];
  const canAcknowledge = submission.status === SubmissionStatus.MANAGER_REVIEW;
  const alreadyAcknowledged =
    submission.status === SubmissionStatus.DIRECTOR_ACK ||
    submission.status === SubmissionStatus.FINALIZED;

  return (
    <main className="min-h-screen bg-base-200 px-4 py-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-base-content/60">Staff acknowledgment</p>
            <h1 className="text-3xl font-semibold">
              {submission.owner.name ?? submission.owner.email}
            </h1>
            <p className="text-sm text-base-content/60">
              Manager: {submission.manager?.name ?? "Unassigned"} · Director:{" "}
              {submission.director?.name ?? "Unassigned"}
            </p>
          </div>
          <div className="badge badge-primary">
            {submission.status.replace("_", " ")}
          </div>
        </header>

        <ScoreComparison sections={sections} scores={submission.scores} />

        <div className="card bg-base-100 shadow">
          <div className="card-body gap-4">
            {alreadyAcknowledged ? (
              <div className="alert alert-success">
                <span>You have acknowledged this review.</span>
              </div>
            ) : canAcknowledge ? (
              <div className="space-y-3">
                <p>
                  Confirm you&apos;ve reviewed your manager&apos;s appraisal.
                  You can still discuss changes before director review.
                </p>
                <form action={acknowledgeManagerReview} className="flex gap-3">
                  <input
                    type="hidden"
                    name="submissionId"
                    value={submission.id}
                  />
                  <button type="submit" className="btn btn-primary">
                    Acknowledge manager review
                  </button>
                  <a href="/dashboard" className="btn btn-ghost">
                    Cancel
                  </a>
                </form>
              </div>
            ) : (
              <div className="alert alert-info">
                <span>
                  Waiting for manager review before you can acknowledge.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
