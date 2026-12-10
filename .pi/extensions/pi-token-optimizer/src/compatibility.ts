import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { ModelConfig } from "./router/rules.ts";

export function readConfig(root: string): ModelConfig {
  const config = JSON.parse(readFileSync(join(root, "config/models.json"), "utf8"));
  if (typeof config.provider !== "string" || !config.provider
    || !["complex", "standard", "simple"].every(k => typeof config.models?.[k] === "string" && config.models[k])) {
    throw new Error("Invalid config/models.json");
  }
  if (new Set(Object.values(config.models)).size !== 3) throw new Error("Routing models must be distinct");
  return config;
}

export function knownFallbackConflicts(cwd: string, settings: { extensions?: string[] } = {}): string[] {
  const agentDir = process.env.PI_CODING_AGENT_DIR || join(homedir(), ".pi/agent");
  const paths = [join(agentDir, "extensions/copilot-fallback.ts"), join(cwd, ".pi/extensions/copilot-fallback.ts")];
  for (const item of settings.extensions || []) {
    if (!/^[!+-]/.test(item) && /copilot-fallback/.test(item)) {
      paths.push(item.startsWith("~/") ? join(homedir(), item.slice(2)) : resolve(agentDir, item));
    }
  }
  // Exact exclusions are the supported, reviewable way to disable the old router.
  const disabled = new Set((settings.extensions || []).filter(x => x.startsWith("-")).map(x => {
    const p = x.slice(1);
    return resolve(p.startsWith("~/") ? join(homedir(), p.slice(2)) : resolve(agentDir, p));
  }));
  return [...new Set(paths.map(p => resolve(p)))].filter(p => existsSync(p) && !disabled.has(p));
}
