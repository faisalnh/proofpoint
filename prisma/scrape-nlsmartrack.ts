import fs from "fs";
import path from "path";
import "dotenv/config";

const BASE_URL =
  process.env.NLSMARTRACK_BASE_URL ??
  "https://nlsmarttrack.com/repositories/observationTool";
const USERNAME = process.env.NLSMARTRACK_USER ?? "";
const PASSWORD = process.env.NLSMARTRACK_PASS ?? "";
const SCHOOL_VALUE =
  process.env.NLSMARTRACK_SCHOOL_VALUE ??
  "nextlead_MillenniaWorldSchool:Millennia World School";
const OUT_FILE = path.resolve("prisma", "nlsmartrack-data.json");

type LegacyUser = {
  id: string;
  name: string;
  email: string;
  code?: string;
  role?: string;
  department?: string;
  jobTitle?: string;
  niy?: string;
};

type LegacyObservation = {
  id: string;
  sourceId?: string;
  rubricName: string;
  status: string;
  observedName?: string;
  observedCode?: string;
  observedEmail?: string;
  observerName?: string;
  observerEmail?: string;
  department?: string;
  feedback?: string;
  createdAt?: string;
  submittedAt?: string;
  acknowledgedAt?: string;
  detailUrl?: string;
  answers: Array<{
    indicatorName: string;
    score?: number;
    note?: string;
  }>;
};

type ParsedRow = {
  cells: string[];
  links: string[];
};

const cookieJar = new Map<string, string>();

function getCookies(): string {
  return [...cookieJar.entries()]
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function saveCookies(res: Response): void {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return;

  for (const cookie of setCookie.split(/,(?=[^;]+=[^;]+)/)) {
    const value = cookie.split(";")[0]?.trim();
    if (!value) continue;

    const separatorIndex = value.indexOf("=");
    if (separatorIndex <= 0) continue;

    cookieJar.set(
      value.slice(0, separatorIndex),
      value.slice(separatorIndex + 1),
    );
  }
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&copy;/g, "©")
    .replace(/&nbsp;/g, " ")
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&rdquo;/g, "”")
    .replace(/&ldquo;/g, "“")
    .replace(/&#(\d+);/g, (_match, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_match, code) =>
      String.fromCharCode(parseInt(code, 16)),
    );
}

function stripHtml(value: string): string {
  return decodeHtml(value)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<\/(p|div|li|h\d|section|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function compactText(value: string): string {
  return stripHtml(value).replace(/\s+/g, " ").trim();
}

function htmlToText(html: string): string {
  return stripHtml(html);
}

function absolutizeUrl(href: string): string | null {
  const value = href.trim();
  if (
    !value ||
    value.startsWith("#") ||
    value.toLowerCase().startsWith("javascript:")
  ) {
    return null;
  }

  try {
    return new URL(value, `${BASE_URL}/`).toString();
  } catch {
    return null;
  }
}

function parseTableRows(html: string): ParsedRow[] {
  const rows: ParsedRow[] = [];
  const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;

  while ((trMatch = trRegex.exec(html))) {
    const tr = trMatch[1] ?? "";
    if (/<th[\s>]/i.test(tr)) continue;

    const cells: string[] = [];
    const links: string[] = [];
    const linkRegex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>/gi;
    let linkMatch: RegExpExecArray | null;
    while ((linkMatch = linkRegex.exec(tr))) {
      const url = absolutizeUrl(linkMatch[1] ?? "");
      if (url) links.push(url);
    }

    const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRegex.exec(tr))) {
      cells.push(compactText(tdMatch[1] ?? ""));
    }

    if (cells.length > 0) rows.push({ cells, links });
  }

  return rows;
}

function parseRows(html: string): string[][] {
  return parseTableRows(html).map((row) => row.cells);
}

async function fetchPage(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      Cookie: getCookies(),
      Referer: `${BASE_URL}/dashboard.php`,
      "User-Agent": "Mozilla/5.0",
    },
  });
  saveCookies(res);
  return res.text();
}

async function login(): Promise<void> {
  if (!USERNAME || !PASSWORD) {
    throw new Error(
      "Set NLSMARTRACK_USER and NLSMARTRACK_PASS before scraping.",
    );
  }

  const loginPage = await fetch(`${BASE_URL}/login.php`, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  saveCookies(loginPage);

  const schoolForm = new URLSearchParams({ selected_school: SCHOOL_VALUE });
  const schoolRes = await fetch(`${BASE_URL}/login.php`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: getCookies(),
      Referer: `${BASE_URL}/login.php`,
      "User-Agent": "Mozilla/5.0",
    },
    body: schoolForm.toString(),
  });
  saveCookies(schoolRes);

  const loginForm = new URLSearchParams({
    email: USERNAME,
    password: PASSWORD,
  });
  const loginRes = await fetch(`${BASE_URL}/logincode.php`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: getCookies(),
      Referer: `${BASE_URL}/login.php`,
      "User-Agent": "Mozilla/5.0",
      "X-Requested-With": "XMLHttpRequest",
    },
    body: loginForm.toString(),
  });
  saveCookies(loginRes);

  const text = await loginRes.text();
  try {
    const result = JSON.parse(text) as {
      success?: boolean;
      message?: string;
      redirect?: string;
    };
    if (result.success === false) {
      throw new Error(result.message ?? "login failed");
    }

    if (result.redirect) {
      await fetchPage(
        new URL(result.redirect, `${BASE_URL}/dashboard.php`).toString(),
      );
    }
  } catch (error) {
    if (error instanceof SyntaxError) return;
    throw error;
  }
}

function normalizeUsers(rows: string[][]): LegacyUser[] {
  const users: LegacyUser[] = [];

  for (const cells of rows) {
    const emailIndex = cells.findIndex((cell) => cell.includes("@"));
    if (emailIndex < 0) continue;

    users.push({
      id: cells[0] || cells[emailIndex + 1] || cells[emailIndex],
      name: cells[emailIndex - 1] || cells[1] || cells[emailIndex],
      email: cells[emailIndex],
      code: cells[emailIndex + 1] || undefined,
      jobTitle: cells[emailIndex + 2] || undefined,
      department: cells[emailIndex + 3] || undefined,
      role: cells[emailIndex + 4] || "staff",
    });
  }

  return users;
}

function chooseDetailUrl(row: ParsedRow): string | undefined {
  return (
    row.links.find((url) =>
      /submission|observation|view|detail|result|assessment/i.test(url),
    ) ?? row.links[0]
  );
}

function normalizeObservations(rows: ParsedRow[]): LegacyObservation[] {
  return rows
    .filter((row) => row.cells.length >= 3 && /^\d+$/.test(row.cells[0] ?? ""))
    .map((row) => {
      const cells = row.cells;
      return {
        id: cells[0],
        sourceId: cells[0],
        rubricName: cells[1] || "NLSmartrack Observation",
        observedCode: cells[2] || undefined,
        observedName: cells[3] || undefined,
        status: cells[4] || "submitted",
        feedback: cells[5] || undefined,
        createdAt: cells.find((cell) => /^\d{4}-\d{2}-\d{2}/.test(cell)),
        detailUrl: chooseDetailUrl(row),
        answers: [],
      } satisfies LegacyObservation;
    });
}

function findLabeledValue(html: string, labels: string[]): string | undefined {
  const pageText = htmlToText(html).replace(/\r/g, "");
  const nextLabel = [
    "Employee Code",
    "Employee Name",
    "Designation",
    "Department",
    "Grade",
    "Observed By",
    "Observed At",
    "Observee Feedback",
    "Acknowledgment",
    "Class details",
    "Observer Details",
    "Status",
  ]
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");

  for (const label of labels) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(
      `${escaped}\\s*:?\\s*([\\s\\S]*?)(?=\\n\\s*(?:${nextLabel})\\s*:|\\n\\s*(?:${nextLabel})\\s*\\n|$)`,
      "i",
    );
    const value = regex.exec(pageText)?.[1]?.trim();
    if (value) return value.replace(/\n{3,}/g, "\n\n");
  }

  return undefined;
}

function parseScore(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase();
  const rubricScores: Record<string, number> = {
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
  if (normalized in rubricScores) return rubricScores[normalized];

  const match = value.match(/-?\d+(?:\.\d+)?/);
  return match ? Math.round(Number(match[0])) : undefined;
}

function findToolsetName(html: string): string | undefined {
  const pageText = htmlToText(html);
  const match = /Change Password\s+(.*?)\s+Observee Details/i.exec(pageText);
  return match?.[1]?.trim();
}

function cleanQuestionLabel(value: string): string {
  return compactText(value)
    .replace(/\s*:\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanAnswerValue(value: string): string {
  return stripHtml(value)
    .replace(/^[-–—]+\s*/, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseDetailAnswers(html: string): LegacyObservation["answers"] {
  const answers: LegacyObservation["answers"] = [];
  const listItemRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
  let itemMatch: RegExpExecArray | null;

  while ((itemMatch = listItemRegex.exec(html))) {
    const itemHtml = itemMatch[1] ?? "";
    const labelHtml =
      /<span\b[^>]*class=["'][^"']*question-label[^"']*["'][^>]*>([\s\S]*?)<\/span>/i.exec(
        itemHtml,
      )?.[1];
    if (!labelHtml) continue;

    const valueHtml =
      /<div\b[^>]*class=["'][^"']*text-gray-500[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(
        itemHtml,
      )?.[1] ?? itemHtml.replace(labelHtml, "");

    const indicatorName = cleanQuestionLabel(labelHtml);
    const answerValue = cleanAnswerValue(valueHtml);
    if (!indicatorName || !answerValue) continue;

    const isTextAnswer = /(^|\b)(notes?|comments?|vii\.\s*comments?)\b/i.test(
      indicatorName,
    );
    answers.push({
      indicatorName,
      score: isTextAnswer ? undefined : parseScore(answerValue),
      note: answerValue,
    });
  }

  if (answers.length > 0) return answers;

  const pageText = htmlToText(html);
  const sectionStart = pageText.search(
    /Class details|Check for Learning|Understanding/i,
  );
  const sectionEnd = pageText.search(/Observer Details/i);
  const answerText = pageText.slice(
    sectionStart >= 0 ? sectionStart : 0,
    sectionEnd > sectionStart ? sectionEnd : undefined,
  );
  const answerValues =
    "All of the time|Most of the time|Some of the time|Never|No opportunity to observe|Full|Partial|Not in Place|Not Observed|Consistently|Sometimes|Not Yet|Evidence \\(E\\)|Evidence|No Evidence \\(NE\\)|No Evidence|Not Applicable|N/A|Yes|No|N/A";
  const answerRegex = new RegExp(
    `(?:^|\\s)(\\d+\\.\\s+.*?)(?:\\s*:\\s*|\\s+)(${answerValues})(?=\\s+\\d+\\.\\s+|\\s+[A-Z][A-Za-z .&()\\-/]+(?:\\s*:\\s*)?\\s+\\d+\\.\\s+|\\s+Observer Details|$)`,
    "gi",
  );
  let match: RegExpExecArray | null;
  while ((match = answerRegex.exec(answerText))) {
    const indicatorName = cleanQuestionLabel(match[1] ?? "");
    const answerValue = cleanAnswerValue(match[2] ?? "");
    if (!indicatorName || !answerValue) continue;
    answers.push({
      indicatorName,
      score: parseScore(answerValue),
      note: answerValue,
    });
  }

  return answers;
}

async function enrichObservationFromDetail(
  observation: LegacyObservation,
): Promise<LegacyObservation> {
  if (!observation.detailUrl) return observation;

  try {
    const html = await fetchPage(observation.detailUrl);
    const answers = parseDetailAnswers(html);

    return {
      ...observation,
      rubricName:
        findToolsetName(html) ??
        findLabeledValue(html, [
          "Form",
          "Form Name",
          "Rubric",
          "Observation Form",
        ]) ??
        observation.rubricName,
      observedName:
        findLabeledValue(html, [
          "Employee Name",
          "Observed",
          "Observee",
          "Staff",
          "Employee",
          "Teacher",
        ]) ?? observation.observedName,
      observerName:
        findLabeledValue(html, [
          "Observed By",
          "Observer",
          "Manager",
          "Evaluator",
        ]) ?? observation.observerName,
      department:
        findLabeledValue(html, ["Department", "Unit", "School Unit"]) ??
        observation.department,
      status: findLabeledValue(html, ["Status"]) ?? observation.status,
      feedback:
        findLabeledValue(html, ["Observee Feedback"]) ??
        findLabeledValue(html, ["Feedback", "Comment", "Comments", "Notes"]) ??
        observation.feedback,
      createdAt:
        findLabeledValue(html, [
          "Observed At",
          "Date",
          "Created At",
          "Observation Date",
          "Submitted At",
        ]) ?? observation.createdAt,
      submittedAt:
        findLabeledValue(html, [
          "Observed At",
          "Submitted At",
          "Submitted Date",
        ]) ?? observation.submittedAt,
      acknowledgedAt:
        findLabeledValue(html, [
          "Acknowledgment",
          "Acknowledged At",
          "Acknowledged Date",
        ]) ?? observation.acknowledgedAt,
      answers: answers.length > 0 ? answers : observation.answers,
    };
  } catch (error) {
    console.warn(
      `Failed to scrape observation detail ${observation.id} (${observation.detailUrl}):`,
      error,
    );
    return observation;
  }
}

async function main() {
  console.log("Scraping NLSmartrack legacy data...");
  await login();

  const dashboard = await fetchPage(`${BASE_URL}/dashboard.php`);
  const stillOnLoginPage =
    /name=["']email["']|name=["']password["']|logincode\.php/i.test(dashboard);
  const reachedAuthenticatedPage =
    /Dashboard|Observation|Employee|Submission|Logout|Sign Out/i.test(
      dashboard,
    );
  if (stillOnLoginPage || !reachedAuthenticatedPage) {
    fs.writeFileSync(
      path.resolve("prisma", "debug-nlsmartrack-dashboard.html"),
      dashboard,
    );
    throw new Error(
      "Login did not reach an authenticated dashboard page. Debug HTML was saved.",
    );
  }

  const employeeRows = parseRows(
    await fetchPage(`${BASE_URL}/all_employees.php`),
  );
  const observationRows = parseTableRows(
    await fetchPage(`${BASE_URL}/submissions_list.php`),
  );

  const users = normalizeUsers(employeeRows);
  const summaryObservations = normalizeObservations(observationRows);
  const observations: LegacyObservation[] = [];

  for (const [index, observation] of summaryObservations.entries()) {
    console.log(
      `Scraping observation detail ${index + 1}/${summaryObservations.length}: ${observation.id}`,
    );
    observations.push(await enrichObservationFromDetail(observation));
  }
  const departments = [
    ...new Set(users.map((user) => user.department).filter(Boolean)),
  ].map((name) => ({ name }));
  const rubricTemplates = [
    ...new Set(observations.map((obs) => obs.rubricName).filter(Boolean)),
  ].map((name) => ({
    name,
    description: "Migrated from NLSmartrack legacy observation forms.",
    sections: [
      {
        name: "General",
        indicators: [
          {
            name: "Overall Observation",
            description: "Legacy NLSmartrack observation summary placeholder.",
            questionType: "TEXT",
          },
        ],
      },
    ],
  }));

  const output = {
    version: 1,
    source: "nlsmartrack",
    scrapedAt: new Date().toISOString(),
    users,
    departments,
    rubricTemplates,
    observations,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(output, null, 2));
  console.log(
    `Saved ${users.length} users, ${rubricTemplates.length} templates, and ${observations.length} observations to ${OUT_FILE}`,
  );
}

main().catch((error) => {
  console.error("NLSmartrack scraping failed:", error);
  process.exit(1);
});
