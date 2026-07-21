import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

const migrationDatabaseUrl = process.env.MIGRATION_TEST_DATABASE_URL?.trim();
const applicationDatabaseUrl = process.env.DATABASE_URL?.trim();

if (!migrationDatabaseUrl) {
  console.error(
    "MIGRATION_TEST_DATABASE_URL is required. It must point to a disposable PostgreSQL database because this check resets it.",
  );
  process.exit(1);
}

if (applicationDatabaseUrl && migrationDatabaseUrl === applicationDatabaseUrl) {
  console.error(
    "MIGRATION_TEST_DATABASE_URL must not equal DATABASE_URL. The migration check destroys all data in its target database.",
  );
  process.exit(1);
}

const prisma = path.join(
  process.cwd(),
  "node_modules",
  ".bin",
  process.platform === "win32" ? "prisma.cmd" : "prisma",
);
const environment = {
  ...process.env,
  DATABASE_URL: migrationDatabaseUrl,
};

function run(args, failureMessage) {
  const result = spawnSync(prisma, args, {
    stdio: "inherit",
    env: environment,
  });

  if (result.error || result.status !== 0) {
    if (result.error) console.error(result.error);
    console.error(failureMessage);
    process.exit(result.status ?? 1);
  }
}

run(["validate"], "Prisma schema validation failed.");
run(
  ["migrate", "reset", "--force"],
  "Failed to rebuild MIGRATION_TEST_DATABASE_URL from the committed migration history.",
);
run(["migrate", "status"], "The disposable database has pending or failed migrations.");
run(
  ["migrate", "deploy"],
  "A second migration deploy was not idempotent on the disposable database.",
);

console.log("Migration history successfully rebuilds a clean database with no pending migrations.");
