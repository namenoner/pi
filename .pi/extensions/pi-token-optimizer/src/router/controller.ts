import type { ModelRef } from "./rules.ts";
import { sameModel } from "./rules.ts";

export interface SwitchPort {
  current(): ModelRef | undefined;
  find(provider: string, id: string): ModelRef | undefined;
  set(model: ModelRef): Promise<boolean>;
}
export type SwitchResult = { status: "kept" | "switched" | "unavailable" | "failed" | "rollback-failed" };

export async function switchSafely(target: ModelRef | undefined, port: SwitchPort): Promise<SwitchResult> {
  const original = port.current();
  if (!target || sameModel(original, target)) return { status: "kept" };
  const model = port.find(target.provider, target.id);
  if (!model) return { status: "unavailable" };
  try {
    if (await port.set(model)) return { status: "switched" };
  } catch { /* Do not expose provider errors, which may contain credentials. */ }
  // Pi checks auth before changing state. This also covers another hook throwing
  // after a successful change, where a best-effort rollback is necessary.
  if (original && !sameModel(port.current(), original)) {
    try {
      if (!(await port.set(original)) || !sameModel(port.current(), original)) return { status: "rollback-failed" };
    } catch { return { status: "rollback-failed" }; }
  }
  return { status: "failed" };
}
