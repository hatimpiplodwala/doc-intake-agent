# Waste document intake

Upload a scanned waste transfer note or weighbridge ticket. Claude reads the
eight fields printed on it, and a separate validation layer decides whether the
result is a clean record or an exception — with a stated reason for every
exception.

There is no OCR library. Claude reads the image or PDF directly.

## The pipeline

```text
upload → extract (Claude) → validate (rules) → clean record | flagged exception
```

The two halves are deliberately separate. **Extraction** decides what the
document says; **validation** decides whether that is usable. Keeping them apart
is what makes a bad document a reportable exception instead of a silent bad row.

| Step | File |
| --- | --- |
| The eight fields, defined once | [`lib/schema.ts`](lib/schema.ts) |
| Send the document to Claude | [`lib/extract.ts`](lib/extract.ts) |
| Intake rules | [`lib/validate.ts`](lib/validate.ts) |
| Upload endpoint | [`app/api/extract/route.ts`](app/api/extract/route.ts) |
| Upload page | [`app/page.tsx`](app/page.tsx) |

### Extracted fields

Carrier name, vehicle plate, waste stream code, gross weight, tare weight, net
weight, document date, site name.

Every field is **nullable but required**: Claude must return a key for all eight,
and `null` is the correct answer when a value is absent or illegible. A missing
field has to look missing — that distinction is what stops one from being
quietly invented.

The schema is written once in Zod, converted to JSON Schema for the Claude tool
definition, and used again to re-parse Claude's reply. Tool use is forced, so the
response is always structured data rather than prose to be scraped.

### Validation rules

- The carrier, plate, waste code, date and site must all be present.
- There must be a usable weight: a net weight, or both a gross and a tare.
- No weight may be zero or negative, and tare must be less than gross.
- Where all three weights are printed, gross − tare must match the printed net
  within 20 kg — weighbridge tickets round, but a transcription error is larger
  than that.
- The date must be a real calendar date, and not in the future.

Claude is told **not** to calculate a missing net weight from gross and tare. If
it did, the weight check would be comparing the model against its own arithmetic
and could never fail.

Deliberately not checked: the format of the waste code or the vehicle plate.
Both are jurisdiction-dependent, and a false exception on a valid document is
worse than no check at all.

## Running it

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev
```

Open <http://localhost:3000> and upload a PDF, PNG, JPEG, WebP or GIF (20 MB max).

The endpoint can also be called directly:

```bash
curl -F file=@ticket.pdf http://localhost:3000/api/extract
```

It returns `{ status, record, issues[] }`, where `status` is `clean` or
`exception` and each issue names the field, a code, and a message.

```bash
npm test   # validation rules, 15 cases, no API key or network needed
```

The validation layer is pure functions over a plain record, so the rules are
tested offline against fixtures — no mocking of Claude, no API spend to run the
suite.

## Stack

Next.js (App Router) · TypeScript · Anthropic TypeScript SDK
(`claude-sonnet-4-6`) · Zod · Tailwind CSS
