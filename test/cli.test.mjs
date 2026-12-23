import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { demoOutput } from '../src/cli.mjs';

const BIN = fileURLToPath(new URL('../bin/campaign-attribution-report.mjs', import.meta.url));
const run = (args, env = {}) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });

test('demo runs with no token and no network and prints every section', () => {
  const r = run(['demo']);
  assert.equal(r.status, 0, r.stderr);
  for (const h of ['## Revenue credit, three models', '## Influence by stage', '## Weekly brief']) assert.ok(r.stdout.includes(h), h);
  assert.equal(r.stdout, demoOutput());
});

test('demo --json prints the models, influence and brief as JSON', () => {
  const r = run(['demo', '--json']);
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.ok(j.models.w);
  assert.ok(j.influence.programs['Webinar: Brand ops live']);
  assert.ok(j.brief.sections.length >= 4);
  assert.equal(j.touches.dropped, j.touches.total - j.touches.kept);
});

test('demo --evidence lists record IDs behind the brief', () => {
  const r = run(['demo', '--evidence']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /## Evidence/);
  assert.match(r.stdout, /deals: dl-/);
});

test('an unknown command exits 2 with usage', () => {
  const r = run(['nope']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Usage/);
});

test('help exits 0 and names every command', () => {
  const r = run(['help']);
  assert.equal(r.status, 0);
  for (const c of ['demo', 'run', 'seed']) assert.match(r.stdout, new RegExp(`\\b${c}\\b`));
});
