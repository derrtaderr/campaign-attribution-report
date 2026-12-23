import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, DEMO_SEED } from '../src/generate.mjs';
import { toCsv } from '../src/touches/file.mjs';

const read = (p) => readFileSync(new URL(`../fixtures/${p}`, import.meta.url), 'utf8');

test('the committed demo fixture is the generator output for the demo seed', () => {
  assert.deepEqual(JSON.parse(read('demo.json')), generate(DEMO_SEED), 'stale: run node scripts/make-fixture.mjs');
});

test('the committed touch export for the seeded portal matches the generator, keyed by email only', () => {
  const data = generate(DEMO_SEED);
  assert.equal(read('zz-demo-touches.csv'), toCsv(data.touches, data.contacts, { withIds: false }), 'stale: run node scripts/make-fixture.mjs');
});
