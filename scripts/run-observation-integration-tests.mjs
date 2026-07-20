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

const tsxBinary = path.join(
  process.cwd(),
  "node_modules",
  ".bin",
  process.platform === "win32" ? "tsx.cmd" : "tsx",
);
const result = spawnSync(
  tsxBinary,
  ["--test", "src/features/observations/server/observation-api.integration-test.ts"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl,
      NODE_ENV: "test",
    },
  },
);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
