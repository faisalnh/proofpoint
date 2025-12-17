import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { saveSelfAssessment } from "@/app/dashboard/actions";
import SelfAssessmentForm from "@/components/dashboard/self-assessment-form";
import { ScoreInput } from "@/lib/validation/evidence";
import { Role } from "@prisma/client";
import { redirect } from "next/navigation";

type TemplateSection = {
  title: string;
  indicators: {
    code: string;
    label: string;
    weight?: number;
  }[];
};

export default async function SelfAssessmentPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      manager: {
        include: {
          manager: true,
        },
      },
    },
  });

  if (!user) {
    redirect("/sign-in");
  }

  const template = await prisma.rubricTemplate.findFirst({
    where: { role: user.role as Role, isActive: true },
    orderBy: { version: "desc" },
  });

  if (!template) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-base-200 px-4">
        <div className="alert alert-warning max-w-xl">
          <div>
            <h2 className="font-semibold">No active rubric</h2>
            <p className="text-sm">
              We couldn&apos;t find an active rubric template for your role.
              Please contact an admin.
            </p>
          </div>
        </div>
      </main>
    );
  }

  const existing = await prisma.submission.findFirst({
    where: { ownerId: user.id, rubricTemplateId: template.id },
    orderBy: { createdAt: "desc" },
    include: { scores: true },
  });

  const sections = (template.sections as unknown as TemplateSection[]) ?? [];
  const initialScores: ScoreInput[] = sections.flatMap((section) =>
    section.indicators.map((indicator) => {
      const existingScore = existing?.scores.find(
        (score) =>
          score.indicatorCode === indicator.code && score.kind === "SELF",
      );
      return {
        sectionTitle: section.title,
        indicatorCode: indicator.code,
        indicatorLabel: indicator.label,
        value: existingScore?.value ?? 2,
        comment: existingScore?.comment ?? "",
        evidences:
          existingScore?.evidences?.map((evidence) => ({
            description: evidence.description,
            url: evidence.url ?? undefined,
          })) ?? [],
      };
    }),
  );

  const managerId = user.managerId ?? null;
  const directorId = user.manager?.managerId ?? null;

  return (
    <main className="min-h-screen bg-base-200 px-4 py-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-base-content/60">Self-assessment</p>
            <h1 className="text-3xl font-semibold">Evidence-first review</h1>
            <p className="text-sm text-base-content/60">
              Evidence is required for scores 0–1 and 3–4.
            </p>
          </div>
          <div className="badge badge-primary badge-lg">
            {template.name} (v{template.version})
          </div>
        </header>
        <SelfAssessmentForm
          templateId={template.id}
          sections={sections}
          initialScores={initialScores}
          managerId={managerId}
          directorId={directorId}
          action={saveSelfAssessment}
        />
      </div>
    </main>
  );
}
