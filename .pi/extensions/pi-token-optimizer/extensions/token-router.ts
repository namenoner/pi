import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { classify } from "../src/router/classifier.ts";
import { selectModel } from "../src/router/model-selector.ts";
import { switchSafely } from "../src/router/controller.ts";
import { initialState, isSafetyError, validState } from "../src/router/rules.ts";
import type { RouterState } from "../src/router/rules.ts";
import { changeMode } from "../src/commands/index.ts";
import { knownFallbackConflicts, readConfig } from "../src/compatibility.ts";
import { DEFAULT_THRESHOLDS, contextReport, evaluateBudget, formatBudgetBadge } from "../src/context/budget.ts";

export default function tokenRouter(pi: ExtensionAPI) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  let config: ReturnType<typeof readConfig> | undefined;
  try { config = readConfig(root); } catch { /* Bad config leaves Pi operational. */ }
  let state: RouterState = initialState();
  let ownSwitch = false;
  let lastTask = "unknown";
  const save = () => pi.appendEntry("pto:state", { ...state });
  const status = (ctx: ExtensionContext) => {
    const usage = ctx.getContextUsage();
    const badge = formatBudgetBadge(usage, evaluateBudget(usage, DEFAULT_THRESHOLDS));
    ctx.ui.setStatus("pto", state.mode === "off" ? undefined
      : `PTO ${state.mode}${state.protectedSession ? " protected" : ""}${state.safetyPaused ? " paused" : ""}${badge ? ` ctx:${badge}` : ""}`);
  };
  const conflicts = (ctx: ExtensionContext) => knownFallbackConflicts(ctx.cwd, pi.getSettings());
  const restore = (ctx: ExtensionContext) => {
    state = initialState();
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type === "custom" && entry.customType === "pto:state" && validState(entry.data)) state = { ...entry.data };
    }
    status(ctx);
  };
  pi.on("session_start", (_event, ctx) => restore(ctx));
  pi.on("session_tree", (_event, ctx) => restore(ctx));

  pi.registerCommand("pto", {
    description: "PTO: status | doctor | context | compact [instructions] | observe | auto | lock | off | on",
    handler: async (args, ctx) => {
      const trimmed = args.trim();
      const [verb, ...restParts] = trimmed ? trimmed.split(/\s+/) : ["status"];
      const rest = restParts.join(" ");
      const command = verb;
      if (command === "doctor") {
        const models = config ? Object.entries(config.models).map(([role, id]) => {
          const model = ctx.modelRegistry.find(config!.provider, id);
          const scoped = !ctx.scopedModels.length || ctx.scopedModels.some(s => s.model.provider === config!.provider && s.model.id === id);
          return `${role}: ${id} catalogue=${!!model} scoped=${scoped}`;
        }).join("\n") : "Invalid model configuration";
        const quotaCommands = pi.getCommands().filter(c => /quota/i.test(c.name)).map(c => c.name);
        ctx.ui.notify(`${models}\nConflicting router: ${conflicts(ctx).join(", ") || "none detected"}\nQuota commands: ${quotaCommands.join(", ") || "not detected"}\nCatalogue presence does not verify subscription access.`, "info");
        return;
      }
      if (command === "context") {
        const usage = ctx.getContextUsage();
        ctx.ui.notify(contextReport(usage, DEFAULT_THRESHOLDS, pi.getSettings().compaction), "info");
        return;
      }
      if (command === "compact") {
        // PTO forwards to Pi's own compact(); it never writes compaction content or thresholds itself.
        ctx.compact(rest ? { customInstructions: rest } : undefined);
        ctx.ui.notify("Compaction requested via Pi's native compact(). PTO only observes the result; see /pto status for the outcome once settled.", "info");
        return;
      }
      if (command === "auto" && (!config || conflicts(ctx).length)) {
        ctx.ui.notify("PTO auto blocked: check model config and disable the conflicting copilot-fallback extension first. See docs/configuration.md.", "warning");
        return;
      }
      if (changeMode(state, command)) { save(); status(ctx); }
      else if (command !== "status") {
        ctx.ui.notify("Usage: /pto status|doctor|context|compact [instructions]|observe|auto|lock|off|on", "info"); return;
      }
      ctx.ui.notify(`PTO ${state.mode}; protected=${state.protectedSession}; safetyPaused=${state.safetyPaused}; task=${lastTask}${state.lastCompaction ? `; lastCompaction=${state.lastCompaction.reason}/${state.lastCompaction.outcome}` : ""}. Protected/safety state clears only in a new session.`, "info");
    },
  });

  pi.on("before_agent_start", async (event, ctx) => {
    if (state.mode === "off" || !config || event.messageType !== "user") return;
    const decision = classify(event.prompt, !!event.images?.length);
    lastTask = decision.kind;
    if (decision.kind === "protected" && !state.protectedSession) {
      state.protectedSession = true; save(); status(ctx);
    }
    const target = selectModel(decision, state, ctx.model, config);
    if (!target || conflicts(ctx).length) return;
    if (ctx.scopedModels.length && !ctx.scopedModels.some(s => s.model.provider === target.provider && s.model.id === target.id)) return;
    ownSwitch = true;
    try {
      const result = await switchSafely(target, {
        current: () => ctx.model,
        find: (provider, id) => ctx.modelRegistry.find(provider, id),
        set: model => {
          const actual = ctx.modelRegistry.find(model.provider, model.id);
          return actual ? pi.setModel(actual) : Promise.resolve(false);
        },
      });
      if (result.status === "rollback-failed") {
        state.mode = "locked"; save(); ctx.abort();
        ctx.ui.notify("PTO rollback failed; request aborted. Check /model before continuing.", "error");
      } else if (["failed", "unavailable"].includes(result.status)) {
        ctx.ui.notify(`PTO ${result.status}: kept original model.`, "warning");
      }
    } finally { ownSwitch = false; status(ctx); }
  });

  pi.on("model_select", (event, ctx) => {
    // Pi labels both /model and extension switches 'set'. Lock conservatively.
    if (!ownSwitch && event.source !== "restore" && state.mode !== "off") {
      state.mode = "locked"; state.previousMode = "locked"; save(); status(ctx);
    }
  });

  pi.on("agent_before_settle", (_event, ctx) => {
    if (state.mode === "off") return;
    status(ctx); // Refresh the context-budget badge now that this turn's usage is known.
    const last = [...ctx.sessionManager.getBranch()].reverse().find(e => e.type === "message" && e.message.role === "assistant");
    if (!last || last.type !== "message" || last.message.role !== "assistant") return;
    const message = last.message;
    if (isSafetyError(`${message.stopReason} ${message.errorMessage || ""}`)) {
      state.safetyPaused = true; save(); status(ctx);
      ctx.ui.notify("PTO paused after a safety refusal. No PTO retry or model switch. Start a new session for a new task.", "warning");
    }
    // PTO never queues continuations or replays tools. Pi owns service retries.
  });

  // Compaction is always Pi's own decision and action (manual /compact, threshold, or overflow
  // recovery, including PTO's own /pto compact above). PTO only records the outcome for
  // `/pto status` and cross-session restore; it never retries or reshapes compaction content.
  pi.on("session_compact", (event, ctx) => {
    if (state.mode === "off") return;
    state.lastCompaction = { reason: event.reason, outcome: "ok" }; save(); status(ctx);
  });
  pi.on("session_compact_failed", (event, ctx) => {
    if (state.mode === "off") return;
    state.lastCompaction = { reason: event.reason, outcome: event.aborted ? "aborted" : "failed" }; save(); status(ctx);
    if (!event.aborted) {
      ctx.ui.notify(`PTO observed a compaction failure (${event.reason}): ${event.errorMessage || "no detail"}. PTO does not retry or modify compaction.`, "warning");
    }
  });
}
