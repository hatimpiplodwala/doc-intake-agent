import assert from "node:assert/strict";
import { test } from "node:test";
import type { ExtractedFields } from "./schema.ts";
import { validateRecord } from "./validate.ts";

/** A ticket with nothing wrong with it. Each test bends one thing out of shape. */
const validTicket: ExtractedFields = {
  carrier_name: "Acme Haulage Ltd",
  vehicle_plate: "AB12 CDE",
  waste_stream_code: "17 01 01",
  gross_weight_kg: 12340,
  tare_weight_kg: 4120,
  net_weight_kg: 8220,
  document_date: "2026-08-01",
  site_name: "Northgate Transfer Station",
};

const NOW = new Date("2026-08-11T12:00:00Z");

const check = (overrides: Partial<ExtractedFields>) =>
  validateRecord({ ...validTicket, ...overrides }, NOW);

const codes = (result: ReturnType<typeof validateRecord>) =>
  result.issues.map((issue) => issue.code);

test("a complete, consistent ticket is clean", () => {
  const result = check({});
  assert.equal(result.status, "clean");
  assert.deepEqual(result.issues, []);
});

test("every issue carries a message", () => {
  const result = check({ carrier_name: null, net_weight_kg: 9999 });
  assert.ok(result.issues.length > 0);
  for (const issue of result.issues) {
    assert.ok(issue.message.length > 0, `${issue.code} has no message`);
  }
});

test("the record is returned even when it is an exception", () => {
  const result = check({ carrier_name: null });
  assert.equal(result.status, "exception");
  assert.equal(result.record.vehicle_plate, "AB12 CDE");
});

test("each missing required field is flagged", () => {
  for (const field of [
    "carrier_name",
    "vehicle_plate",
    "waste_stream_code",
    "document_date",
    "site_name",
  ] as const) {
    const result = check({ [field]: null });
    assert.equal(result.status, "exception", `${field} was not flagged`);
    assert.deepEqual(codes(result), ["missing_field"]);
    assert.equal(result.issues[0].field, field);
  }
});

test("a net weight alone is enough", () => {
  const result = check({ gross_weight_kg: null, tare_weight_kg: null });
  assert.equal(result.status, "clean");
});

test("gross and tare alone are enough", () => {
  const result = check({ net_weight_kg: null });
  assert.equal(result.status, "clean");
});

test("no usable weight is flagged", () => {
  const result = check({ net_weight_kg: null, tare_weight_kg: null });
  assert.deepEqual(codes(result), ["missing_weight"]);
});

test("rounding within tolerance passes", () => {
  // Gross - tare is 8220; a ticket printing 8200 has rounded, not erred.
  assert.equal(check({ net_weight_kg: 8200 }).status, "clean");
});

test("a difference beyond tolerance is flagged", () => {
  const result = check({ net_weight_kg: 8190 });
  assert.deepEqual(codes(result), ["weight_mismatch"]);
  assert.match(result.issues[0].message, /8220 kg but net weight reads 8190 kg/);
});

test("tare at or above gross is flagged", () => {
  assert.deepEqual(codes(check({ tare_weight_kg: 12340, net_weight_kg: null })), [
    "tare_exceeds_gross",
  ]);
});

test("a zero or negative weight is flagged", () => {
  assert.ok(codes(check({ net_weight_kg: 0 })).includes("non_positive_weight"));
  assert.ok(codes(check({ tare_weight_kg: -5 })).includes("non_positive_weight"));
});

test("a malformed date is flagged", () => {
  for (const date of ["01/08/2026", "2026-8-1", "not a date"]) {
    assert.deepEqual(codes(check({ document_date: date })), ["malformed_date"], date);
  }
});

test("a date that does not exist is flagged", () => {
  assert.deepEqual(codes(check({ document_date: "2026-02-31" })), ["malformed_date"]);
});

test("a future date is flagged but today is not", () => {
  assert.deepEqual(codes(check({ document_date: "2026-08-12" })), ["future_date"]);
  assert.equal(check({ document_date: "2026-08-11" }).status, "clean");
});

test("an empty record reports every problem at once", () => {
  const empty: ExtractedFields = {
    carrier_name: null,
    vehicle_plate: null,
    waste_stream_code: null,
    gross_weight_kg: null,
    tare_weight_kg: null,
    net_weight_kg: null,
    document_date: null,
    site_name: null,
  };
  const result = validateRecord(empty, NOW);
  assert.equal(result.status, "exception");
  assert.equal(result.issues.filter((i) => i.code === "missing_field").length, 5);
  assert.ok(codes(result).includes("missing_weight"));
});
