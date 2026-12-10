import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import tokenRouter from "../extensions/token-router.ts";
import { knownFallbackConflicts } from "../src/compatibility.ts";

function harness() {
  const handlers = new Map<string, Function>(); const commands = new Map<string, any>();
  const entries: any[] = []; const notices: string[] = []; const switches: string[] = [];
  let current = { provider: "github-copilot", id: "claude-sonnet-5" };
  let settings: any = {};
  let contextUsage: any = undefined;
  const compactCalls: any[] = [];
  const ctx: any = {
    cwd: process.cwd(), get model() { return current; }, scopedModels: [],
    sessionManager: { getBranch: () => entries }, abort: () => { throw Error("unexpected abort"); },
    ui: { setStatus: () => {}, notify: (s: string) => notices.push(s) },
    modelRegistry: { find: (provider: string, id: string) => ({ provider, id }) },
    getContextUsage: () => contextUsage,
    compact: (options?: any) => { compactCalls.push(options); },
  };
  const api: any = {
    on: (name: string, fn: Function) => handlers.set(name, fn),
    registerCommand: (name: string, options: any) => commands.set(name, options),
    appendEntry: (customType: string, data: unknown) => entries.push({ type: "custom", customType, data: structuredClone(data) }),
    getCommands: () => [], getSettings: () => settings,
    setModel: async (m: typeof current) => {
      const previousModel = current; current = m; switches.push(m.id);
      await handlers.get("model_select")!({ model: m, previousModel, source: "set" }, ctx); return true;
    },
  };
  tokenRouter(api);
  return { entries, switches, notices, ctx, compactCalls,
    settings: (value: any) => { settings = value; },
    contextUsage: (value: any) => { contextUsage = value; },
    emit: async (name: string, event: any = {}) => handlers.get(name)!(event, ctx),
    command: (args: string) => commands.get("pto").handler(args, ctx),
    state: () => entries.filter(e => e.customType === "pto:state").at(-1)?.data,
  };
}
test("Pi event adapter: observe, auto, protected followup, restore, manual lock", async () => {
  const h = harness(); await h.emit("session_start");
  await h.emit("before_agent_start", { messageType: "user", prompt: "生成摘要" }); assert.equal(h.switches.length, 0);
  await h.command("auto");
  // If a known global fallback is present, exclude that exact path for this harness only.
  if (h.state()?.mode !== "auto") {
    h.settings({ extensions: knownFallbackConflicts(process.cwd()).map(p => `-${p}`) }); await h.command("auto");
  }
  await h.emit("before_agent_start", { messageType: "user", prompt: "生成摘要" }); assert.equal(h.switches.at(-1), "gemini-3.8-flash");
  assert.equal(h.state().mode, "auto");
  await h.emit("before_agent_start", { messageType: "user", prompt: "修复 SSH 配置" }); assert.equal(h.switches.at(-1), "claude-sonnet-5.5");
  const count = h.switches.length;
  await h.emit("before_agent_start", { messageType: "user", prompt: "生成摘要" }); assert.equal(h.switches.length, count);
  await h.emit("session_start"); assert.ok(h.state().protectedSession);
  await h.emit("model_select", { source: "set" }); assert.equal(h.state().mode, "locked");
  await h.command("off"); await h.command("on"); assert.equal(h.state().mode, "locked");
});
test("safety refusal pauses without continuations or switches; new branch starts observe", async () => {
  const h = harness();
  h.entries.push({ type: "message", message: { role: "assistant", stopReason: "error", errorMessage: "This request triggered cyber-related safeguards" } });
  await h.emit("agent_before_settle"); assert.ok(h.state().safetyPaused); assert.equal(h.switches.length, 0);
  h.entries.length = 0; await h.emit("session_tree");
  await h.command("status"); assert.match(h.notices.at(-1)!, /PTO observe; protected=false; safetyPaused=false/);
});
test("known fallback detection and exact opt-out", async () => {
  const root = mkdtempSync(join(tmpdir(), "pto-conflict-"));
  try {
    const dir = join(root, ".pi/extensions"); mkdirSync(dir, { recursive: true });
    const path = join(dir, "copilot-fallback.ts"); writeFileSync(path, "// legacy router");
    assert.ok(knownFallbackConflicts(root).includes(path));
    assert.ok(!knownFallbackConflicts(root, { extensions: [`-${path}`] }).includes(path));
    const h = harness(); h.ctx.cwd = root; await h.command("auto");
    assert.equal(h.state(), undefined); assert.match(h.notices.at(-1)!, /auto blocked/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test("scoped model restrictions and custom turns do not switch", async () => {
  const h = harness(); h.settings({ extensions: knownFallbackConflicts(process.cwd()).map(p => `-${p}`) });
  await h.command("auto");
  h.ctx.scopedModels = [{ model: { provider: "github-copilot", id: "claude-sonnet-5" } }];
  await h.emit("before_agent_start", { messageType: "user", prompt: "生成摘要" });
  await h.emit("before_agent_start", { messageType: "custom", message: {} }); assert.equal(h.switches.length, 0);
});
test("/pto context reports a read-only snapshot and never calls compact", async () => {
  const h = harness();
  h.settings({ compaction: { enabled: true, reserveTokens: 4000 } });
  h.contextUsage({ tokens: 90000, contextWindow: 100000, percent: 90 });
  await h.command("context");
  assert.match(h.notices.at(-1)!, /90% of 100000 tokens/);
  assert.match(h.notices.at(-1)!, /autoCompaction=enabled, reserveTokens=4000/);
  assert.equal(h.compactCalls.length, 0);
});
test("/pto compact forwards to Pi's native compact() with optional instructions, PTO does not reshape it", async () => {
  const h = harness();
  await h.command("compact");
  assert.deepEqual(h.compactCalls.at(-1), undefined);
  await h.command("compact keep the auth refactor notes");
  assert.deepEqual(h.compactCalls.at(-1), { customInstructions: "keep the auth refactor notes" });
});
test("compaction outcomes are observed only, persisted, and restored across sessions", async () => {
  const h = harness();
  await h.emit("session_compact", { reason: "threshold" });
  assert.deepEqual(h.state().lastCompaction, { reason: "threshold", outcome: "ok" });
  await h.emit("session_compact_failed", { reason: "manual", errorMessage: "boom", aborted: false });
  assert.deepEqual(h.state().lastCompaction, { reason: "manual", outcome: "failed" });
  assert.match(h.notices.at(-1)!, /PTO observed a compaction failure/);
  h.entries.push({ type: "custom", customType: "pto:state", data: h.state() });
  const h2 = harness(); h2.entries.push(...h.entries);
  await h2.emit("session_start");
  assert.deepEqual(h2.state().lastCompaction, { reason: "manual", outcome: "failed" });
});
test("status badge reflects context usage without changing routing decisions", async () => {
  const h = harness();
  h.contextUsage({ tokens: 95000, contextWindow: 100000, percent: 95 });
  await h.emit("agent_before_settle");
  let badge: string | undefined;
  h.ctx.ui.setStatus = (_key: string, text: string | undefined) => { badge = text; };
  await h.emit("agent_before_settle");
  assert.match(badge!, /ctx:95% critical/);
});
