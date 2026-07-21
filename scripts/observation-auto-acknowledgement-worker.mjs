import pg from "pg";

const { Pool } = pg;
const INTERVAL_MS = 6 * 60 * 60 * 1000;
const STARTUP_DELAY_MS = 60 * 1000;
const SETTING_KEY = "observation_auto_acknowledgement";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 2,
  idleTimeoutMillis: 30_000,
});

function normalizeSettings(value) {
  const days = Number(value?.days);
  return {
    enabled: typeof value?.enabled === "boolean" ? value.enabled : true,
    days: Number.isInteger(days) && days >= 1 && days <= 3650 ? days : 30,
  };
}

async function processOverdueObservations() {
  const client = await pool.connect();
  try {
    const settingResult = await client.query(
      "SELECT value FROM system_settings WHERE key = $1",
      [SETTING_KEY],
    );
    const settings = normalizeSettings(settingResult.rows[0]?.value);
    if (!settings.enabled) return 0;

    await client.query("BEGIN");
    const response = `Automatically acknowledged after ${settings.days} days without an observee response.`;
    const result = await client.query(
      `WITH due AS (
         SELECT id, status::text AS status
           FROM observations
          WHERE status IN ('pending', 'submitted')
            AND submitted_at IS NOT NULL
            AND submitted_at <= NOW() - ($1::integer * INTERVAL '1 day')
          FOR UPDATE SKIP LOCKED
       ), updated AS (
         UPDATE observations observation
            SET status = 'acknowledged',
                acknowledged_at = NOW(),
                acknowledgement_response = $2,
                updated_at = NOW()
           FROM due
          WHERE observation.id = due.id
            AND observation.status IN ('pending', 'submitted')
         RETURNING observation.id, due.status
       )
       INSERT INTO observation_updates
         (id, observation_id, updated_by_id, status_from, status_to, event_type, notes, created_at)
       SELECT gen_random_uuid(), id, NULL, status, 'acknowledged', 'auto_acknowledged', $2, NOW()
         FROM updated
       RETURNING observation_id`,
      [settings.days, response],
    );
    await client.query("COMMIT");
    return result.rowCount ?? 0;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function run() {
  try {
    const processed = await processOverdueObservations();
    if (processed > 0) {
      console.log(
        `[observation-auto-ack] acknowledged ${processed} overdue observation(s)`,
      );
    }
  } catch (error) {
    console.error("[observation-auto-ack] scheduled run failed:", error);
  }
}

if (process.argv.includes("--once")) {
  await run();
  await pool.end();
} else {
  setTimeout(() => {
    void run();
    setInterval(() => void run(), INTERVAL_MS);
  }, STARTUP_DELAY_MS);
}

process.on("SIGTERM", async () => {
  await pool.end();
  process.exit(0);
});
