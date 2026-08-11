import { NextResponse } from "next/server";
import { saveResult } from "@/lib/db";
import { SUPPORTED_MEDIA_TYPES, extractFields, isSupportedMediaType } from "@/lib/extract";
import { validateRecord } from "@/lib/validate";

/** Base64 inflates the payload by about a third, and Claude caps a request at 32 MB. */
const MAX_FILE_BYTES = 20 * 1024 * 1024;

export async function POST(request: Request) {
  let file: File | null = null;

  try {
    const value = (await request.formData()).get("file");
    if (value instanceof File) file = value;
  } catch {
    return NextResponse.json(
      { error: "Expected a multipart/form-data request." },
      { status: 400 },
    );
  }

  if (!file) {
    return NextResponse.json(
      { error: "No file uploaded. Send it as the 'file' field." },
      { status: 400 },
    );
  }

  if (!isSupportedMediaType(file.type)) {
    return NextResponse.json(
      {
        error: `Unsupported file type '${file.type || "unknown"}'.`,
        supported: SUPPORTED_MEDIA_TYPES,
      },
      { status: 400 },
    );
  }

  if (file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: `File is ${file.size} bytes; the limit is ${MAX_FILE_BYTES}.` },
      { status: 400 },
    );
  }

  try {
    const fields = await extractFields(Buffer.from(await file.arrayBuffer()), file.type);
    const result = validateRecord(fields);
    // Deliberately not caught separately: a result that could not be stored has
    // not been taken in, and the caller should hear about it rather than be
    // shown a record that only exists on their screen.
    const id = await saveResult(result, file.name);
    return NextResponse.json({ id, ...result });
  } catch (error) {
    console.error("Extraction failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Extraction failed." },
      { status: 500 },
    );
  }
}
