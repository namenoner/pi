import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { diagnose } from './doctor.mjs';

const source = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const home = homedir(); const target = join(home, 'pi-token-optimizer');
if (process.platform !== 'linux') throw Error('Run this installer inside the target WSL Linux distribution.');
const report = diagnose();
// A legacy fallback blocks auto-routing, but is allowed while installing observe mode.
const fatal = report.blockers.filter(x => !x.startsWith('Known fallback found:'));
if (fatal.length) { console.error(JSON.stringify(report, null, 2)); process.exit(2); }
if (resolve(source) === resolve(target)) { console.log(`Already at ${target}. No changes.`); process.exit(0); }
if (existsSync(target)) throw Error(`${target} already exists; refusing to overwrite an existing project.`);
const child = relative(home, target);
if (!child || child.startsWith(`..${sep}`) || child === '..') throw Error('Target must be within home');
mkdirSync(target);
for (const name of ['src', 'extensions', 'config', 'tests', 'scripts', 'docs', 'data', 'package.json', 'README.md', '.gitignore']) {
  cpSync(join(source, name), join(target, name), { recursive: true, force: false, errorOnExist: true });
}
console.log(`Created ${target}. Pi settings, core, providers and pi-quotas were not changed.`);
console.log(`Run: pi -e "${join(target, 'extensions/token-router.ts')}"`);
console.log('Inside Pi: /pto doctor, then /pto status. Default: observe.');
