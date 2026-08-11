import { z } from "zod";

/**
 * The eight fields extracted from a waste transfer note or weighbridge ticket.
 *
 * Every field is nullable but none are optional: the model must return a key for
 * each one, and `null` is the correct answer when the value is absent from the
 * document or too degraded to read. That distinction is what stops a missing
 * field from being silently invented.
 *
 * This schema is the single source of truth. It is converted to JSON Schema for
 * the Claude tool definition, and used again to validate what Claude returns.
 */
export const extractedFieldsSchema = z.object({
  carrier_name: z
    .string()
    .nullable()
    .describe(
      "Registered name of the waste carrier or haulier company transporting the load. Null if not printed on the document or not legible.",
    ),
  vehicle_plate: z
    .string()
    .nullable()
    .describe(
      "Vehicle registration number of the truck, exactly as printed, including spaces. Null if not printed on the document or not legible.",
    ),
  waste_stream_code: z
    .string()
    .nullable()
    .describe(
      "Waste classification code identifying the material, such as an EWC or List of Waste code like '17 01 01'. Copy it exactly as printed; do not infer a code from a written material description. Null if no code is printed or it is not legible.",
    ),
  gross_weight_kg: z
    .number()
    .nullable()
    .describe(
      "Gross weight (laden vehicle) in kilograms. Convert if the document uses tonnes. Null if not printed on the document or not legible.",
    ),
  tare_weight_kg: z
    .number()
    .nullable()
    .describe(
      "Tare weight (empty vehicle) in kilograms. Convert if the document uses tonnes. Null if not printed on the document or not legible.",
    ),
  net_weight_kg: z
    .number()
    .nullable()
    .describe(
      "Net weight of the waste in kilograms, as printed on the document. Convert if the document uses tonnes. Do not calculate it from gross and tare; return null if only a gross and tare are printed.",
    ),
  document_date: z
    .string()
    .nullable()
    .describe(
      "Date of the transfer or weighing, as ISO 8601 YYYY-MM-DD. Convert from whatever format is printed. Null if no date is printed or it is not legible.",
    ),
  site_name: z
    .string()
    .nullable()
    .describe(
      "Name of the site or facility receiving the waste. Null if not printed on the document or not legible.",
    ),
});

export type ExtractedFields = z.infer<typeof extractedFieldsSchema>;

/**
 * JSON Schema derived from the Zod schema above, for the Claude tool definition.
 * `$schema` is dropped because the tool `input_schema` does not use it.
 */
const jsonSchema = z.toJSONSchema(extractedFieldsSchema);
delete jsonSchema.$schema;

export const extractedFieldsJsonSchema = jsonSchema;
