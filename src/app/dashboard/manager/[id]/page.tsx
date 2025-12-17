import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import ManagerReview from "@/components/dashboard/manager-review";
import { Role } from "@prisma/client";

export default async function ManagerReviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/sign-in");
  }

  const { id: submissionId } = await params;
  if (!submissionId) {
    const first = await prisma.submission.findFirst({
      where: {
        OR: [{ managerId: session.user.id }, { directorId: session.user.id }],
      },
      orderBy: { updatedAt: "desc" },
    });
    if (!first) {
      redirect("/dashboard");
    }
    redirect(`/dashboard/manager/${first.id}`);
  }

  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      owner: true,
      manager: true,
      director: true,
      rubricTemplate: true,
      scores: {
        include: { evidences: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!submission) {
    redirect("/dashboard");
  }

  // Protect: only assigned manager or director can view
  const isManager =
    submission.managerId && submission.managerId === session.user.id;
  const isDirector =
    submission.directorId && submission.directorId === session.user.id;

  if (!isManager && !isDirector && session.user.role !== Role.DIRECTOR) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-base-200 px-4 py-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm text-base-content/60">Reviewing submission</p>
            <h1 className="text-3xl font-semibold">
              {submission.owner.name ?? submission.owner.email}
            </h1>
            <p className="text-sm text-base-content/60">
              Template: {submission.rubricTemplate.name}
            </p>
          </div>
          <div className="badge badge-primary">
            {isDirector ? "Director view" : "Manager view"}
          </div>
        </header>
        <ManagerReview submission={submission} />
      </div>
    </main>
  );
}
