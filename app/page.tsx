"use client";

import { useState } from "react";
import type { ExtractedFields } from "@/lib/schema";
import { FIELD_LABELS, type ValidationResult } from "@/lib/validate";

/**
 * A hint for the file picker only — the route re-checks the type on the way in,
 * because a browser will happily send anything the user drags in.
 */
const ACCEPTED_TYPES = "application/pdf,image/png,image/jpeg,image/webp,image/gif";

const FIELD_ORDER = Object.keys(FIELD_LABELS) as (keyof ExtractedFields)[];

/** What the route returns: the validation result, plus the stored row's id. */
type IntakeResponse = ValidationResult & { id: number | null };

function formatValue(field: keyof ExtractedFields, value: string | number | null) {
  if (value === null) return "not on document";
  return field.endsWith("_kg") ? `${value} kg` : String(value);
}

export default function Home() {
  const [result, setResult] = useState<IntakeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        body: new FormData(event.currentTarget),
      });
      const body = await response.json();
      if (response.ok) {
        setResult(body as IntakeResponse);
      } else {
        setError(body.error ?? `Request failed with status ${response.status}.`);
      }
    } catch {
      setError("Could not reach the server.");
    } finally {
      setPending(false);
    }
  }

  // Fields named by an issue get highlighted in the table alongside the issue list.
  const flaggedFields = new Set(result?.issues.map((issue) => issue.field) ?? []);

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Waste document intake</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Upload a waste transfer note or weighbridge ticket. Claude reads the eight
        fields off the document, and the intake rules decide whether the record is
        clean or an exception.
      </p>

      <form onSubmit={handleSubmit} className="mt-8 flex flex-wrap items-center gap-4">
        <input
          type="file"
          name="file"
          accept={ACCEPTED_TYPES}
          required
          className="text-sm file:mr-4 file:rounded-md file:border-0 file:bg-zinc-900 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white dark:file:bg-zinc-100 dark:file:text-zinc-900"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium disabled:opacity-50 dark:border-zinc-700"
        >
          {pending ? "Reading…" : "Extract"}
        </button>
      </form>

      {error && (
        <p className="mt-8 rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      {result && (
        <section className="mt-8">
          <p
            className={`inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
              result.status === "clean"
                ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200"
                : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
            }`}
          >
            {result.status}
          </p>
          <span className="ml-3 text-xs text-zinc-500 dark:text-zinc-400">
            {result.id === null ? "not stored (no database configured)" : `stored as record #${result.id}`}
          </span>

          <dl className="mt-4 divide-y divide-zinc-200 border-y border-zinc-200 text-sm dark:divide-zinc-800 dark:border-zinc-800">
            {FIELD_ORDER.map((field) => (
              <div
                key={field}
                className={`flex justify-between gap-4 px-2 py-2 ${
                  flaggedFields.has(field) ? "bg-amber-50 dark:bg-amber-950/40" : ""
                }`}
              >
                <dt className="text-zinc-600 dark:text-zinc-400">{FIELD_LABELS[field]}</dt>
                <dd
                  className={
                    result.record[field] === null
                      ? "text-zinc-400 italic dark:text-zinc-500"
                      : "font-medium"
                  }
                >
                  {formatValue(field, result.record[field])}
                </dd>
              </div>
            ))}
          </dl>

          {result.issues.length > 0 && (
            <ul className="mt-4 space-y-2">
              {result.issues.map((issue, index) => (
                <li
                  key={index}
                  className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
                >
                  {issue.message}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
