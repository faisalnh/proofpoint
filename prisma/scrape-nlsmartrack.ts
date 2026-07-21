/**
 * TEMPORARY LEGACY MIGRATION TOOLING — delete after 2027-01-21.
 *
 * This scraper is retained only for NLSmartrack migration audit/recovery during
 * the six-month stabilization window. ProofPoint must not depend on it as an
 * ongoing integration. See docs/nlsmartrack-migration.md before running it.
 */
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

type LegacyRubricTemplate = {
  sourceId: string;
  name: string;
  description?: string;
  observeeType: string;
  targets: string[];
  isActive: boolean;
  aliases: string[];
  sections: Array<{
    name: string;
    indicators: Array<{
      name: string;
      questionType: "CHOICE" | "TEXT";
      scoreOptions?: string[];
      isRequired: boolean;
      placeholderText?: string;
    }>;
  }>;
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
    sectionName?: string;
    indicatorOccurrence?: number;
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

function findValueAfterLabel(html: string, labels: string[]): string | undefined {
  for (const label of labels) {
    const escaped = escapeRegExp(label);
    const blockMatch = new RegExp(
      `<[^>]+>\\s*${escaped}\\s*:?\\s*<\\/[^>]+>\\s*<[^>]+>([\\s\\S]*?)<\\/[^>]+>`,
      "i",
    ).exec(html);
    const blockValue = blockMatch?.[1] ? compactText(blockMatch[1]) : undefined;
    if (blockValue) return blockValue;
  }
  return undefined;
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractAttribute(html: string, attribute: string): string | undefined {
  const match = new RegExp(
    `${escapeRegExp(attribute)}=["']([^"']*)["']`,
    "i",
  ).exec(html);
  return match?.[1] ? decodeHtml(match[1]).trim() : undefined;
}

function parseToolsetRows(html: string): Map<string, {
  observeeType: string;
  targets: string[];
  isActive: boolean;
}> {
  const metadata = new Map<
    string,
    { observeeType: string; targets: string[]; isActive: boolean }
  >();
  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(html))) {
    const rowHtml = rowMatch[1] ?? "";
    const modalId = /data-target=["']#questions_(\d+)["']/i.exec(rowHtml)?.[1];
    if (!modalId) continue;

    const cells: string[] = [];
    const cellRegex = /<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowHtml))) {
      cells.push(compactText(cellMatch[1] ?? ""));
    }

    metadata.set(modalId, {
      observeeType: cells[2] || "Employee",
      targets: (cells[3] ?? "")
        .split(",")
        .map((target) => target.trim())
        .filter(Boolean),
      isActive: /toggleStatus\(\s*\d+\s*,\s*1\s*\)/i.test(rowHtml),
    });
  }

  return metadata;
}

function parseToolsetIndicators(
  sectionHtml: string,
): LegacyRubricTemplate["sections"][number]["indicators"] {
  const indicators: LegacyRubricTemplate["sections"][number]["indicators"] = [];
  const questionRegex = /<div\b[^>]*class=["'][^"']*\bmb-3\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
  let questionMatch: RegExpExecArray | null;

  while ((questionMatch = questionRegex.exec(sectionHtml))) {
    const questionHtml = questionMatch[1] ?? "";
    const labelMatch = /<label\b[^>]*class=["'][^"']*font-medium[^"']*["'][^>]*>([\s\S]*?)<\/label>/i.exec(
      questionHtml,
    );
    if (!labelMatch) continue;

    const labelHtml = labelMatch[1] ?? "";
    const name = compactText(labelHtml.replace(/<span\b[\s\S]*?<\/span>/gi, ""));
    if (!name) continue;

    const options: string[] = [];
    const optionRegex = /<input\b[^>]*type=["'](?:radio|checkbox)["'][^>]*>/gi;
    let optionMatch: RegExpExecArray | null;
    while ((optionMatch = optionRegex.exec(questionHtml))) {
      const value = extractAttribute(optionMatch[0], "value");
      if (value && !options.includes(value)) options.push(value);
    }

    const textInput = /<input\b[^>]*type=["'](?:text|number|date)["'][^>]*>/i.exec(
      questionHtml,
    )?.[0];
    const placeholderText = textInput
      ? extractAttribute(textInput, "placeholder")
      : /<textarea\b[^>]*>/i.exec(questionHtml)?.[0]
        ? extractAttribute(/<textarea\b[^>]*>/i.exec(questionHtml)?.[0] ?? "", "placeholder")
        : undefined;

    indicators.push({
      name,
      questionType: options.length > 0 ? "CHOICE" : "TEXT",
      scoreOptions: options.length > 0 ? options : undefined,
      isRequired: /text-red-500/i.test(labelHtml),
      placeholderText,
    });
  }

  return indicators;
}

function parseObservationToolsets(html: string): LegacyRubricTemplate[] {
  const rowMetadata = parseToolsetRows(html);
  const templates: LegacyRubricTemplate[] = [];
  const modalRegex = /<div\b[^>]*class=["'][^"']*modal fade[^"']*["'][^>]*id=["']questions_(\d+)["'][^>]*>[\s\S]*?<div\b[^>]*class=["'][^"']*modal-header[^"']*["'][^>]*>[\s\S]*?<h5\b[^>]*>([\s\S]*?)<\/h5>\s*<p>([\s\S]*?)<\/p>[\s\S]*?<div\b[^>]*class=["'][^"']*modal-body[^"']*["'][^>]*>([\s\S]*?)<div\b[^>]*class=["'][^"']*modal-footer[^"']*["'][^>]*>/gi;
  let modalMatch: RegExpExecArray | null;

  while ((modalMatch = modalRegex.exec(html))) {
    const sourceId = modalMatch[1] ?? "";
    const name = compactText(modalMatch[2] ?? "");
    const description = compactText(modalMatch[3] ?? "");
    const bodyHtml = modalMatch[4] ?? "";
    const metadata = rowMetadata.get(sourceId) ?? {
      observeeType: "Employee",
      targets: [],
      isActive: true,
    };
    const sections: LegacyRubricTemplate["sections"] = [];
    const sectionHeadingRegex = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
    const headings: Array<{ name: string; start: number; end: number }> = [];
    let headingMatch: RegExpExecArray | null;

    while ((headingMatch = sectionHeadingRegex.exec(bodyHtml))) {
      headings.push({
        name: compactText(headingMatch[1] ?? ""),
        start: headingMatch.index,
        end: sectionHeadingRegex.lastIndex,
      });
    }

    for (const [index, heading] of headings.entries()) {
      const sectionEnd = headings[index + 1]?.start ?? bodyHtml.length;
      const indicators = parseToolsetIndicators(
        bodyHtml.slice(heading.end, sectionEnd),
      );
      if (heading.name && indicators.length > 0) {
        sections.push({ name: heading.name, indicators });
      }
    }

    if (!name || sections.length === 0) continue;
    const aliases = [name, description ? `${name} ${description}` : name];
    templates.push({
      sourceId,
      name,
      description: description || undefined,
      observeeType: metadata.observeeType,
      targets: metadata.targets,
      isActive: metadata.isActive,
      aliases: [...new Set(aliases)],
      sections,
    });
  }

  return templates;
}

function canonicalRubricName(
  value: string,
  templates: LegacyRubricTemplate[],
): string {
  const normalized = compactText(value).toLowerCase();
  const match = templates.find((template) =>
    template.aliases.some((alias) => compactText(alias).toLowerCase() === normalized),
  );
  return match?.name ?? value;
}

function parseDetailAnswers(html: string): LegacyObservation["answers"] {
  const answers: LegacyObservation["answers"] = [];
  const sectionHeadings: Array<{ index: number; name: string }> = [];
  const headingRegex = /<h2\b[^>]*class=["'][^"']*section-title[^"']*["'][^>]*>([\s\S]*?)<\/h2>/gi;
  let headingMatch: RegExpExecArray | null;
  while ((headingMatch = headingRegex.exec(html))) {
    sectionHeadings.push({
      index: headingMatch.index,
      name: compactText(headingMatch[1] ?? ""),
    });
  }

  const occurrenceCounts = new Map<string, number>();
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
    const sectionName = sectionHeadings
      .filter((heading) => heading.index < itemMatch!.index)
      .at(-1)?.name;
    const occurrenceName = indicatorName
      .replace(/^\s*\d+\.\s+/, "")
      .replace(/\s*:\s*$/, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    const occurrenceKey = `${sectionName ?? ""}\u0000${occurrenceName}`;
    const indicatorOccurrence = occurrenceCounts.get(occurrenceKey) ?? 0;
    occurrenceCounts.set(occurrenceKey, indicatorOccurrence + 1);
    answers.push({
      sectionName,
      indicatorOccurrence,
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
      rubricName: observation.rubricName,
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
        findValueAfterLabel(html, [
          "Observed At",
          "Observation Date",
          "Submitted At",
        ]) ??
        findLabeledValue(html, [
          "Observed At",
          "Date",
          "Created At",
          "Observation Date",
          "Submitted At",
        ]) ??
        observation.createdAt,
      submittedAt:
        findValueAfterLabel(html, ["Observed At", "Submitted At"]) ??
        findLabeledValue(html, [
          "Observed At",
          "Submitted At",
          "Submitted Date",
        ]) ??
        observation.submittedAt,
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
  const toolsetsOnly = process.argv.includes("--toolsets-only");
  console.log(
    toolsetsOnly
      ? "Scraping NLSmartrack observation toolsets..."
      : "Scraping NLSmartrack legacy data...",
  );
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

  const allToolsets = parseObservationToolsets(
    await fetchPage(`${BASE_URL}/view_observation_toolset.php`),
  );
  const rubricTemplates = allToolsets.filter(
    (template) => template.observeeType.toLowerCase() === "employee",
  );
  if (rubricTemplates.length === 0) {
    throw new Error("No employee observation toolsets were parsed.");
  }

  let users: LegacyUser[] = [];
  let departments: Array<{ name: string }> = [];
  let observations: LegacyObservation[] = [];

  if (toolsetsOnly && fs.existsSync(OUT_FILE)) {
    const existing = JSON.parse(fs.readFileSync(OUT_FILE, "utf8")) as {
      users?: LegacyUser[];
      departments?: Array<{ name: string }>;
      observations?: LegacyObservation[];
    };
    users = existing.users ?? [];
    departments = existing.departments ?? [];
    observations = (existing.observations ?? []).map((observation) => ({
      ...observation,
      rubricName: canonicalRubricName(observation.rubricName, rubricTemplates),
    }));
  } else {
    const employeeRows = parseRows(
      await fetchPage(`${BASE_URL}/all_employees.php`),
    );
    const observationRows = parseTableRows(
      await fetchPage(`${BASE_URL}/submissions_list.php`),
    );

    users = normalizeUsers(employeeRows);
    const summaryObservations = normalizeObservations(observationRows);
    for (const [index, observation] of summaryObservations.entries()) {
      console.log(
        `Scraping observation detail ${index + 1}/${summaryObservations.length}: ${observation.id}`,
      );
      const enriched = await enrichObservationFromDetail(observation);
      observations.push({
        ...enriched,
        rubricName: canonicalRubricName(enriched.rubricName, rubricTemplates),
      });
    }
    departments = [
      ...new Set(users.map((user) => user.department).filter(Boolean)),
    ].map((name) => ({ name: name! }));
  }

  const output = {
    version: 2,
    source: "nlsmartrack",
    scrapedAt: new Date().toISOString(),
    users,
    departments,
    rubricTemplates,
    observations,
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(output, null, 2));
  console.log(
    `Saved ${users.length} users, ${rubricTemplates.length} employee templates (${allToolsets.length} total toolsets), and ${observations.length} observations to ${OUT_FILE}`,
  );
}

main().catch((error) => {
  console.error("NLSmartrack scraping failed:", error);
  process.exit(1);
});
