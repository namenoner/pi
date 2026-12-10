import type { Decision, ModelConfig, ModelRef, RouterState } from "./rules.ts";

export function selectModel(
  decision: Decision, state: RouterState, current: ModelRef | undefined, config: ModelConfig,
): ModelRef | undefined {
  if (state.mode !== "auto" || state.safetyPaused || !current || current.provider !== config.provider) return;
  if (decision.kind === "unknown") return;
  if (state.protectedSession || decision.kind === "protected") {
    // Only upgrade known lightweight models. An unknown model may be stronger.
    if (![config.models.simple, config.models.standard].includes(current.id)) return;
    return { provider: config.provider, id: config.models.complex };
  }
  const id = config.models[decision.kind as "complex" | "standard" | "simple"];
  return id ? { provider: config.provider, id } : undefined;
}
