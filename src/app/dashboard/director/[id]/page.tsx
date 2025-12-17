import { auth } from "@/auth";
import { finalizeDirectorReview } from "@/app/dashboard/actions";
import ScoreComparison from "@/components/dashboard/score-comparison";
import { prisma } from "@/lib/prisma";
import { Role, SubmissionStatus } from "@prisma/client";
import { redirect } from "next/navigation";

type Params = {
  id: string;
};

type Section = {
  title: string;
  indicators: { code: string; label: string; weight?: number }[];
};

export default async function DirectorReviewPage({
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

  const isDirector =
    submission.directorId === session.user.id ||
    session.user.role === Role.DIRECTOR;
  if (!isDirector) {
    redirect("/dashboard");
  }

  const sections = submission.rubricTemplate
    .sections as unknown as Section[];
  const canFinalize = submission.status === SubmissionStatus.DIRECTOR_ACK;

  return (
    <main className="min-h-screen bg-base-200 px-4 py-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-base-content/60">Director review</p>
            <h1 className="text-3xl font-semibold">
              {submission.owner.name ?? submission.owner.email}
            </h1>
            <p className="text-sm text-base-content/60">
              Manager: {submission.manager?.name ?? "Unassigned"}
            </p>
          </div>
          <div className="badge badge-secondary">
            {submission.status.replace("_", " ")}
          </div>
        </header>

        <ScoreComparison sections={sections} scores={submission.scores} />

        <div className="card bg-base-100 shadow">
          <div className="card-body gap-4">
            {canFinalize ? (
              <form action={finalizeDirectorReview} className="flex gap-3">
                <input type="hidden" name="submissionId" value={submission.id} />
                <button type="submit" className="btn btn-primary">
                  Approve & finalize
                </button>
                <a href="/dashboard" className="btn btn-ghost">
                  Cancel
                </a>
              </form>
            ) : submission.status === SubmissionStatus.MANAGER_REVIEW ? (
              <div className="alert alert-info">
                <span>Waiting for staff acknowledgment.</span>
              </div>
            ) : submission.status === SubmissionStatus.FINALIZED ? (
              <div className="alert alert-success">
                <span>Already finalized.</span>
              </div>
            ) : (
              <div className="alert alert-info">
                <span>Not ready for director approval.</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
