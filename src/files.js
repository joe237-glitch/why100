import fs from 'node:fs';
import path from 'node:path';
import { providersIn, scanText } from './scan.js';

const CODE = new Set('.js .mjs .cjs .jsx .ts .mts .cts .tsx .vue .svelte .astro .py .php .rb .go .java .kt .swift .dart .cs .rs .ex .exs .scala'.split(' '));
const SKIP = new Set('node_modules vendor dist build out coverage target Pods venv __pycache__ bower_components'.split(' '));
const MANIFESTS = new Set(['package.json', 'composer.json', 'requirements.txt', 'pyproject.toml', 'Gemfile', 'go.mod', 'pubspec.yaml', 'Podfile', 'build.gradle', 'build.gradle.kts', 'pom.xml']);
const TEST = /(^|[\\/])(tests?|__tests__|specs?|fixtures|e2e|__mocks__)[\\/]|[._-](test|spec)\.\w+$|(^|[\\/])test_[^\\/]+$/i;
const MAX = 1_500_000;

function* walk(dir) {
  const items = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const f of items) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (!SKIP.has(f.name) && !f.name.startsWith('.')) yield* walk(p); } else if (f.isFile()) yield p;
  }
}

/** Scans a folder or one file. Returns { files, findings }. */
export function scanPath(target, { tests = false, provider = null } = {}) {
  const single = fs.statSync(target).isFile();
  const root = single ? path.dirname(target) : target;
  const sources = [];
  let manifest = '';
  for (const p of single ? [target] : walk(target)) {
    const rel = path.relative(root, p).split(path.sep).join('/');
    if (MANIFESTS.has(path.basename(p))) manifest += fs.readFileSync(p, 'utf8');
    if (!CODE.has(path.extname(p).toLowerCase()) || /\.min\.js$/.test(p) || (!single && !tests && TEST.test(rel))) continue;
    if (fs.statSync(p).size > MAX) continue;
    const text = fs.readFileSync(p, 'utf8');
    if (text.split('\n', 5).some((l) => l.length > 5000)) continue; // bundled code
    sources.push([rel, text]);
  }
  const project = providersIn(manifest);
  const findings = sources.flatMap(([rel, text]) => scanText(text, rel, project, provider));
  return { files: sources.length, findings: findings.filter((f) => f.kind !== 'unclear'), unclear: findings.filter((f) => f.kind === 'unclear') };
}
