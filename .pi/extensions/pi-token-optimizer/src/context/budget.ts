// Pure, offline helpers for Sprint 2 context budgeting. No network calls, no file I/O,
// no mutation of Pi's own compaction behaviour: this module only reads and reports.
export interface BudgetThresholds { warnPercent: number; criticalPercent: number }
export const DEFAULT_THRESHOLDS: BudgetThresholds = { warnPercent: 70, criticalPercent: 90 };
export type BudgetLevel = "unknown" | "ok" | "warn" | "critical";

/** Shape-compatible subset of Pi's ExtensionContext ContextUsage. */
export interface ContextUsageLike { tokens: number | null; contextWindow: number; percent: number | null }

/** Shape-compatible subset of Pi's Settings["compaction"]. Read-only; never written back. */
export interface CompactionSettingsLike { enabled?: boolean; reserveTokens?: number; keepRecentTokens?: number }

export function evaluateBudget(
  usage: ContextUsageLike | undefined, thresholds: BudgetThresholds = DEFAULT_THRESHOLDS,
): BudgetLevel {
  if (!usage || usage.percent === null) return "unknown";
  if (usage.percent >= thresholds.criticalPercent) return "critical";
  if (usage.percent >= thresholds.warnPercent) return "warn";
  return "ok";
}

/** Short status-bar badge. Undefined when there is nothing worth showing yet. */
export function formatBudgetBadge(usage: ContextUsageLike | undefined, level: BudgetLevel): string | undefined {
  if (!usage || usage.percent === null) return undefined;
  const pct = Math.round(usage.percent);
  if (level === "critical") return `${pct}% critical`;
  if (level === "warn") return `${pct}% warn`;
  return `${pct}%`;
}

export function describeCompactionSettings(settings?: CompactionSettingsLike): string {
  if (!settings) return "not read (Pi defaults apply; PTO does not assume or change them)";
  const enabled = settings.enabled !== false;
  const parts = [`autoCompaction=${enabled ? "enabled" : "disabled"}`];
  if (typeof settings.reserveTokens === "number") parts.push(`reserveTokens=${settings.reserveTokens}`);
  if (typeof settings.keepRecentTokens === "number") parts.push(`keepRecentTokens=${settings.keepRecentTokens}`);
  return parts.join(", ");
}

/** Text for `/pto context`. Read-only snapshot; never triggers compaction itself. */
export function contextReport(
  usage: ContextUsageLike | undefined, thresholds: BudgetThresholds, compactionSettings?: CompactionSettingsLike,
): string {
  const level = evaluateBudget(usage, thresholds);
  const usageText = !usage ? "unavailable"
    : usage.percent !== null ? `${Math.round(usage.percent)}% of ${usage.contextWindow} tokens (${usage.tokens} estimated)`
    : `unknown this turn (contextWindow=${usage.contextWindow})`;
  const hint = level === "critical" ? "At or above the critical threshold; /pto compact is available if you want it now."
    : level === "warn" ? "Approaching the warn threshold; no action required, Pi's own auto-compaction still applies."
    : level === "ok" ? "Within budget; no action needed."
    : "No usage estimate yet this turn.";
  return `Context usage: ${usageText}\nCompaction settings (read-only): ${describeCompactionSettings(compactionSettings)}\n${hint}`;
}
