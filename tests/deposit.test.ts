import assert from "node:assert/strict";
import test from "node:test";
import { resolveDeposit } from "../lib/payments/deposit.ts";

test("full payment keeps the entire total online", () => {
  assert.deepEqual(resolveDeposit({ totalCents: 360_000, type: "full" }), { type: "full", onlineCents: 360_000, remainingCents: 0, percent: null });
});

test("amount deposit leaves the remainder for arrival", () => {
  assert.deepEqual(resolveDeposit({ totalCents: 360_000, type: "amount", value: "1200" }), { type: "amount", onlineCents: 120_000, remainingCents: 240_000, percent: null });
});

test("percent deposit rounds to whole złoty", () => {
  const result = resolveDeposit({ totalCents: 299_000, type: "percent", value: "30" });
  assert.equal(result.onlineCents, 89_700);
  assert.equal(result.remainingCents, 209_300);
  assert.equal(result.percent, 30);
  assert.equal(resolveDeposit({ totalCents: 100_050, type: "percent", value: "33,3" }).onlineCents % 100, 0);
});

test("rejects deposits outside the stay value", () => {
  assert.throws(() => resolveDeposit({ totalCents: 100_000, type: "amount", value: "1001" }));
  assert.throws(() => resolveDeposit({ totalCents: 100_000, type: "percent", value: "120" }));
  assert.throws(() => resolveDeposit({ totalCents: 100_000, type: "amount", value: "0" }));
  assert.throws(() => resolveDeposit({ totalCents: 0, type: "full" }));
});
