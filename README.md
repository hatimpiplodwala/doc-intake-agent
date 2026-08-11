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
| Store the result | [`lib/db.ts`](lib/db.ts) |
| Table definition | [`db/schema.sql`](db/schema.sql) |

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

## Storage

Every result is written to Postgres (Neon), exceptions included — a record that
failed the intake rules is precisely the one somebody has to review, so the
table is the exception queue as much as it is the archive.

The eight fields are real columns rather than a JSON blob, so the questions this
data exists to answer are plain SQL: every exception this week, every load for a
given vehicle, total tonnage by site.

Two details in [`db/schema.sql`](db/schema.sql) that look wrong until you know why:

- `document_date` is `text`, not `date`. An unreadable or impossible date is an
  exception we still need on record; a `date` column would reject the insert and
  lose the row we most wanted to keep.
- There are no `check` constraints on the weights. Validation already decides
  what is acceptable and records *why*; a constraint would turn a flagged
  exception into a failed insert with no explanation.

## Running it

```bash
npm install
cp .env.example .env.local   # then add your ANTHROPIC_API_KEY
npm run dev
```

For persistence, create a free database at [neon.tech](https://neon.tech), run
[`db/schema.sql`](db/schema.sql) in its SQL Editor, and put the connection
string in `DATABASE_URL`. Without it the app still extracts and validates; it
just reports that the result was not stored.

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

## Deploying

The app is a standard Node server with two secrets, `ANTHROPIC_API_KEY` and
`DATABASE_URL`, and it runs anywhere that can provide them.

**Docker.** [`next.config.ts`](next.config.ts) sets `output: "standalone"`, so
the build emits a self-contained server and the final image carries only that —
no source, no build tooling, no dev dependencies — running as an unprivileged
user.

```bash
docker build -t doc-intake-agent .
docker run -p 3000:3000 --env-file .env.local doc-intake-agent
```

Secrets are passed in at run time and never baked into the image; `.env*` is in
[`.dockerignore`](.dockerignore).

**Render** reads [`render.yaml`](render.yaml) and configures the Docker service
itself. Both secrets are declared `sync: false`, meaning Render asks for the
values and stores them — the blueprint describes the service without containing
anything private.

**Vercel** builds from the repository directly, and [`vercel.json`](vercel.json)
declares the app as its one web service. Note the condition on `output` in
[`next.config.ts`](next.config.ts): Vercel runs its own file tracing, and the
standalone output replaces the trace manifest its build step looks for, so
standalone is enabled everywhere *except* there.

## Stack

Next.js (App Router) · TypeScript · Anthropic TypeScript SDK
(`claude-sonnet-4-6`) · Zod · Tailwind CSS
