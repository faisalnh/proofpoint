import { ScoreKind } from "@prisma/client";

type Section = {
  title: string;
  indicators: {
    code: string;
    label: string;
    weight?: number;
  }[];
};

type ScoreView = {
  indicatorCode: string;
  indicatorLabel: string;
  sectionTitle: string;
  value: number;
  comment: string | null;
  kind: ScoreKind;
  evidences: { description: string; url: string | null }[];
};

type Props = {
  sections: Section[];
  scores: ScoreView[];
};

function EvidenceList({
  evidences,
}: {
  evidences: { description: string; url: string | null }[];
}) {
  if (!evidences || evidences.length === 0) return null;
  return (
    <ul className="mt-2 space-y-1 text-sm">
      {evidences.map((ev) => (
        <li key={`${ev.description}-${ev.url ?? "none"}`} className="flex gap-2">
          <span className="font-medium text-base-content/70">•</span>
          <div>
            <p>{ev.description}</p>
            {ev.url ? (
              <a className="link link-primary text-xs" href={ev.url}>
                Evidence link
              </a>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function ScoreComparison({ sections, scores }: Props) {
  const findScore = (code: string, kind: ScoreKind) =>
    scores.find((s) => s.indicatorCode === code && s.kind === kind);

  return (
    <div className="flex flex-col gap-6">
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
                const selfScore = findScore(indicator.code, ScoreKind.SELF);
                const managerScore = findScore(
                  indicator.code,
                  ScoreKind.MANAGER,
                );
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
                      <div className="flex flex-wrap gap-2">
                        <span className="badge badge-outline">
                          Staff: {selfScore?.value ?? "-"}
                        </span>
                        <span className="badge badge-primary badge-outline">
                          Manager: {managerScore?.value ?? "-"}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-3 lg:grid-cols-2">
                      <div className="rounded-lg bg-base-200/60 p-3">
                        <p className="text-sm font-semibold">Staff notes</p>
                        <p className="text-sm text-base-content/70">
                          {selfScore?.comment || "No comment"}
                        </p>
                        <EvidenceList evidences={selfScore?.evidences ?? []} />
                      </div>
                      <div className="rounded-lg bg-base-200/60 p-3">
                        <p className="text-sm font-semibold">Manager notes</p>
                        <p className="text-sm text-base-content/70">
                          {managerScore?.comment || "No comment"}
                        </p>
                        <EvidenceList
                          evidences={managerScore?.evidences ?? []}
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
    </div>
  );
}
