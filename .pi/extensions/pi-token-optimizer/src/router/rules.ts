export type TaskKind = "protected" | "complex" | "standard" | "simple" | "unknown";
export type Mode = "observe" | "auto" | "off" | "locked";
export interface Decision { kind: TaskKind; reason: string }
export interface ModelRef { provider: string; id: string }
export interface ModelConfig {
  provider: string;
  models: { complex: string; standard: string; simple: string };
}
export interface RouterState {
  mode: Mode;
  previousMode: Exclude<Mode, "off">;
  protectedSession: boolean;
  safetyPaused: boolean;
  /** Observational only: set from session_compact / session_compact_failed events. PTO never
   *  triggers, retries, or alters compaction itself based on this field. */
  lastCompaction?: { reason: "manual" | "threshold" | "overflow"; outcome: "ok" | "failed" | "aborted" };
}
export const initialState = (): RouterState => ({
  mode: "observe", previousMode: "observe", protectedSession: false, safetyPaused: false,
});
export function validState(value: unknown): value is RouterState {
  const s = value as RouterState;
  if (!s || !["observe", "auto", "off", "locked"].includes(s.mode)
    || !["observe", "auto", "locked"].includes(s.previousMode)
    || typeof s.protectedSession !== "boolean" || typeof s.safetyPaused !== "boolean") return false;
  if (s.lastCompaction !== undefined) {
    const lc = s.lastCompaction;
    if (!lc || !["manual", "threshold", "overflow"].includes(lc.reason) || !["ok", "failed", "aborted"].includes(lc.outcome)) return false;
  }
  return true;
}
export const sameModel = (a: ModelRef | undefined, b: ModelRef | undefined) =>
  !!a && !!b && a.provider === b.provider && a.id === b.id;
export const isSafetyError = (text: string) =>
  /cyber.{0,40}safeguard|safeguard|content[_ -]?filter|\brefus(?:al|ed|e|ing)\b|\bsensitive\b|responsible ai|content management policy|safety system|moderation flagged|安全.{0,8}(拒绝|拦截)/i.test(text);
