import fs from "fs";
import path from "path";

type LegacyAnswer = {
  indicatorName?: string;
  indicator_name?: string;
  score?: number;
  note?: string;
};

type LegacyObservation = {
  id?: string;
  sourceId?: string;
  status?: string;
  department?: string;
  feedback?: string;
  createdAt?: string;
  submittedAt?: string;
  acknowledgedAt?: string;
  answers?: LegacyAnswer[];
};

type LegacyData = {
  observations?: LegacyObservation[];
};

const DATA_FILE = path.resolve("prisma", "nlsmartrack-data.json");
const BACKUP_FILE = path.resolve(
  "prisma",
  `nlsmartrack-data.before-sanitize.${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
);

const ANSWER_VALUES = [
  "No opportunity to observe",
  "All of the time",
  "Most of the time",
  "Some of the time",
  "Not Applicable",
  "No Evidence (NE)",
  "Evidence (E)",
  "No Evidence",
  "Not Observed",
  "Not in Place",
  "Consistently",
  "Sometimes",
  "Not Yet",
  "Partial",
  "Never",
  "Full",
  "Evidence",
  "N/A",
  "Yes",
  "No",
].sort((a, b) => b.length - a.length);

const ANSWER_VALUE_PATTERN = ANSWER_VALUES.map((value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
).join("|");

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function scoreFor(value: string): number | undefined {
  const normalized = value.toLowerCase();
  const scores: Record<string, number> = {
    "all of the time": 4,
    "most of the time": 3,
    "some of the time": 2,
    never: 1,
    consistently: 4,
    sometimes: 2,
    full: 3,
    partial: 2,
    "not in place": 1,
    yes: 1,
    no: 0,
    "not yet": 0,
    "not observed": 0,
    "no opportunity to observe": 0,
    "n/a": 0,
    "not applicable": 0,
    evidence: 1,
    "evidence (e)": 1,
    "no evidence": 0,
    "no evidence (ne)": 0,
  };
  return scores[normalized];
}

function stripSectionPrefix(value: string): string {
  return value
    .replace(/^(Delivery of Instruction|Student Behaviours|Classroom Management Using Positive Discipline Principles:?|Efficient transition procedures taught, practiced, and positively reinforced\.?|Typical classroom routines taught directly, practiced and positively reinforced\.?|IV\. Instructional Management|Uses Thinking Tools|Instructional Management|Lesson Design and Planning \([^)]*\)|Instructional Methods \([^)]*\)|Differentiation and Personalization \([^)]*\)|Higher-Order Thinking Skills \([^)]*\)|Technology Integration - Need Based \[[^\]]*\]|Formative Assessment and Checking for Understanding \[[^\]]*\]|Literacy Strategies \[[^\]]*\]|Engagement Strategies \[[^\]]*\]|Research based Strategies - Need Based \[[^\]]*\]|Classroom Discourse \[[^\]]*\]|VI\. Quantitative Data)\s+/i,
      "",
    )
    .trim();
}

function splitPackedAnswer(answer: LegacyAnswer): LegacyAnswer[] {
  const rawIndicator = answer.indicatorName ?? answer.indicator_name ?? "";
  const indicator = normalizeWhitespace(rawIndicator);
  if (!indicator || !/\d+\.\s+/.test(indicator)) return [answer];

  const matches: LegacyAnswer[] = [];
  const regex = new RegExp(
    `(?:^|\\s)(\\d+\\.\\s+.*?)(?:\\s*:\\s*)(${ANSWER_VALUE_PATTERN})(?=\\s+\\d+\\.\\s+|\\s+[A-Z][A-Za-z .&()\\-/\\[\\]]+(?:\\s*:?\\s*)\\d+\\.\\s+|$)`,
    "gi",
  );

  let match: RegExpExecArray | null;
  while ((match = regex.exec(indicator))) {
    const question = stripSectionPrefix(normalizeWhitespace(match[1] ?? "")).replace(
      /\s*:\s*$/,
      "",
    );
    const value = normalizeWhitespace(match[2] ?? "");
    if (!question || !value) continue;
    matches.push({
      indicatorName: question,
      score: scoreFor(value),
      note: value,
    });
  }

  if (matches.length === 0) return [answer];

  // Preserve the original answer note when it is not simply the selected option.
  const originalNote = normalizeWhitespace(answer.note ?? "");
  if (
    originalNote &&
    !ANSWER_VALUES.some(
      (value) => value.toLowerCase() === originalNote.toLowerCase(),
    )
  ) {
    matches.push({ indicatorName: `${matches[0].indicatorName} - Legacy note`, note: originalNote });
  }

  return matches;
}

function sanitizeObservation(observation: LegacyObservation): boolean {
  let changed = false;

  if (observation.status && /acknowledged/i.test(observation.status)) {
    observation.status = "acknowledged";
    changed = true;
  }

  if (observation.department?.endsWith(" Class details")) {
    observation.department = observation.department.replace(/\s+Class details$/, "");
    changed = true;
  }

  if (observation.feedback && /^view\s+delete$/i.test(observation.feedback.trim())) {
    delete observation.feedback;
    changed = true;
  }

  if (observation.answers?.length) {
    const nextAnswers = observation.answers.flatMap(splitPackedAnswer);
    const seen = new Set<string>();
    observation.answers = nextAnswers.filter((answer) => {
      const name = normalizeWhitespace(answer.indicatorName ?? answer.indicator_name ?? "");
      const note = normalizeWhitespace(answer.note ?? "");
      const dedupeKey = `${name.toLowerCase()}\u0000${note.toLowerCase()}`;
      if (!name || seen.has(dedupeKey)) return false;
      seen.add(dedupeKey);
      return true;
    });
    changed = changed || observation.answers.length !== nextAnswers.length || nextAnswers.length > 0;
  }

  return changed;
}

if (!fs.existsSync(DATA_FILE)) {
  throw new Error(`${DATA_FILE} does not exist.`);
}

const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as LegacyData;
let changedObservations = 0;

for (const observation of data.observations ?? []) {
  if (sanitizeObservation(observation)) changedObservations += 1;
}

fs.copyFileSync(DATA_FILE, BACKUP_FILE);
fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));

console.log(
  JSON.stringify(
    {
      changedObservations,
      backupFile: path.relative(process.cwd(), BACKUP_FILE),
      dataFile: path.relative(process.cwd(), DATA_FILE),
    },
    null,
    2,
  ),
);
