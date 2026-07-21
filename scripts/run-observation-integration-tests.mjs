import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const applicationDatabaseUrl = process.env.DATABASE_URL?.trim();

if (!testDatabaseUrl) {
  console.error(
    "TEST_DATABASE_URL is required for observation integration tests. Configure a migrated disposable database that is separate from DATABASE_URL.",
  );
  process.exit(1);
}

if (applicationDatabaseUrl && testDatabaseUrl === applicationDatabaseUrl) {
  console.error(
    "TEST_DATABASE_URL must not be the same as DATABASE_URL. Integration tests create and delete fixture records.",
  );
  process.exit(1);
}

const binary = (name) =>
  path.join(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? `${name}.cmd` : name,
  );
const testEnvironment = {
  ...process.env,
  DATABASE_URL: testDatabaseUrl,
  NODE_ENV: "test",
  EMAIL_ENABLED: "false",
};

const schemaReset = spawnSync(
  binary("prisma"),
  ["db", "push", "--force-reset", "--accept-data-loss"],
  {
    stdio: "inherit",
    env: testEnvironment,
  },
);
if (schemaReset.error || schemaReset.status !== 0) {
  if (schemaReset.error) console.error(schemaReset.error);
  console.error("Failed to rebuild the disposable TEST_DATABASE_URL before observation integration tests.");
  process.exit(schemaReset.status ?? 1);
}

const result = spawnSync(
  binary("tsx"),
  ["--test", "--test-concurrency=1", "src/features/observations/server/observation-api.integration-test.ts"],
  {
    stdio: "inherit",
    env: testEnvironment,
  },
);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
