import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SubmissionStatus } from "@prisma/client";
import { redirect } from "next/navigation";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/sign-in");
  }

  const submissions = await prisma.submission.findMany({
    where: { ownerId: session.user.id },
    include: {
      rubricTemplate: true,
    },
    orderBy: { updatedAt: "desc" },
  });

  const reviewables =
    session.user.role === "MANAGER" || session.user.role === "DIRECTOR"
      ? await prisma.submission.findMany({
          where: {
            OR: [
              { managerId: session.user.id },
              { directorId: session.user.id },
            ],
          },
          include: {
            owner: true,
            rubricTemplate: true,
          },
          orderBy: { updatedAt: "desc" },
        })
      : [];

  return (
    <main className="min-h-screen bg-base-200 px-6 py-12">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
        <div className="card bg-base-100 shadow-xl">
          <div className="card-body">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm text-base-content/60">Signed in as</p>
                <h1 className="text-2xl font-semibold">
                  {session.user.name ?? session.user.email}
                </h1>
                <p className="text-sm text-base-content/60">
                  {session.user.title ?? "Role"} · {session.user.role}
                  {session.user.department
                    ? ` · ${session.user.department}`
                    : ""}
                </p>
              </div>
              <div className="badge badge-secondary">{session.user.role}</div>
            </div>
          </div>
        </div>

        <div className="card bg-base-100 shadow">
          <div className="card-body gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="card-title">Your submissions</h2>
              <a
                href="/dashboard/self-assessment"
                className="btn btn-primary btn-sm"
              >
                New self-assessment
              </a>
            </div>
            {submissions.length === 0 ? (
              <div className="alert alert-info">
                <span>
                  No submissions yet. Start a self-assessment to begin.
                </span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Template</th>
                      <th>Status</th>
                      <th>Updated</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {submissions.map((submission) => (
                      <tr key={submission.id}>
                        <td>
                          <div className="font-semibold">
                            {submission.rubricTemplate.name}
                          </div>
                          <div className="text-sm text-base-content/60">
                            Role: {submission.rubricTemplate.role}
                          </div>
                        </td>
                        <td>
                          <div className="badge badge-outline">
                            {submission.status === SubmissionStatus.SUBMITTED
                              ? "Submitted"
                              : submission.status ===
                                  SubmissionStatus.MANAGER_REVIEW
                                ? "Manager review"
                                : submission.status ===
                                    SubmissionStatus.FINALIZED
                                  ? "Finalized"
                                  : submission.status}
                          </div>
                        </td>
                        <td className="text-sm text-base-content/70">
                          {new Date(submission.updatedAt).toLocaleString()}
                        </td>
                        <td>
                          <a
                            href={
                              submission.status ===
                                SubmissionStatus.MANAGER_REVIEW ||
                              submission.status ===
                                SubmissionStatus.DIRECTOR_ACK ||
                              submission.status === SubmissionStatus.FINALIZED
                                ? `/dashboard/acknowledge/${submission.id}`
                                : "/dashboard/self-assessment"
                            }
                            className="btn btn-ghost btn-xs"
                          >
                            View
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {reviewables.length > 0 && (
          <div className="card bg-base-100 shadow">
            <div className="card-body gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="card-title">Review queue</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Staff</th>
                      <th>Template</th>
                      <th>Status</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {reviewables.map((submission) => {
                      const reviewLink =
                        submission.directorId === session.user.id ||
                        session.user.role === "DIRECTOR"
                          ? `/dashboard/director/${submission.id}`
                          : `/dashboard/manager/${submission.id}`;
                      return (
                        <tr key={submission.id}>
                          <td>
                            <div className="font-semibold">
                              {submission.owner.name ?? submission.owner.email}
                            </div>
                            <div className="text-sm text-base-content/60">
                              {submission.owner.title ?? "Staff"} ·{" "}
                              {submission.owner.department ?? "Dept"}
                            </div>
                          </td>
                          <td>{submission.rubricTemplate.name}</td>
                          <td>
                            <div className="badge badge-outline">
                              {submission.status}
                            </div>
                          </td>
                          <td>
                            <a
                              href={reviewLink}
                              className="btn btn-sm btn-secondary"
                            >
                              Review
                            </a>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
