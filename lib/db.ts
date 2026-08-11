import { neon } from "@neondatabase/serverless";
import type { ValidationResult } from "./validate";

/**
 * Stores a validated result and returns the new row's id.
 *
 * Exceptions are stored alongside clean records — a record that failed the
 * intake rules is the one someone has to go and look at, so throwing it away
 * would defeat the purpose of the table.
 *
 * Returns null when DATABASE_URL is not set: the app still extracts and
 * validates without a database, it just has nowhere to put the result.
 */
export async function saveResult(
  result: ValidationResult,
  fileName: string,
): Promise<number | null> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.warn("DATABASE_URL is not set; this result was not saved.");
    return null;
  }

  const sql = neon(connectionString);
  const { record, status, issues } = result;

  // Every interpolated value below is sent as a bound parameter, not as SQL text.
  const rows = await sql`
    insert into intake_records (
      file_name,
      carrier_name,
      vehicle_plate,
      waste_stream_code,
      gross_weight_kg,
      tare_weight_kg,
      net_weight_kg,
      document_date,
      site_name,
      status,
      issues
    ) values (
      ${fileName},
      ${record.carrier_name},
      ${record.vehicle_plate},
      ${record.waste_stream_code},
      ${record.gross_weight_kg},
      ${record.tare_weight_kg},
      ${record.net_weight_kg},
      ${record.document_date},
      ${record.site_name},
      ${status},
      ${JSON.stringify(issues)}
    )
    returning id
  `;

  // Postgres returns a bigint as a string, to protect ids beyond JavaScript's
  // safe integer range. This table will not get there.
  return Number(rows[0].id);
}
