import type { ExtractedFields } from "./schema";

/**
 * Weighbridges round, and tickets often print a net weight rounded to the
 * nearest 10 or 20 kg. This tolerance lets a rounded ticket through while still
 * catching a transcription error.
 */
export const WEIGHT_TOLERANCE_KG = 20;

/** Fields a waste transfer note must carry to be usable downstream. */
const REQUIRED_FIELDS = [
  "carrier_name",
  "vehicle_plate",
  "waste_stream_code",
  "document_date",
  "site_name",
] as const satisfies readonly (keyof ExtractedFields)[];

/** Display names, in the order the fields are shown in the UI. */
export const FIELD_LABELS: Record<keyof ExtractedFields, string> = {
  carrier_name: "Carrier name",
  vehicle_plate: "Vehicle plate",
  waste_stream_code: "Waste stream code",
  gross_weight_kg: "Gross weight",
  tare_weight_kg: "Tare weight",
  net_weight_kg: "Net weight",
  document_date: "Document date",
  site_name: "Site name",
};

export type IssueCode =
  | "missing_field"
  | "missing_weight"
  | "weight_mismatch"
  | "tare_exceeds_gross"
  | "non_positive_weight"
  | "malformed_date"
  | "future_date";

export interface ValidationIssue {
  /** The field at fault, or null when the issue is about the record as a whole. */
  field: keyof ExtractedFields | null;
  code: IssueCode;
  message: string;
}

export interface ValidationResult {
  status: "clean" | "exception";
  record: ExtractedFields;
  /** Empty when status is "clean". */
  issues: ValidationIssue[];
}

/** True only for a real YYYY-MM-DD calendar date, so 2026-02-31 is rejected. */
function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10) === value ? date : null;
}

/**
 * Checks an extracted record against the intake rules.
 *
 * Extraction decides what the document says; this decides whether that is
 * usable. A record with any issue is an exception, and every issue carries a
 * message stating why.
 */
export function validateRecord(
  record: ExtractedFields,
  now: Date = new Date(),
): ValidationResult {
  const issues: ValidationIssue[] = [];
  const { gross_weight_kg: gross, tare_weight_kg: tare, net_weight_kg: net } = record;

  for (const field of REQUIRED_FIELDS) {
    if (record[field] === null) {
      issues.push({
        field,
        code: "missing_field",
        message: `${FIELD_LABELS[field]} is missing from the document.`,
      });
    }
  }

  // A net weight alone is enough; otherwise both gross and tare are needed to derive one.
  if (net === null && (gross === null || tare === null)) {
    issues.push({
      field: null,
      code: "missing_weight",
      message:
        "No usable weight: the document must show a net weight, or both a gross and a tare weight.",
    });
  }

  for (const [field, value] of [
    ["gross_weight_kg", gross],
    ["tare_weight_kg", tare],
    ["net_weight_kg", net],
  ] as const) {
    if (value !== null && value <= 0) {
      issues.push({
        field,
        code: "non_positive_weight",
        message: `${FIELD_LABELS[field]} reads ${value} kg, which is not a valid weight.`,
      });
    }
  }

  if (gross !== null && tare !== null && tare >= gross) {
    issues.push({
      field: "tare_weight_kg",
      code: "tare_exceeds_gross",
      message: `Tare weight (${tare} kg) is not less than gross weight (${gross} kg).`,
    });
  }

  if (gross !== null && tare !== null && net !== null) {
    const derived = gross - tare;
    if (Math.abs(derived - net) > WEIGHT_TOLERANCE_KG) {
      issues.push({
        field: "net_weight_kg",
        code: "weight_mismatch",
        message: `Gross minus tare is ${derived} kg but net weight reads ${net} kg, a difference of ${Math.abs(derived - net)} kg.`,
      });
    }
  }

  if (record.document_date !== null) {
    const date = parseIsoDate(record.document_date);
    if (date === null) {
      issues.push({
        field: "document_date",
        code: "malformed_date",
        message: `Document date '${record.document_date}' is not a valid YYYY-MM-DD date.`,
      });
    } else if (date.getTime() > now.getTime()) {
      issues.push({
        field: "document_date",
        code: "future_date",
        message: `Document date ${record.document_date} is in the future.`,
      });
    }
  }

  return {
    status: issues.length === 0 ? "clean" : "exception",
    record,
    issues,
  };
}
