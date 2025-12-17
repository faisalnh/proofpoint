"use client";

import { useMemo, useState, useTransition } from "react";
import { ScoreKind, Submission, SubmissionStatus } from "@prisma/client";
import { managerSubmitReview } from "@/app/dashboard/manager/actions";
import { ScoreInput } from "@/lib/validation/evidence";

type ManagerReviewProps = {
  submission: Submission & {
    scores: {
      id: string;
      sectionTitle: string;
      indicatorCode: string;
      indicatorLabel: string;
      value: number;
      comment: string | null;
      kind: ScoreKind;
      evidences: { description: string; url: string | null }[];
    }[];
    rubricTemplate: {
      sections: unknown;
    };
    owner: {
      name: string | null;
      email: string;
      title: string | null;
      department: string | null;
    };
  };
};

export default function ManagerReview({ submission }: ManagerReviewProps) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | undefined>(undefined);
  const [success, setSuccess] = useState(false);

  const sections = useMemo(() => {
    return (
      (submission.rubricTemplate.sections as {
        title: string;
        indicators: { code: string; label: string; weight?: number }[];
      }[]) ?? []
    );
  }, [submission.rubricTemplate.sections]);

  const sectionTitleFor = (code: string) => {
    for (const s of sections) {
      if (s.indicators?.some((ind) => ind.code === code)) return s.title;
    }
    return "";
  };

  const selfScores = useMemo(
    () => submission.scores.filter((s) => s.kind === ScoreKind.SELF),
    [submission.scores],
  );
  const existingManagerScores = useMemo(
    () => submission.scores.filter((s) => s.kind === ScoreKind.MANAGER),
    [submission.scores],
  );

  const [managerScores, setManagerScores] = useState<
    Record<string, ScoreInput>
  >(() => {
    const base = sections
      .flatMap((section) => section.indicators)
      .reduce(
        (acc, ind) => {
          const existing = existingManagerScores.find(
            (s) => s.indicatorCode === ind.code,
          );
          acc[ind.code] = {
            sectionTitle: sectionTitleFor(ind.code),
            indicatorCode: ind.code,
            indicatorLabel: ind.label,
            value: existing?.value ?? 2,
            comment: existing?.comment ?? "",
            evidences:
              existing?.evidences?.map((e) => ({
                description: e.description,
                url: e.url ?? undefined,
              })) ?? [],
          };
          return acc;
        },
        {} as Record<string, ScoreInput>,
      );
    return base;
  });

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(async () => {
      setError(undefined);
      setSuccess(false);
      const formData = new FormData(event.currentTarget);
      const payload = {
        submissionId: submission.id,
        status: SubmissionStatus.MANAGER_REVIEW,
        scores: Object.values(managerScores),
      };
      formData.set("payload", JSON.stringify(payload));
      const result = await managerSubmitReview(formData);
      if (result && "error" in result) {
        setError(result.error);
        return;
      }
      setSuccess(true);
    });
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      {sections.map((section) => (
        <div key={section.title} className="card bg-base-100 shadow-xl">
          <div className="card-body gap-4">
            <div className="flex items-center justify-between">
              <h2 className="card-title">{section.title}</h2>
              <span className="badge badge-outline">
                {section.indicators.length} indicators
              </span>
            </div>
            <div className="space-y-6">
              {section.indicators.map((indicator) => {
                const selfScore = selfScores.find(
                  (s) => s.indicatorCode === indicator.code,
                );
                const current = managerScores[indicator.code] ?? {
                  value: 2,
                  comment: "",
                  evidences: [],
                  indicatorCode: indicator.code,
                  indicatorLabel: indicator.label,
                  sectionTitle: section.title,
                };
                return (
                  <div
                    key={indicator.code}
                    className="rounded-xl border border-base-200 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm text-base-content/60">
                          {indicator.code}
                        </p>
                        <p className="font-semibold">{indicator.label}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="badge badge-outline">
                          Staff score: {selfScore?.value ?? "-"}
                        </span>
                        <span className="badge badge-secondary">
                          Manager score: {current.value}
                        </span>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_1fr] lg:items-center">
                      <div className="flex flex-wrap gap-2">
                        {[0, 1, 2, 3, 4].map((score) => (
                          <label
                            key={score}
                            className={`btn btn-sm ${current.value === score ? "btn-primary" : "btn-outline"}`}
                          >
                            <input
                              type="radio"
                              name={`score-${indicator.code}`}
                              className="hidden"
                              value={score}
                              checked={current.value === score}
                              onChange={() =>
                                setManagerScores((prev) => ({
                                  ...prev,
                                  [indicator.code]: {
                                    ...current,
                                    value: score,
                                  },
                                }))
                              }
                            />
                            {score}
                          </label>
                        ))}
                      </div>
                      <div className="form-control">
                        <label className="label">
                          <span className="label-text">Comment (optional)</span>
                        </label>
                        <input
                          type="text"
                          className="input input-bordered"
                          value={current.comment ?? ""}
                          onChange={(e) =>
                            setManagerScores((prev) => ({
                              ...prev,
                              [indicator.code]: {
                                ...current,
                                comment: e.target.value,
                              },
                            }))
                          }
                          placeholder="Notes for director/staff"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ))}

      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="alert alert-success">
          <span>Manager review saved.</span>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="submit"
          className={`btn btn-primary ${pending ? "btn-disabled loading" : ""}`}
        >
          {pending ? "Saving..." : "Submit review"}
        </button>
      </div>
    </form>
  );
}
