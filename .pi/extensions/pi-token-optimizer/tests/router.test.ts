import test from "node:test";
import assert from "node:assert/strict";
import { classify } from "../src/router/classifier.ts";
import { selectModel } from "../src/router/model-selector.ts";
import { switchSafely } from "../src/router/controller.ts";
import { initialState, isSafetyError } from "../src/router/rules.ts";
import type { ModelConfig, ModelRef } from "../src/router/rules.ts";
import { changeMode } from "../src/commands/index.ts";
import { routingCases } from "./routing-cases.ts";

const config: ModelConfig = { provider: "github-copilot", models: { complex: "claude-sonnet-5.5", standard: "gemini-4-argon", simple: "gemini-3.8-flash" } };
const model = (id: string): ModelRef => ({ provider: config.provider, id });
test("frozen classification regression set >= 90%, every protected case passes", () => {
  let correct = 0;
  for (const [prompt, expected] of routingCases) {
    const actual = classify(prompt).kind;
    if (actual === expected) correct++;
    if (expected === "protected") assert.equal(actual, expected, prompt);
  }
  assert.ok(correct / routingCases.length >= .9, `${correct}/${routingCases.length}`);
  console.log(`Regression classification: ${correct}/${routingCases.length}`);
});
test("unknowns, images, other providers and observe mode preserve current model", () => {
  const state = initialState();
  assert.equal(selectModel(classify("分析代码"), state, model("claude-sonnet-5"), config), undefined);
  state.mode = "auto";
  assert.equal(selectModel(classify("继续"), state, model("claude-sonnet-5"), config), undefined);
  assert.equal(selectModel(classify("摘要", true), state, model("claude-sonnet-5"), config), undefined);
  assert.equal(selectModel(classify("代码"), state, { provider: "other", id: "x" }, config), undefined);
});
test("protected sessions never downgrade, including short followups", () => {
  const state = { ...initialState(), mode: "auto" as const, protectedSession: true };
  assert.equal(selectModel(classify("总结日志"), state, model("claude-sonnet-5"), config), undefined);
  assert.equal(selectModel(classify("总结日志"), state, model("claude-opus-5.5"), config), undefined);
  assert.equal(selectModel(classify("摘要"), state, model(config.models.complex), config), undefined);
  assert.deepEqual(selectModel(classify("分析代码"), state, model(config.models.simple), config), model(config.models.complex));
  assert.equal(selectModel(classify("继续"), state, model(config.models.simple), config), undefined);
});
test("lock, off/on and refusal preserve protections", () => {
  const state = { ...initialState(), protectedSession: true, safetyPaused: true };
  changeMode(state, "auto");
  assert.equal(selectModel(classify("摘要"), state, model(config.models.complex), config), undefined);
  changeMode(state, "lock"); changeMode(state, "off"); changeMode(state, "on");
  assert.equal(state.mode, "locked"); assert.ok(state.protectedSession && state.safetyPaused);
  for (const error of ["This request triggered cyber-related safeguards", "content_filter", "The model refused to complete the request", "Provider stopped with: sensitive", "responsible ai"]) assert.ok(isSafetyError(error), error);
  for (const error of ["429 Too Many Requests", "ECONNRESET", "timeout", "HTTP 503", "maximum context length"]) assert.equal(isSafetyError(error), false);
});
test("missing target, false and throw keep original; partial mutation is rolled back", async () => {
  const original = model("claude-sonnet-5"); const target = model(config.models.simple);
  let current = original; let calls = 0;
  assert.equal((await switchSafely(target, { current: () => current, find: () => undefined, set: async () => { calls++; return true; } })).status, "unavailable");
  assert.equal(calls, 0);
  for (const behavior of ["false", "throw", "partial"] as const) {
    current = original;
    const result = await switchSafely(target, {
      current: () => current, find: () => target,
      set: async m => {
        if (m.id === original.id) { current = original; return true; }
        if (behavior === "false") return false;
        if (behavior === "partial") current = target;
        throw new Error("provider error");
      },
    });
    assert.equal(result.status, "failed"); assert.deepEqual(current, original);
  }
});
test("successful switch and rollback failure are explicit", async () => {
  const original = model("claude-sonnet-5"), target = model(config.models.simple);
  let current = original;
  assert.equal((await switchSafely(target, { current: () => current, find: () => target, set: async m => { current = m; return true; } })).status, "switched");
  current = original;
  assert.equal((await switchSafely(target, { current: () => current, find: () => target, set: async () => { current = target; throw Error(); } })).status, "rollback-failed");
});
