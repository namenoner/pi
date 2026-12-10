import { existsSync, readFileSync, realpathSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageName = '@earendil-works/pi-coding-agent';
const json = path => JSON.parse(readFileSync(path, 'utf8'));
export function findPiPackage() {
  const candidates = [];
  if (process.env.PTO_PI_PACKAGE_DIR) candidates.push(process.env.PTO_PI_PACKAGE_DIR);
  const agent = process.env.PI_CODING_AGENT_DIR || join(homedir(), '.pi/agent');
  const install = join(agent, 'install');
  const current = join(install, 'current-version');
  if (existsSync(current)) {
    const version = readFileSync(current, 'utf8').trim();
    if (/^[0-9A-Za-z._+-]+$/.test(version)) candidates.push(join(install, 'releases', version, 'node_modules', packageName));
  }
  for (const base of (process.env.PATH || '').split(delimiter)) {
    for (const name of ['pi', 'pi.cmd']) {
      const executable = join(base, name);
      if (!existsSync(executable)) continue;
      const actual = realpathSync(executable);
      let parent = dirname(actual);
      for (let depth = 0; depth < 6; depth++, parent = dirname(parent)) {
        candidates.push(parent, join(parent, 'node_modules', packageName), join(parent, 'lib/node_modules', packageName));
      }
    }
  }
  for (const candidate of candidates) {
    try { if (json(join(candidate, 'package.json')).name === packageName) return resolve(candidate); } catch {}
  }
}

export function diagnose() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const agent = process.env.PI_CODING_AGENT_DIR || join(homedir(), '.pi/agent');
  const packageDir = findPiPackage();
  const nodeParts = process.versions.node.split('.').map(Number);
  const nodeCompatible = nodeParts[0] > 22 || nodeParts[0] === 22 && nodeParts[1] >= 19;
  const report = { platform: process.platform, node: process.versions.node, nodeCompatible,
    packageDir: packageDir || null, piVersion: null, api: {},
    configuredModel: null, configuredProvider: null, modelsInLocalCatalogue: {},
    quotaPackageConfigured: false, knownFallbackFiles: [], blockers: [],
    note: 'Read-only, offline. No auth files read. Catalogue presence is not live entitlement verification.' };
  if (!nodeCompatible) report.blockers.push('Node >=22.19.0 required');
  if (!packageDir) report.blockers.push('Pi package not found; set PTO_PI_PACKAGE_DIR to the installed package directory');
  else {
    report.piVersion = json(join(packageDir, 'package.json')).version;
    if (!/^1\.9\./.test(report.piVersion)) report.blockers.push('Only Pi 1.9.x has been reviewed; re-check APIs before activation');
    const types = readFileSync(join(packageDir, 'dist/core/extensions/types.d.ts'), 'utf8');
    const checks = { before_agent_start: 'on(event: "before_agent_start"',
      model_select: 'on(event: "model_select"', agent_before_settle: 'on(event: "agent_before_settle"',
      session_tree: 'on(event: "session_tree"', session_compact: 'on(event: "session_compact"',
      session_compact_failed: 'on(event: "session_compact_failed"', appendEntry: 'appendEntry<T',
      getSettings: 'getSettings()', registerCommand: 'registerCommand(',
      setModel: 'setModel(model:', compact: 'compact(options?', getContextUsage: 'getContextUsage()' };
    for (const [name, text] of Object.entries(checks)) {
      report.api[name] = types.includes(text);
      if (!report.api[name]) report.blockers.push(`Missing API declaration: ${name}`);
    }
  }
  try {
    const settings = json(join(agent, 'settings.json'));
    report.configuredModel = settings.defaultModel || null; report.configuredProvider = settings.defaultProvider || null;
    report.quotaPackageConfigured = (settings.packages || []).some(p => /pi-quotas/.test(typeof p === 'string' ? p : p.source || ''));
  } catch {}
  try {
    const config = json(join(root, 'config/models.json'));
    const models = json(join(agent, 'models-store.json'))[config.provider]?.models || [];
    const ids = new Set(Array.isArray(models) ? models.map(m => m.id) : Object.keys(models));
    for (const id of Object.values(config.models)) report.modelsInLocalCatalogue[id] = ids.has(id);
  } catch {}
  for (const dir of [join(agent, 'extensions'), join(process.cwd(), '.pi/extensions')]) {
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) if (/copilot-fallback/.test(file)) report.knownFallbackFiles.push(join(dir, file));
  }
  if (report.knownFallbackFiles.length) report.blockers.push('Known fallback found: review exact extension exclusions before enabling PTO auto');
  return report;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const report = diagnose(); console.log(JSON.stringify(report, null, 2)); process.exitCode = report.blockers.length ? 2 : 0; }
  catch (error) { console.error(`PTO doctor failed: ${error.code || error.name}`); process.exitCode = 1; }
}
