export default function Home() {
  const stack = [
    "Next.js 16 (App Router)",
    "Tailwind CSS + DaisyUI",
    "Prisma + SQLite",
    "NextAuth v5",
    "Zod validation",
    "Jest + RTL",
  ];

  const features = [
    {
      title: "Role-aware hierarchy",
      body: "Staff → Manager → Director workflow keeps accountability clear and signatures digital.",
    },
    {
      title: "Evidence-first scoring",
      body: 'Enforces the "U-shaped" rule: evidence required for low (0-1) and high (3-4) scores.',
    },
    {
      title: "Dynamic exports",
      body: "Rubric-driven tables render from the database for consistent PDF/print output.",
    },
  ];

  const upcoming = [
    "Initialize Prisma + SQLite and model roles/rubrics.",
    "Wire NextAuth v5 with App Router routes.",
    "Codify evidence validation with Zod + tests.",
    "Build the export view with DaisyUI tables.",
  ];

  return (
    <main className="min-h-screen bg-base-200">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-12">
        <section className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="card bg-base-100 shadow-xl">
            <div className="card-body gap-4">
              <div className="flex items-center gap-2">
                <span className="badge badge-primary badge-lg">ProofPoint</span>
                <span className="text-sm text-base-content/70">
                  Evidence-driven performance appraisals
                </span>
              </div>
              <h1 className="text-3xl font-semibold leading-tight lg:text-4xl">
                Role-aware reviews with evidence-first scoring.
              </h1>
              <p className="text-base text-base-content/70">
                Build a structured Staff → Manager → Director flow, enforce the
                U-shaped evidence rule, and export rubric-driven reports ready
                for PDF/print.
              </p>
              <div className="flex flex-wrap gap-2">
                {stack.map((item) => (
                  <span key={item} className="badge badge-outline">
                    {item}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                <a href="/sign-in" className="btn btn-primary">
                  Sign in
                </a>
                <a href="/dashboard" className="btn btn-outline">
                  Go to dashboard
                </a>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {features.map((feature) => (
                  <div
                    key={feature.title}
                    className="card bg-base-200 shadow-sm"
                  >
                    <div className="card-body gap-2">
                      <h3 className="text-lg font-semibold">{feature.title}</h3>
                      <p className="text-sm text-base-content/70">
                        {feature.body}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="card bg-base-100 shadow-xl">
            <div className="card-body gap-4">
              <h2 className="text-xl font-semibold">Next up</h2>
              <ul className="steps steps-vertical">
                {upcoming.map((item, idx) => (
                  <li
                    key={item}
                    className={`step ${idx === 0 ? "step-primary" : ""}`}
                  >
                    {item}
                  </li>
                ))}
              </ul>
              <div className="alert alert-info">
                <div>
                  <h3 className="font-semibold">Export requirement</h3>
                  <p className="text-sm">
                    Dynamic table rows must come from rubric data, grouped by
                    section, with digital acknowledgements for Manager,
                    Director, and Staff.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="card bg-base-100 shadow-xl">
          <div className="card-body gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge badge-secondary">Workflow</span>
              <p className="text-sm text-base-content/70">
                ADR-first, TDD, and Conventional Commits
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="stat">
                <div className="stat-title">Architecture</div>
                <div className="stat-value text-primary">ADR</div>
                <div className="stat-desc">Decide before coding</div>
              </div>
              <div className="stat">
                <div className="stat-title">Confidence</div>
                <div className="stat-value text-secondary">TDD</div>
                <div className="stat-desc">Tests define edge cases</div>
              </div>
              <div className="stat">
                <div className="stat-title">Delivery</div>
                <div className="stat-value text-accent">Trunk</div>
                <div className="stat-desc">Main-first, clean commits</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
