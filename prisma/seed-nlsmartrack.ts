/**
 * TEMPORARY LEGACY MIGRATION TOOLING — delete after 2027-01-21.
 *
 * Imports the retained NLSmartrack snapshot into ProofPoint. Keep this only for
 * migration audit/recovery during the stabilization window; it is not a normal
 * deployment seed. See docs/nlsmartrack-migration.md before running it.
 */
import fs from "fs";
import path from "path";
import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import type { PrismaClient } from "@prisma/client";
import { createPrismaClient } from "./prisma-client.js";

type SourceUser = {
  id?: string;
  code?: string;
  name?: string;
  fullName?: string;
  email?: string;
  role?: string;
  department?: string;
  jobTitle?: string;
  designation?: string;
  niy?: string;
};

type SourceTemplate = {
  sourceId?: string;
  name: string;
  description?: string;
  aliases?: string[];
  isActive?: boolean;
  observeeType?: string;
  targets?: string[];
  sections?: Array<{
    name: string;
    weight?: number | string | null;
    indicators?: Array<{
      name: string;
      description?: string;
      questionType?: "SCALE" | "CHOICE" | "TEXT";
      scoreOptions?: unknown;
      isRequired?: boolean;
      placeholderText?: string;
    }>;
  }>;
};

type SourceObservation = {
  id?: string;
  sourceId?: string;
  rubricName?: string;
  rubric_name?: string;
  form_name?: string;
  status?: string;
  staffId?: string;
  staff_id?: string;
  observedCode?: string;
  observee_code?: string;
  observedName?: string;
  observee_name?: string;
  observedEmail?: string;
  managerId?: string;
  manager_id?: string;
  observerEmail?: string;
  observerName?: string;
  department?: string;
  createdAt?: string;
  created_at?: string;
  submittedAt?: string;
  submitted_at?: string;
  acknowledgedAt?: string;
  acknowledged_at?: string;
  feedback?: string;
  answers?: Array<{
    sectionName?: string;
    section_name?: string;
    indicatorOccurrence?: number;
    indicator_occurrence?: number;
    indicatorName?: string;
    indicator_name?: string;
    score?: number;
    note?: string;
  }>;
};

type SourceData = {
  scrapedAt?: string;
  scraped_at?: string;
  users?: SourceUser[];
  employees?: SourceUser[];
  departments?: Array<{ id?: string; name: string }>;
  rubricTemplates?: SourceTemplate[];
  observations?: SourceObservation[];
};

const DATA_FILE = path.resolve("prisma", "nlsmartrack-data.json");
const DEFAULT_WORKFLOW_NAME = "NLSmartrack Migrated Observation Workflow";
const DEFAULT_PASSWORD =
  process.env.NLSMARTRACK_DEFAULT_PASSWORD ?? "NLS@2025!";

let userRoleEnumType = '"AppRole"';
let workflowActorRoleEnumType = '"AppRole"';

type DbRow = Record<string, any>;

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function key(value: unknown): string | null {
  return text(value)?.toLowerCase() ?? null;
}

function mapRole(
  role: unknown,
): "admin" | "staff" | "manager" | "director" | "supervisor" {
  const normalized = key(role) ?? "staff";
  if (["admin", "administrator"].includes(normalized)) return "admin";
  if (["manager", "head", "head unit", "principal"].includes(normalized))
    return "manager";
  if (["director"].includes(normalized)) return "director";
  if (["supervisor"].includes(normalized)) return "supervisor";
  return "staff";
}

function mapStatus(
  status: unknown,
): "draft" | "pending" | "submitted" | "reviewed" | "acknowledged" {
  const normalized = key(status) ?? "submitted";
  if (normalized.includes("acknowledged") || normalized.includes("completed"))
    return "acknowledged";
  if (normalized.includes("reviewed")) return "reviewed";
  if (normalized.includes("pending")) return "pending";
  if (normalized.includes("draft")) return "draft";
  return "submitted";
}

function dateOrNull(value: unknown): Date | null {
  const raw = text(value);
  if (!raw) return null;
  const legacyLocalTimestamp = raw.match(
    /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/,
  );
  // These legacy fields map to PostgreSQL `timestamp without time zone` columns.
  // Preserve the NLSSmartTrack Jakarta wall-clock value instead of shifting it.
  const normalized = legacyLocalTimestamp
    ? `${legacyLocalTimestamp[1]}T${legacyLocalTimestamp[2]}Z`
    : raw;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function fallbackEmail(nameOrCode: string, suffix = "legacy.local"): string {
  const local =
    nameOrCode
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ".")
      .replace(/^\.+|\.+$/g, "") || randomUUID();
  return `${local}@${suffix}`;
}

async function one<T extends DbRow>(
  client: PrismaClient,
  sql: string,
  ...values: unknown[]
): Promise<T | null> {
  const rows = await client.$queryRawUnsafe<T[]>(sql, ...values);
  return rows[0] ?? null;
}

async function many<T extends DbRow>(
  client: PrismaClient,
  sql: string,
  ...values: unknown[]
): Promise<T[]> {
  return client.$queryRawUnsafe<T[]>(sql, ...values);
}

async function exec(
  client: PrismaClient,
  sql: string,
  ...values: unknown[]
): Promise<void> {
  await client.$executeRawUnsafe(sql, ...values);
}

async function detectRoleEnumTypes(client: PrismaClient): Promise<void> {
  const roleColumns = await many<{
    table_name: string;
    column_name: string;
    udt_name: string;
  }>(
    client,
    `SELECT table_name, column_name, udt_name
       FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND (
          (table_name IN ('user_roles', 'department_roles') AND column_name = 'role')
          OR (table_name = 'workflow_steps' AND column_name = 'actor_role')
        )`,
  );

  const enumTypeFor = (tableName: string, columnName: string): string => {
    const udtName = roleColumns.find(
      (column) =>
        column.table_name === tableName && column.column_name === columnName,
    )?.udt_name;
    return udtName === "app_role" ? "app_role" : '"AppRole"';
  };

  userRoleEnumType = enumTypeFor("user_roles", "role");
  workflowActorRoleEnumType = enumTypeFor("workflow_steps", "actor_role");
}

function loadSourceData(): SourceData | null {
  if (!fs.existsSync(DATA_FILE)) {
    console.warn(`Skipping NLSmartrack seed: ${DATA_FILE} was not found.`);
    return null;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as SourceData;
}

function normalizeUsers(data: SourceData): SourceUser[] {
  const users = data.users ?? data.employees ?? [];
  return users.filter(
    (user) => text(user.email) || text(user.name) || text(user.fullName),
  );
}

function normalizeTemplates(data: SourceData): SourceTemplate[] {
  const explicitTemplates = data.rubricTemplates ?? [];
  const fromObservations = [
    ...new Set(
      (data.observations ?? [])
        .map((obs) => text(obs.rubricName ?? obs.rubric_name ?? obs.form_name))
        .filter(Boolean) as string[],
    ),
  ].map((name) => ({
    name,
    description: "Migrated from NLSmartrack legacy observation forms.",
    sections: [
      {
        name: "General",
        indicators: [
          {
            name: "Overall Observation",
            description: "Legacy NLSmartrack observation summary.",
            questionType: "TEXT" as const,
          },
        ],
      },
    ],
  }));

  const templates = [...explicitTemplates, ...fromObservations];
  const seen = new Set<string>();
  return templates.filter((template) => {
    const name = key(template.name);
    if (!name || seen.has(name)) return false;
    seen.add(name);
    return true;
  });
}

async function ensureDepartment(
  client: PrismaClient,
  name: string,
): Promise<string> {
  const existing = await one<{ id: string }>(
    client,
    `SELECT id FROM departments WHERE lower(name) = lower($1) LIMIT 1`,
    name,
  );
  if (existing) return existing.id;

  const created = await one<{ id: string }>(
    client,
    `INSERT INTO departments (id, name, created_at, updated_at) VALUES ($1, $2, NOW(), NOW()) RETURNING id`,
    randomUUID(),
    name,
  );
  return created!.id;
}

async function ensureUser(
  client: PrismaClient,
  user: SourceUser,
  passwordHash: string,
  departmentId: string | null,
): Promise<string> {
  const sourceId =
    text(user.id ?? user.code ?? user.email ?? user.name ?? user.fullName) ??
    randomUUID();
  const email = text(user.email) ?? fallbackEmail(sourceId);
  const fullName = text(user.fullName ?? user.name) ?? email;
  const role = mapRole(user.role);

  let dbUser = await one<{ id: string }>(
    client,
    `SELECT id FROM users WHERE email = $1 OR nlsmartrack_id = $2 LIMIT 1`,
    email.toLowerCase(),
    sourceId,
  );
  if (!dbUser) {
    dbUser = await one<{ id: string }>(
      client,
      `INSERT INTO users (id, email, password_hash, email_verified, status, nlsmartrack_id, created_at, updated_at)
       VALUES ($1, $2, $3, true, 'active', $4, NOW(), NOW()) RETURNING id`,
      randomUUID(),
      email.toLowerCase(),
      passwordHash,
      sourceId,
    );
  } else {
    await exec(
      client,
      `UPDATE users SET nlsmartrack_id = COALESCE(nlsmartrack_id, $1), updated_at = NOW() WHERE id = $2`,
      sourceId,
      dbUser.id,
    );
  }

  await exec(
    client,
    `INSERT INTO profiles (id, user_id, email, full_name, niy, job_title, department_id, migration_source, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'nlsmartrack', NOW(), NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       email = EXCLUDED.email,
       full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
       niy = COALESCE(EXCLUDED.niy, profiles.niy),
       job_title = COALESCE(EXCLUDED.job_title, profiles.job_title),
       department_id = COALESCE(EXCLUDED.department_id, profiles.department_id),
       migration_source = 'nlsmartrack',
       updated_at = NOW()`,
    randomUUID(),
    dbUser!.id,
    email.toLowerCase(),
    fullName,
    text(user.niy),
    text(user.jobTitle ?? user.designation),
    departmentId,
  );

  await exec(
    client,
    `INSERT INTO user_roles (id, user_id, role)
     VALUES ($1, $2, $3::${userRoleEnumType})
     ON CONFLICT (user_id, role) DO NOTHING`,
    randomUUID(),
    dbUser!.id,
    role,
  );

  await exec(
    client,
    `INSERT INTO migration_log (entity_type, source_id, target_id, notes)
     VALUES ('user', $1, $2, 'imported from NLSmartrack')
     ON CONFLICT (entity_type, source_id) DO UPDATE SET target_id = EXCLUDED.target_id, status = 'success', migrated_at = NOW()`,
    sourceId,
    dbUser!.id,
  );

  return dbUser!.id;
}

async function ensureWorkflow(client: PrismaClient): Promise<string> {
  let workflow = await one<{ id: string }>(
    client,
    `SELECT id FROM workflow_definitions WHERE name = $1 LIMIT 1`,
    DEFAULT_WORKFLOW_NAME,
  );
  if (!workflow) {
    workflow = await one<{ id: string }>(
      client,
      `INSERT INTO workflow_definitions (id, name, type, description, created_at)
       VALUES ($1, $2, 'CLASSROOM_OBSERVATION', 'Default workflow for migrated NLSmartrack observation forms.', NOW()) RETURNING id`,
      randomUUID(),
      DEFAULT_WORKFLOW_NAME,
    );
    if (!workflow) throw new Error("Failed to create NLSmartrack workflow.");
  }

  await exec(
    client,
    `INSERT INTO workflow_steps (id, workflow_id, step_order, actor_role, action_type, description)
     SELECT $1, $2, 1, 'manager'::${workflowActorRoleEnumType}, 'FILL_FORM', 'Manager fills migrated observation form'
     WHERE NOT EXISTS (
       SELECT 1 FROM workflow_steps WHERE workflow_id = $2 AND step_order = 1
     )`,
    randomUUID(),
    workflow.id,
  );
  await exec(
    client,
    `INSERT INTO workflow_steps (id, workflow_id, step_order, actor_role, action_type, description)
     SELECT $1, $2, 2, 'staff'::${workflowActorRoleEnumType}, 'ACKNOWLEDGE', 'Observed staff acknowledges migrated observation result'
     WHERE NOT EXISTS (
       SELECT 1 FROM workflow_steps WHERE workflow_id = $2 AND step_order = 2
     )`,
    randomUUID(),
    workflow.id,
  );

  return workflow.id;
}

async function ensureDepartmentRole(
  client: PrismaClient,
  departmentId: string | null,
  role: string,
): Promise<string> {
  const existing = await one<{ id: string }>(
    client,
    `SELECT id FROM department_roles WHERE role::text = $1 AND (($2::text IS NULL AND department_id IS NULL) OR department_id::text = $2::text) LIMIT 1`,
    role,
    departmentId,
  );
  if (existing) return existing.id;

  const created = await one<{ id: string }>(
    client,
    `INSERT INTO department_roles (id, department_id, role, name, created_at, updated_at)
     VALUES ($1, $2, $3::${userRoleEnumType}, $4, NOW(), NOW()) RETURNING id`,
    randomUUID(),
    departmentId,
    role,
    departmentId ? null : `Global ${role}`,
  );
  return created!.id;
}

function normalizedIndicatorKey(value: unknown): string | null {
  const normalized = text(value)
    ?.replace(/^\s*\d+\.\s+/, "")
    .replace(/\s*:\s*$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
  return normalized || null;
}

async function findTemplate(
  client: PrismaClient,
  template: SourceTemplate,
): Promise<{ id: string } | null> {
  const candidates = [template.name, ...(template.aliases ?? [])]
    .map(text)
    .filter(Boolean) as string[];

  if (template.sourceId) {
    const migrated = await one<{ id: string }>(
      client,
      `SELECT rt.id
         FROM migration_log ml
         JOIN rubric_templates rt ON rt.id::text = ml.target_id
        WHERE ml.entity_type = 'rubric_template'
          AND ml.source_id = $1
        LIMIT 1`,
      template.sourceId,
    );
    if (migrated) return migrated;
  }

  for (const candidate of candidates) {
    const rubric = await one<{ id: string }>(
      client,
      `SELECT id FROM rubric_templates WHERE lower(name) = lower($1) LIMIT 1`,
      candidate,
    );
    if (rubric) return rubric;
  }
  return null;
}

async function syncTemplateStructure(
  client: PrismaClient,
  templateId: string,
  template: SourceTemplate,
): Promise<void> {
  const sections = template.sections?.length
    ? template.sections
    : [
        {
          name: "General",
          indicators: [
            { name: "Overall Observation", questionType: "TEXT" as const },
          ],
        },
      ];
  const existingIndicators = await many<{
    id: string;
    name: string;
    section_id: string;
    answer_count: string;
  }>(
    client,
    `SELECT ri.id, ri.name, ri.section_id,
            COUNT(oa.id)::text AS answer_count
       FROM rubric_indicators ri
       JOIN rubric_sections rs ON rs.id = ri.section_id
       LEFT JOIN observation_answers oa ON oa.indicator_id = ri.id
      WHERE rs.template_id = $1
      GROUP BY ri.id, ri.name, ri.section_id, rs.sort_order, ri.sort_order
      ORDER BY rs.sort_order, ri.sort_order`,
    templateId,
  );
  const availableByName = new Map<string, typeof existingIndicators>();
  for (const indicator of existingIndicators) {
    const indicatorKey = normalizedIndicatorKey(indicator.name);
    if (!indicatorKey) continue;
    const matches = availableByName.get(indicatorKey) ?? [];
    matches.push(indicator);
    availableByName.set(indicatorKey, matches);
  }
  const usedIndicatorIds = new Set<string>();

  for (const [sectionIndex, section] of sections.entries()) {
    const sectionName = text(section.name) ?? `Section ${sectionIndex + 1}`;
    let sectionRow = await one<{ id: string }>(
      client,
      `SELECT id FROM rubric_sections
        WHERE template_id = $1 AND lower(name) = lower($2)
        ORDER BY sort_order LIMIT 1`,
      templateId,
      sectionName,
    );
    if (!sectionRow) {
      sectionRow = await one<{ id: string }>(
        client,
        `INSERT INTO rubric_sections (id, template_id, name, weight, sort_order, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING id`,
        randomUUID(),
        templateId,
        sectionName,
        section.weight ?? 0,
        sectionIndex,
      );
    } else {
      await exec(
        client,
        `UPDATE rubric_sections SET name = $1, weight = $2, sort_order = $3 WHERE id = $4`,
        sectionName,
        section.weight ?? 0,
        sectionIndex,
        sectionRow.id,
      );
    }

    const indicators = section.indicators?.length
      ? section.indicators
      : [{ name: "Overall Observation", questionType: "TEXT" as const }];
    for (const [indicatorIndex, indicator] of indicators.entries()) {
      const indicatorName =
        text(indicator.name) ?? `Indicator ${indicatorIndex + 1}`;
      const indicatorKey = normalizedIndicatorKey(indicatorName);
      const reusable = indicatorKey
        ? availableByName
            .get(indicatorKey)
            ?.find((candidate) => !usedIndicatorIds.has(candidate.id))
        : undefined;
      const indicatorId = reusable?.id ?? randomUUID();

      if (reusable) {
        usedIndicatorIds.add(reusable.id);
        await exec(
          client,
          `UPDATE rubric_indicators
              SET section_id = $1,
                  name = $2,
                  description = $3,
                  sort_order = $4,
                  question_type = $5::"IndicatorQuestionType",
                  score_options = $6::jsonb,
                  placeholder_text = $7,
                  is_required = $8
            WHERE id = $9`,
          sectionRow!.id,
          indicatorName,
          text(indicator.description),
          indicatorIndex,
          indicator.questionType ?? "SCALE",
          JSON.stringify(indicator.scoreOptions ?? null),
          text(indicator.placeholderText),
          indicator.isRequired ?? true,
          reusable.id,
        );
      } else {
        usedIndicatorIds.add(indicatorId);
        await exec(
          client,
          `INSERT INTO rubric_indicators
             (id, section_id, name, description, sort_order, question_type, score_options, placeholder_text, is_required, created_at)
           VALUES ($1, $2, $3, $4, $5, $6::"IndicatorQuestionType", $7::jsonb, $8, $9, NOW())`,
          indicatorId,
          sectionRow!.id,
          indicatorName,
          text(indicator.description),
          indicatorIndex,
          indicator.questionType ?? "SCALE",
          JSON.stringify(indicator.scoreOptions ?? null),
          text(indicator.placeholderText),
          indicator.isRequired ?? true,
        );
      }
    }
  }

  const leftovers = existingIndicators.filter(
    (indicator) => !usedIndicatorIds.has(indicator.id),
  );
  const answeredLeftovers = leftovers.filter(
    (indicator) => Number(indicator.answer_count) > 0,
  );
  if (answeredLeftovers.length > 0) {
    const archiveName = `Legacy Imported Answers — ${template.name}`;
    let archiveTemplate = await one<{ id: string }>(
      client,
      `SELECT id FROM rubric_templates WHERE name = $1 LIMIT 1`,
      archiveName,
    );
    if (!archiveTemplate) {
      archiveTemplate = await one<{ id: string }>(
        client,
        `INSERT INTO rubric_templates
           (id, name, description, is_global, is_active, template_type, created_at, updated_at)
         VALUES ($1, $2, $3, false, false, 'CLASSROOM_OBSERVATION', NOW(), NOW())
         RETURNING id`,
        randomUUID(),
        archiveName,
        `Archived unmatched answer fields from ${template.name}.`,
      );
    }
    let legacySection = await one<{ id: string }>(
      client,
      `SELECT id FROM rubric_sections
        WHERE template_id = $1 AND name = 'Legacy Imported Answers'
        LIMIT 1`,
      archiveTemplate!.id,
    );
    if (!legacySection) {
      legacySection = await one<{ id: string }>(
        client,
        `INSERT INTO rubric_sections (id, template_id, name, weight, sort_order, created_at)
         VALUES ($1, $2, 'Legacy Imported Answers', 0, 0, NOW()) RETURNING id`,
        randomUUID(),
        archiveTemplate!.id,
      );
    }
    const archiveSort = await one<{ next_sort: number }>(
      client,
      `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_sort
         FROM rubric_indicators WHERE section_id = $1`,
      legacySection!.id,
    );
    for (const [index, indicator] of answeredLeftovers.entries()) {
      await exec(
        client,
        `UPDATE rubric_indicators
            SET section_id = $1, sort_order = $2, is_required = false
          WHERE id = $3`,
        legacySection!.id,
        (archiveSort?.next_sort ?? 0) + index,
        indicator.id,
      );
    }
  }

  const unusedIds = leftovers
    .filter((indicator) => Number(indicator.answer_count) === 0)
    .map((indicator) => indicator.id);
  for (const indicatorId of unusedIds) {
    await exec(client, `DELETE FROM rubric_indicators WHERE id = $1`, indicatorId);
  }
  await exec(
    client,
    `DELETE FROM rubric_sections rs
      WHERE rs.template_id = $1
        AND NOT EXISTS (
          SELECT 1 FROM rubric_indicators ri WHERE ri.section_id = rs.id
        )`,
    templateId,
  );
}

async function ensureTemplate(
  client: PrismaClient,
  template: SourceTemplate,
  workflowId: string,
): Promise<string> {
  const name = text(template.name) ?? "NLSmartrack Observation";
  let rubric = await findTemplate(client, template);
  if (!rubric) {
    rubric = await one<{ id: string }>(
      client,
      `INSERT INTO rubric_templates (id, name, description, is_global, is_active, template_type, created_at, updated_at)
       VALUES ($1, $2, $3, true, $4, 'CLASSROOM_OBSERVATION', NOW(), NOW()) RETURNING id`,
      randomUUID(),
      name,
      text(template.description) ?? "Migrated from NLSmartrack.",
      template.isActive ?? true,
    );
  } else {
    await exec(
      client,
      `UPDATE rubric_templates
          SET name = $1, description = $2, is_active = $3, updated_at = NOW()
        WHERE id = $4`,
      name,
      text(template.description) ?? "Migrated from NLSmartrack.",
      template.isActive ?? true,
      rubric.id,
    );
  }
  if (!rubric) throw new Error(`Failed to create rubric template ${name}.`);

  await syncTemplateStructure(client, rubric.id, template);

  for (const alias of template.aliases ?? []) {
    await exec(
      client,
      `UPDATE rubric_templates
          SET is_active = false, updated_at = NOW()
        WHERE id <> $1
          AND template_type = 'CLASSROOM_OBSERVATION'
          AND lower(name) = lower($2)`,
      rubric.id,
      alias,
    );
  }

  const departmentRoles = await many<{ id: string }>(
    client,
    `SELECT id FROM department_roles WHERE role::text = 'staff'`,
  );
  for (const departmentRole of departmentRoles) {
    await exec(
      client,
      `INSERT INTO role_workflow_assignments (id, department_role_id, workflow_id, rubric_id, is_active, created_at)
       SELECT $1, $2, $3, $4, true, NOW()
       WHERE NOT EXISTS (
         SELECT 1 FROM role_workflow_assignments
         WHERE department_role_id = $2 AND workflow_id = $3 AND rubric_id = $4
       )`,
      randomUUID(),
      departmentRole.id,
      workflowId,
      rubric.id,
    );
  }

  await exec(
    client,
    `INSERT INTO migration_log (entity_type, source_id, target_id, notes)
     VALUES ('rubric_template', $1, $2, 'imported from NLSmartrack')
     ON CONFLICT (entity_type, source_id) DO UPDATE SET target_id = EXCLUDED.target_id, status = 'success', migrated_at = NOW()`,
    text(template.sourceId) ?? name,
    rubric.id,
  );

  return rubric.id;
}

function findUserId(ref: unknown, userMap: Map<string, string>): string | null {
  const raw = text(ref);
  const candidates = [raw, key(raw)].filter(Boolean) as string[];

  if (raw) {
    const code =
      raw.match(/\(([\d.]+)\)/)?.[1] ??
      raw.match(/\b\d{2}\.\d{2}\.\d{3}\b/)?.[0];
    if (code) candidates.push(code, code.toLowerCase());

    const nameBeforeCode = raw
      .replace(/\([^)]*\)/g, "")
      .split(" - ")[0]
      ?.trim();
    if (nameBeforeCode)
      candidates.push(nameBeforeCode, nameBeforeCode.toLowerCase());
  }

  for (const candidate of candidates) {
    const found =
      userMap.get(candidate) ?? userMap.get(candidate.toLowerCase());
    if (found) return found;
  }
  return null;
}

const CHOICE_ANSWER_VALUES = new Set(
  [
    "All of the time",
    "Most of the time",
    "Some of the time",
    "Never",
    "No opportunity to observe",
    "Full",
    "Partial",
    "Not in Place",
    "Not Observed",
    "Yes",
    "No",
    "N/A",
    "Not Yet",
    "Consistently",
    "Sometimes",
    "Rarely",
    "Evidence",
    "Evidence (E)",
    "No Evidence",
    "No Evidence (NE)",
    "Not Applicable",
  ].map((value) => value.toLowerCase()),
);

function normalizeIndicatorName(value: string): string {
  const normalized = value
    .replace(/^\s*\d+\.\s+/, "")
    .replace(/\s+\*$/, "")
    .replace(/\s*:\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (/^vii\.\s*comments?$/i.test(normalized)) return "Strengths";
  return normalized;
}

function inferQuestionType(
  indicatorName: string,
  answerNote: string | null,
): "SCALE" | "TEXT" | "CHOICE" {
  if (
    /\b(notes?|comments?|feedback|strengths|areas for growth|next steps|vii\.\s*comments?)\b/i.test(
      indicatorName,
    )
  ) {
    return "TEXT";
  }
  if (answerNote && CHOICE_ANSWER_VALUES.has(answerNote.toLowerCase())) {
    return "CHOICE";
  }
  if (answerNote && answerNote.length > 300) return "TEXT";
  return "SCALE";
}

async function ensureIndicator(
  client: PrismaClient,
  templateId: string,
  sectionName: string | null,
  indicatorOccurrence: number,
  indicatorName: string,
  fallbackQuestionType: "SCALE" | "TEXT" | "CHOICE" = "SCALE",
): Promise<{
  id: string;
  questionType: "SCALE" | "TEXT" | "CHOICE";
} | null> {
  const existing = await one<{
    id: string;
    question_type: "SCALE" | "TEXT" | "CHOICE";
  }>(
    client,
    `SELECT ri.id, ri.question_type::text AS question_type
     FROM rubric_indicators ri
     JOIN rubric_sections rs ON rs.id = ri.section_id
    WHERE rs.template_id::text = $1::text
      AND lower(regexp_replace(regexp_replace(ri.name, '^\\s*\\d+\\.\\s+', ''), '\\s*:\\s*$', '')) = lower($2)
      AND ($3::text IS NULL OR lower(rs.name) = lower($3))
    ORDER BY rs.sort_order ASC, ri.sort_order ASC
    OFFSET $4
    LIMIT 1`,
    templateId,
    indicatorName,
    sectionName,
    indicatorOccurrence,
  );
  if (existing) {
    return { id: existing.id, questionType: existing.question_type };
  }

  const sourceTemplate = await one<{ name: string }>(
    client,
    `SELECT name FROM rubric_templates WHERE id::text = $1::text LIMIT 1`,
    templateId,
  );
  const archiveName = `Legacy Imported Answers — ${sourceTemplate?.name ?? templateId}`;
  let archiveTemplate = await one<{ id: string }>(
    client,
    `SELECT id FROM rubric_templates WHERE name = $1 LIMIT 1`,
    archiveName,
  );
  if (!archiveTemplate) {
    archiveTemplate = await one<{ id: string }>(
      client,
      `INSERT INTO rubric_templates
         (id, name, description, is_global, is_active, template_type, created_at, updated_at)
       VALUES ($1, $2, $3, false, false, 'CLASSROOM_OBSERVATION', NOW(), NOW())
       RETURNING id`,
      randomUUID(),
      archiveName,
      `Archived unmatched answer fields from ${sourceTemplate?.name ?? "an imported template"}.`,
    );
  }

  let section = await one<{ id: string }>(
    client,
    `SELECT id FROM rubric_sections
      WHERE template_id = $1 AND name = 'Legacy Imported Answers'
      LIMIT 1`,
    archiveTemplate!.id,
  );
  if (!section) {
    section = await one<{ id: string }>(
      client,
      `INSERT INTO rubric_sections (id, template_id, name, weight, sort_order, created_at)
       VALUES ($1, $2, 'Legacy Imported Answers', 0, 0, NOW()) RETURNING id`,
      randomUUID(),
      archiveTemplate!.id,
    );
  }

  const archivedExisting = await one<{ id: string }>(
    client,
    `SELECT ri.id
       FROM rubric_indicators ri
      WHERE ri.section_id = $1
        AND lower(regexp_replace(regexp_replace(ri.name, '^\\s*\\d+\\.\\s+', ''), '\\s*:\\s*$', '')) = lower($2)
      LIMIT 1`,
    section!.id,
    indicatorName,
  );
  if (archivedExisting) {
    return { id: archivedExisting.id, questionType: fallbackQuestionType };
  }

  const sort = await one<{ sort_order: number }>(
    client,
    `SELECT COALESCE(MAX(sort_order), -1) + 1 AS sort_order FROM rubric_indicators WHERE section_id::text = $1::text`,
    section!.id,
  );

  const created = await one<{ id: string }>(
    client,
    `INSERT INTO rubric_indicators (id, section_id, name, sort_order, question_type, is_required, created_at)
   VALUES ($1, $2, $3, $4, $5::"IndicatorQuestionType", false, NOW()) RETURNING id`,
    randomUUID(),
    section!.id,
    indicatorName,
    sort?.sort_order ?? 0,
    fallbackQuestionType,
  );

  return created
    ? { id: created.id, questionType: fallbackQuestionType }
    : null;
}

async function ensureImportedObservation(
  client: PrismaClient,
  obs: SourceObservation,
  userMap: Map<string, string>,
  templateMap: Map<string, string>,
): Promise<"imported" | "updated" | "error"> {
  const sourceId = text(obs.sourceId ?? obs.id) ?? randomUUID();
  const existing = await one<{ id: string }>(
    client,
    `SELECT id FROM observations WHERE nlsmartrack_id = $1 LIMIT 1`,
    sourceId,
  );

  const staffId = findUserId(
    obs.staffId ??
      obs.staff_id ??
      obs.observedEmail ??
      obs.observedCode ??
      obs.observee_code ??
      obs.observedName ??
      obs.observee_name,
    userMap,
  );
  if (!staffId) {
    console.warn(
      `Skipping observation ${sourceId}: observed staff could not be matched.`,
    );
    return "error";
  }

  const managerId = findUserId(
    obs.managerId ?? obs.manager_id ?? obs.observerEmail ?? obs.observerName,
    userMap,
  );
  const rubricName =
    text(obs.rubricName ?? obs.rubric_name ?? obs.form_name) ??
    "NLSmartrack Observation";
  const templateId =
    templateMap.get(rubricName.toLowerCase()) ??
    templateMap.values().next().value;
  if (!templateId) {
    console.warn(
      `Skipping observation ${sourceId}: no migrated observation template is available.`,
    );
    return "error";
  }

  const status = mapStatus(obs.status);
  const observationId = existing?.id ?? randomUUID();
  const createdAt = dateOrNull(obs.createdAt ?? obs.created_at) ?? new Date();
  const submittedAt =
    dateOrNull(obs.submittedAt ?? obs.submitted_at) ??
    (status === "draft" ? null : createdAt);
  const acknowledgedAt =
    dateOrNull(obs.acknowledgedAt ?? obs.acknowledged_at) ??
    (status === "acknowledged" ? submittedAt : null);

  if (!existing) {
    await exec(
      client,
      `INSERT INTO observations
         (id, "staffId", "managerId", template_id, status, created_at, updated_at, submitted_at, acknowledged_at, acknowledgement_response, observation_date, nlsmartrack_id)
       VALUES ($1, $2, $3, $4, $5::"ObservationStatus", $6, NOW(), $7, $8, $9, $6, $10)`,
      observationId,
      staffId,
      managerId,
      templateId,
      status,
      createdAt,
      submittedAt,
      acknowledgedAt,
      status === "acknowledged" ? text(obs.feedback) : null,
      sourceId,
    );
  } else {
    await exec(
      client,
      `UPDATE observations
          SET "managerId" = COALESCE($1, "managerId"),
              "staffId" = $2,
              template_id = $3,
              status = $4::"ObservationStatus",
              created_at = $5,
              updated_at = NOW(),
              submitted_at = $6,
              acknowledged_at = $7,
              acknowledgement_response = $8,
              observation_date = $5
        WHERE id = $9`,
      managerId,
      staffId,
      templateId,
      status,
      createdAt,
      submittedAt,
      acknowledgedAt,
      status === "acknowledged" ? text(obs.feedback) : null,
      observationId,
    );
  }

  await exec(
    client,
    `DELETE FROM observation_answers WHERE observation_id = $1`,
    observationId,
  );

  const answers = obs.answers ?? [];
  for (const answer of answers) {
    const indicatorName = normalizeIndicatorName(
      text(answer.indicatorName ?? answer.indicator_name) ??
        "Overall Observation",
    );
    const answerNote = text(answer.note);
    const inferredQuestionType = inferQuestionType(indicatorName, answerNote);
    const indicator = await ensureIndicator(
      client,
      templateId,
      text(answer.sectionName ?? answer.section_name),
      answer.indicatorOccurrence ?? answer.indicator_occurrence ?? 0,
      indicatorName,
      inferredQuestionType,
    );
    if (!indicator) continue;
    const questionType = indicator.questionType;

    await exec(
      client,
      `INSERT INTO observation_answers (id, observation_id, indicator_id, score, note, text_value, selected_option, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
       ON CONFLICT (observation_id, indicator_id) DO UPDATE SET
         score = EXCLUDED.score,
         note = EXCLUDED.note,
         text_value = EXCLUDED.text_value,
         selected_option = EXCLUDED.selected_option,
         updated_at = NOW()`,
      randomUUID(),
      observationId,
      indicator.id,
      questionType === "TEXT" ? 0 : (answer.score ?? 0),
      null,
      questionType === "TEXT" ? answerNote : null,
      questionType === "CHOICE" ? answerNote : null,
    );
  }

  if (!existing) {
    await exec(
      client,
      `INSERT INTO observation_updates (id, observation_id, updated_by_id, status_from, status_to, notes, created_at)
       VALUES ($1, $2, $3, NULL, $4, $5, NOW())`,
      randomUUID(),
      observationId,
      managerId,
      status,
      `Imported from NLSmartrack${rubricName ? ` (${rubricName})` : ""}`,
    );
  }

  await exec(
    client,
    `INSERT INTO migration_log (entity_type, source_id, target_id, notes)
     VALUES ('observation', $1, $2, $3)
     ON CONFLICT (entity_type, source_id) DO UPDATE SET target_id = EXCLUDED.target_id, status = 'success', notes = EXCLUDED.notes, migrated_at = NOW()`,
    sourceId,
    observationId,
    `imported from NLSmartrack rubric ${rubricName}`,
  );

  return existing ? "updated" : "imported";
}

async function cleanupUnusedPollutedIndicators(
  client: PrismaClient,
): Promise<void> {
  await exec(
    client,
    `DELETE FROM rubric_indicators ri
      USING rubric_sections rs, rubric_templates rt
      WHERE ri.section_id = rs.id
        AND rs.template_id = rt.id
        AND rt.template_type = 'CLASSROOM_OBSERVATION'
        AND NOT EXISTS (
          SELECT 1 FROM observation_answers oa WHERE oa.indicator_id = ri.id
        )
        AND (
          char_length(ri.name) > 500
          OR ri.name ~ '\\d+\\. .*: .* \\d+\\. '
        )`,
  );
}

export async function seedNlsmartrack(client: PrismaClient): Promise<void> {
  const data = loadSourceData();
  if (!data) return;

  console.log("Seeding NLSmartrack migrated data...");
  await detectRoleEnumTypes(client);

  const workflowId = await ensureWorkflow(client);
  const departmentMap = new Map<string, string>();

  for (const department of data.departments ?? []) {
    const departmentName = text(department.name);
    if (!departmentName) continue;
    const departmentId = await ensureDepartment(client, departmentName);
    departmentMap.set(departmentName.toLowerCase(), departmentId);
  }

  const users = normalizeUsers(data);
  for (const user of users) {
    const departmentName = text(user.department);
    if (departmentName && !departmentMap.has(departmentName.toLowerCase())) {
      departmentMap.set(
        departmentName.toLowerCase(),
        await ensureDepartment(client, departmentName),
      );
    }
  }

  const departmentIds = [...departmentMap.values()];
  await ensureDepartmentRole(client, null, "staff");
  for (const departmentId of departmentIds) {
    await ensureDepartmentRole(client, departmentId, "staff");
  }

  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
  const userMap = new Map<string, string>();

  for (const user of users) {
    const departmentId = key(user.department)
      ? (departmentMap.get(key(user.department)!) ?? null)
      : null;
    const userId = await ensureUser(client, user, passwordHash, departmentId);
    for (const alias of [
      user.id,
      user.code,
      user.email,
      user.name,
      user.fullName,
    ]) {
      const value = text(alias);
      if (value) {
        userMap.set(value, userId);
        userMap.set(value.toLowerCase(), userId);
      }
    }
  }

  const templateMap = new Map<string, string>();
  for (const template of normalizeTemplates(data)) {
    const templateId = await ensureTemplate(client, template, workflowId);
    for (const alias of [template.name, ...(template.aliases ?? [])]) {
      const aliasKey = key(alias);
      if (aliasKey) templateMap.set(aliasKey, templateId);
    }
  }

  let imported = 0;
  let updated = 0;
  let errors = 0;
  for (const observation of data.observations ?? []) {
    const result = await ensureImportedObservation(
      client,
      observation,
      userMap,
      templateMap,
    );
    if (result === "imported") imported += 1;
    if (result === "updated") updated += 1;
    if (result === "error") errors += 1;
  }

  await cleanupUnusedPollutedIndicators(client);

  console.log(
    `NLSmartrack seed completed: ${users.length} users, ${new Set(templateMap.values()).size} templates, ${imported} observations imported, ${updated} updated, ${errors} errors.`,
  );
}

if (process.argv[1]?.endsWith("seed-nlsmartrack.ts")) {
  const prisma = createPrismaClient();
  seedNlsmartrack(prisma)
    .catch((error) => {
      console.error("NLSmartrack seed failed:", error);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
