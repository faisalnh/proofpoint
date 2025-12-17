"use client";

import { useMemo, useState, useTransition } from "react";
import { ScoreInput } from "@/lib/validation/evidence";

type Section = {
  title: string;
  indicators: {
    code: string;
    label: string;
    weight?: number;
  }[];
};

type Props = {
  templateId: string;
  sections: Section[];
  initialScores: ScoreInput[];
  managerId?: string | null;
  directorId?: string | null;
  action: (
    formData: FormData,
  ) => Promise<{ error?: string; submissionId?: string } | void>;
};

type ScoreState = Record<
  string,
  {
    value: number;
    comment: string;
    evidences: { description: string; url?: string }[];
  }
>;

export default function SelfAssessmentForm({
  templateId,
  sections,
  initialScores,
  managerId,
  directorId,
  action,
}: Props) {
  const [error, setError] = useState<string | undefined>(undefined);
  const [success, setSuccess] = useState(false);
  const [scores, setScores] = useState<ScoreState>(() => {
    const acc: ScoreState = {};
    initialScores.forEach((score) => {
      acc[score.indicatorCode] = {
        value: score.value,
        comment: score.comment ?? "",
        evidences: score.evidences ?? [],
      };
    });
    return acc;
  });
  const [pending, startTransition] = useTransition();

  const payload = useMemo(() => {
    const mapped: ScoreInput[] = sections.flatMap((section) =>
      section.indicators.map((indicator) => {
        const current = scores[indicator.code] ?? {
          value: 2,
          comment: "",
          evidences: [],
        };
        return {
          sectionTitle: section.title,
          indicatorCode: indicator.code,
          indicatorLabel: indicator.label,
          value: current.value,
          comment: current.comment,
          evidences: current.evidences.filter(
            (e) => e.description.trim() !== "",
          ),
        };
      }),
    );
    return {
      templateId,
      managerId,
      directorId,
      scores: mapped,
    };
  }, [directorId, managerId, scores, sections, templateId]);

  const handleScoreChange = (
    indicatorCode: string,
    value: number,
    field: "value" | "comment",
  ) => {
    setScores((prev) => ({
      ...prev,
      [indicatorCode]: {
        value,
        comment:
          field === "comment"
            ? (value as unknown as string)
            : (prev[indicatorCode]?.comment ?? ""),
        evidences: prev[indicatorCode]?.evidences ?? [],
      },
    }));
  };

  const handleEvidenceChange = (
    indicatorCode: string,
    description: string,
    url: string,
  ) => {
    setScores((prev) => ({
      ...prev,
      [indicatorCode]: {
        value: prev[indicatorCode]?.value ?? 2,
        comment: prev[indicatorCode]?.comment ?? "",
        evidences: description.trim() ? [{ description, url }] : [],
      },
    }));
  };

  const onSubmit = (formData: FormData) => {
    startTransition(async () => {
      setError(undefined);
      setSuccess(false);
      const result = await action(formData);
      if (result && typeof result === "object" && "error" in result) {
        setError(result.error ?? "Unable to save submission");
        return;
      }
      setSuccess(true);
    });
  };

  return (
    <form action={onSubmit} className="flex flex-col gap-6">
      <input
        type="hidden"
        name="payload"
        value={JSON.stringify(payload)}
        readOnly
      />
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
                const current = scores[indicator.code] ?? {
                  value: 2,
                  comment: "",
                  evidences: [],
                };
                const needsEvidence = current.value <= 1 || current.value >= 3;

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
                      <div className="badge badge-secondary">
                        Score: {current.value}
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
                                handleScoreChange(
                                  indicator.code,
                                  score,
                                  "value",
                                )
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
                            setScores((prev) => ({
                              ...prev,
                              [indicator.code]: {
                                value: prev[indicator.code]?.value ?? 2,
                                comment: e.target.value,
                                evidences:
                                  prev[indicator.code]?.evidences ?? [],
                              },
                            }))
                          }
                          placeholder="Notes for your manager"
                        />
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 lg:grid-cols-2">
                      <div className="form-control">
                        <label className="label">
                          <span className="label-text">
                            Evidence description{" "}
                            {needsEvidence ? "(required)" : "(optional)"}
                          </span>
                        </label>
                        <textarea
                          className="textarea textarea-bordered"
                          placeholder="What evidence supports this score?"
                          value={current.evidences[0]?.description ?? ""}
                          onChange={(e) =>
                            handleEvidenceChange(
                              indicator.code,
                              e.target.value,
                              current.evidences[0]?.url ?? "",
                            )
                          }
                        />
                      </div>
                      <div className="form-control">
                        <label className="label">
                          <span className="label-text">
                            Evidence URL (optional)
                          </span>
                        </label>
                        <input
                          type="url"
                          className="input input-bordered"
                          placeholder="https://..."
                          value={current.evidences[0]?.url ?? ""}
                          onChange={(e) =>
                            handleEvidenceChange(
                              indicator.code,
                              current.evidences[0]?.description ?? "",
                              e.target.value,
                            )
                          }
                        />
                        {needsEvidence && (
                          <span className="label-text-alt text-error">
                            Required when score is 0–1 or 3–4
                          </span>
                        )}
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
          <span>Self-assessment saved.</span>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="submit"
          className={`btn btn-primary ${pending ? "btn-disabled loading" : ""}`}
        >
          {pending ? "Saving..." : "Submit self-assessment"}
        </button>
      </div>
    </form>
  );
}
