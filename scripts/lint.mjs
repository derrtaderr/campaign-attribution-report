#!/usr/bin/env node
// The lint gate: every .mjs parses, no runtime dependencies, no em dash in prose, and no
// token-shaped string anywhere in the tree. Usage: node scripts/lint.mjs [root]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.argv[2] ?? new URL('..', import.meta.url).pathname;
const SKIP = new Set(['node_modules', '.git', 'out']);
const TOKEN = /pat-(na|eu|ap)\d+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const problems = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else check(path);
  }
}

function check(path) {
  const rel = relative(root, path);
  const ext = extname(path);
  if (!['.mjs', '.js', '.md', '.json', '.csv'].includes(ext)) return;
  const text = readFileSync(path, 'utf8');
  if (TOKEN.test(text)) problems.push(`${rel}: holds a token-shaped string`);
  if (ext === '.md' && text.includes('—')) problems.push(`${rel}: has an em dash`);
  if (ext === '.mjs') {
    const r = spawnSync(process.execPath, ['--check', path], { encoding: 'utf8' });
    if (r.status !== 0) problems.push(`${rel}: does not parse\n${r.stderr.trim()}`);
  }
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
if (Object.keys(pkg.dependencies ?? {}).length) problems.push('package.json: has runtime dependencies; this tool has none');
walk(root);

if (problems.length) {
  process.stderr.write(problems.join('\n') + '\n');
  process.exit(1);
}
process.stdout.write('lint ok\n');
