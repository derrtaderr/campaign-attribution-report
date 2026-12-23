import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { demoOutput } from '../src/cli.mjs';
import { TOUCH_COLUMNS } from '../src/touches/file.mjs';

const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

test('the README demo block is the real demo output', () => {
  const m = /<!-- demo-output:start -->\n```markdown\n([\s\S]*?)```\n<!-- demo-output:end -->/.exec(README);
  assert.ok(m, 'README needs a ```markdown block between the demo-output markers');
  assert.equal(m[1], demoOutput(), 'README demo block is stale: paste the output of node bin/campaign-attribution-report.mjs demo');
});

test('the README documents every touch file column', () => {
  for (const c of TOUCH_COLUMNS) assert.ok(README.includes(`\`${c}\``), c);
});

test('the README says what is live and what is fixture, and names the scopes', () => {
  assert.match(README, /## What this is, honestly/);
  assert.match(README, /crm\.objects\.marketing_events\.read/);
  assert.match(README, /zz_demo_aa_stage_history/);
  assert.match(README, /node bin\/campaign-attribution-report\.mjs demo/);
});

test('README and SPEC say the W-shaped model is a deliberate account-level variant, and why', () => {
  const spec = readFileSync(new URL('../docs/SPEC.md', import.meta.url), 'utf8');
  for (const doc of [README, spec]) {
    assert.match(doc, /Account W-shaped/);
    assert.match(doc, /standard W-shaped/);
    assert.match(doc, /lead creation/);
  }
});

test('no causal claims; README and SPEC talk about programs present before advances', () => {
  const spec = readFileSync(new URL('../docs/SPEC.md', import.meta.url), 'utf8');
  for (const doc of [README, spec]) {
    assert.doesNotMatch(doc, /\bmoves? (enterprise )?deals\b|\bmoved deals\b|move a deal\b/i);
    assert.match(doc, /before (enterprise )?deals advance/);
  }
  assert.match(README, /correlation/);
});

test('README documents --as-of and that the demo is the stable view', () => {
  assert.match(README, /--as-of/);
  assert.match(README, /live numbers move/i);
});

test('a Limits section names the known statistical limits', () => {
  const i = README.indexOf('## Limits');
  assert.ok(i > 0);
  const limits = README.slice(i, README.indexOf('\n## ', i + 1));
  for (const w of [/base rate/i, /cluster/i, /confidence interval/i, /lookback/i, /evidence/i]) assert.match(limits, w);
});
