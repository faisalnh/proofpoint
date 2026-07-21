import { randomUUID } from "crypto";
import { pool, queryOne } from "@/lib/db";

export const OBSERVATION_AUTO_ACK_SETTING_KEY =
  "observation_auto_acknowledgement";

export interface ObservationAutoAcknowledgementSettings {
  enabled: boolean;
  days: number;
}

interface SettingRow {
  value: unknown;
}

interface DueObservationRow {
  id: string;
  status: "pending" | "submitted";
}

const DEFAULT_SETTINGS: ObservationAutoAcknowledgementSettings = {
  enabled: true,
  days: 30,
};

function normalizeSettings(value: unknown): ObservationAutoAcknowledgementSettings {
  if (!value || typeof value !== "object") return DEFAULT_SETTINGS;
  const candidate = value as { enabled?: unknown; days?: unknown };
  const days = Number(candidate.days);
  return {
    enabled:
      typeof candidate.enabled === "boolean"
        ? candidate.enabled
        : DEFAULT_SETTINGS.enabled,
    days:
      Number.isInteger(days) && days >= 1 && days <= 3650
        ? days
        : DEFAULT_SETTINGS.days,
  };
}

export async function getObservationAutoAcknowledgementSettings(): Promise<ObservationAutoAcknowledgementSettings> {
  const row = await queryOne<SettingRow>(
    `SELECT value
       FROM system_settings
      WHERE key = $1`,
    [OBSERVATION_AUTO_ACK_SETTING_KEY],
  );
  return normalizeSettings(row?.value);
}

export async function saveObservationAutoAcknowledgementSettings(
  settings: ObservationAutoAcknowledgementSettings,
  updatedById: string,
): Promise<ObservationAutoAcknowledgementSettings> {
  const normalized = normalizeSettings(settings);
  await queryOne(
    `INSERT INTO system_settings
       (key, value, description, updated_by_id, created_at, updated_at)
     VALUES ($1, $2::jsonb, $3, $4, NOW(), NOW())
     ON CONFLICT (key) DO UPDATE SET
       value = EXCLUDED.value,
       description = EXCLUDED.description,
       updated_by_id = EXCLUDED.updated_by_id,
       updated_at = NOW()
     RETURNING key`,
    [
      OBSERVATION_AUTO_ACK_SETTING_KEY,
      JSON.stringify(normalized),
      "Automatically acknowledge submitted observations when the observee has not responded within the configured number of days.",
      updatedById,
    ],
  );
  return normalized;
}

export async function autoAcknowledgeOverdueObservations(): Promise<{
  processed: number;
  settings: ObservationAutoAcknowledgementSettings;
}> {
  const settings = await getObservationAutoAcknowledgementSettings();
  if (!settings.enabled) return { processed: 0, settings };

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dueResult = await client.query<DueObservationRow>(
      `SELECT id, status::text AS status
         FROM observations
        WHERE status IN ('pending', 'submitted')
          AND submitted_at IS NOT NULL
          AND submitted_at <= NOW() - ($1::integer * INTERVAL '1 day')
        FOR UPDATE SKIP LOCKED`,
      [settings.days],
    );

    const response = `Automatically acknowledged after ${settings.days} days without an observee response.`;
    for (const observation of dueResult.rows) {
      const updated = await client.query(
        `UPDATE observations
            SET status = 'acknowledged',
                acknowledged_at = NOW(),
                acknowledgement_response = $2,
                updated_at = NOW()
          WHERE id = $1
            AND status IN ('pending', 'submitted')`,
        [observation.id, response],
      );
      if (updated.rowCount !== 1) continue;

      await client.query(
        `INSERT INTO observation_updates
           (id, observation_id, updated_by_id, status_from, status_to, event_type, notes, created_at)
         VALUES ($1, $2, NULL, $3, 'acknowledged', 'auto_acknowledged', $4, NOW())`,
        [randomUUID(), observation.id, observation.status, response],
      );
    }

    await client.query("COMMIT");
    return { processed: dueResult.rows.length, settings };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
