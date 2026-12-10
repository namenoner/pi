import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findPiPackage } from './doctor.mjs';

const packageDir = findPiPackage();
if (!packageDir) throw Error('Pi package not found. Set PTO_PI_PACKAGE_DIR to the installed package directory.');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const isolated = mkdtempSync(join(tmpdir(), 'pto-pi-smoke-'));
process.env.PI_CODING_AGENT_DIR = isolated;
process.env.PI_OFFLINE = '1';
try {
  // Internal loader is used only for this development check, never in the extension.
  const { loadExtensions } = await import(pathToFileURL(join(packageDir, 'dist/core/extensions/loader.js')).href);
  const result = await loadExtensions([join(root, 'extensions/token-router.ts')], isolated);
  assert.deepEqual(result.errors, []);
  assert.equal(result.extensions.length, 1);
  const ext = result.extensions[0];
  assert.ok(ext.commands.has('pto'));
  for (const name of ['session_start', 'session_tree', 'before_agent_start', 'model_select', 'agent_before_settle', 'session_compact', 'session_compact_failed']) assert.ok(ext.handlers.has(name), name);
  assert.equal(ext.tools.size, 0);
  assert.equal(result.runtime.pendingProviderRegistrations.length, 0);
  assert.equal(result.runtime.pendingNativeProviderRegistrations.length, 0);
  console.log('PASS: installed Pi loader loaded PTO; /pto and seven lifecycle hooks registered; no tools/providers registered. No provider requests made.');
} finally { rmSync(isolated, { recursive: true, force: true }); }
