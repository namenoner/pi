import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_THRESHOLDS, contextReport, evaluateBudget, formatBudgetBadge } from "../src/context/budget.ts";

test("evaluateBudget: unknown when usage missing or percent is null, thresholds are inclusive", () => {
  assert.equal(evaluateBudget(undefined), "unknown");
  assert.equal(evaluateBudget({ tokens: null, contextWindow: 100000, percent: null }), "unknown");
  assert.equal(evaluateBudget({ tokens: 1000, contextWindow: 100000, percent: 10 }), "ok");
  assert.equal(evaluateBudget({ tokens: 70000, contextWindow: 100000, percent: 70 }, DEFAULT_THRESHOLDS), "warn");
  assert.equal(evaluateBudget({ tokens: 75000, contextWindow: 100000, percent: 75 }), "warn");
  assert.equal(evaluateBudget({ tokens: 90000, contextWindow: 100000, percent: 90 }, DEFAULT_THRESHOLDS), "critical");
  assert.equal(evaluateBudget({ tokens: 95000, contextWindow: 100000, percent: 95 }), "critical");
});
test("formatBudgetBadge: omits when unknown, flags warn/critical, otherwise bare percent", () => {
  assert.equal(formatBudgetBadge(undefined, "unknown"), undefined);
  assert.equal(formatBudgetBadge({ tokens: null, contextWindow: 100000, percent: null }, "unknown"), undefined);
  assert.equal(formatBudgetBadge({ tokens: 1000, contextWindow: 100000, percent: 1 }, "ok"), "1%");
  assert.equal(formatBudgetBadge({ tokens: 75000, contextWindow: 100000, percent: 75 }, "warn"), "75% warn");
  assert.equal(formatBudgetBadge({ tokens: 90000, contextWindow: 100000, percent: 90 }, "critical"), "90% critical");
});
test("contextReport: read-only snapshot text, never implies an action was taken", () => {
  const ok = contextReport({ tokens: 50000, contextWindow: 100000, percent: 50 }, DEFAULT_THRESHOLDS, { enabled: true, reserveTokens: 4000 });
  assert.match(ok, /50% of 100000 tokens \(50000 estimated\)/);
  assert.match(ok, /autoCompaction=enabled, reserveTokens=4000/);
  assert.match(ok, /Within budget; no action needed\./);
  const critical = contextReport({ tokens: 95000, contextWindow: 100000, percent: 95 }, DEFAULT_THRESHOLDS, { enabled: false });
  assert.match(critical, /autoCompaction=disabled/);
  assert.match(critical, /critical threshold; \/pto compact is available/);
  const unknown = contextReport(undefined, DEFAULT_THRESHOLDS);
  assert.match(unknown, /Context usage: unavailable/);
  assert.match(unknown, /not read \(Pi defaults apply/);
});
