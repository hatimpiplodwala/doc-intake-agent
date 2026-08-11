import Anthropic from "@anthropic-ai/sdk";
import {
  extractedFieldsJsonSchema,
  extractedFieldsSchema,
  type ExtractedFields,
} from "./schema";

const MODEL = "claude-sonnet-4-6";
const TOOL_NAME = "record_extraction";

/** File types Claude can read directly. PDFs go in a document block, the rest in an image block. */
export const SUPPORTED_MEDIA_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export type SupportedMediaType = (typeof SUPPORTED_MEDIA_TYPES)[number];

export function isSupportedMediaType(value: string): value is SupportedMediaType {
  return (SUPPORTED_MEDIA_TYPES as readonly string[]).includes(value);
}

const SYSTEM_PROMPT = `You read scanned waste transfer notes and weighbridge tickets and record the fields printed on them.

Record only what the document actually shows. If a field is absent, obscured, or you cannot read it with confidence, record null for that field. Never infer, calculate, or guess a value from context, from the other fields, or from what a typical document of this kind would contain — a null is always better than a plausible invention.

Call the ${TOOL_NAME} tool exactly once with all fields.`;

/**
 * Sends a document to Claude and returns the extracted fields.
 *
 * The tool's input schema is derived from the Zod schema, and Claude's response
 * is parsed back through that same Zod schema, so the contract is enforced on
 * the way out and on the way back in.
 */
export async function extractFields(
  file: Buffer,
  mediaType: SupportedMediaType,
): Promise<ExtractedFields> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY is not set. Add it to .env.local.");
  }

  const client = new Anthropic({ apiKey });
  const data = file.toString("base64");

  // A PDF is a document block; every other supported type is an image block.
  const documentBlock: Anthropic.ContentBlockParam =
    mediaType === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: mediaType, data } }
      : { type: "image", source: { type: "base64", media_type: mediaType, data } };

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 2048,
    system: SYSTEM_PROMPT,
    tools: [
      {
        name: TOOL_NAME,
        description:
          "Record the fields read from the document. Every field must be supplied; use null for anything the document does not show.",
        input_schema: extractedFieldsJsonSchema as Anthropic.Tool.InputSchema,
      },
    ],
    // Forcing the tool means the reply is always structured data, never prose to parse.
    tool_choice: { type: "tool", name: TOOL_NAME },
    messages: [
      {
        role: "user",
        content: [
          documentBlock,
          { type: "text", text: "Read this document and record its fields." },
        ],
      },
    ],
  });

  const toolUse = response.content.find(
    (block) => block.type === "tool_use" && block.name === TOOL_NAME,
  );

  if (toolUse?.type !== "tool_use") {
    throw new Error(
      `Claude returned no ${TOOL_NAME} tool call (stop_reason: ${response.stop_reason}).`,
    );
  }

  // Claude filled the schema, but nothing guarantees it obeyed it — check before trusting it.
  return extractedFieldsSchema.parse(toolUse.input);
}
