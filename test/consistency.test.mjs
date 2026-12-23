// I-a: the brief and the revenue table show the same value for the same number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoOutput } from '../src/cli.mjs';

const out = demoOutput();
const table = {};
for (const row of out.slice(out.indexOf('## Revenue credit'), out.indexOf('## Influence')).split('\n')) {
  const cells = row.split(' | ');
  if (cells.length !== 4 || row.startsWith('| Program') || row.startsWith('|---')) continue;
  const pct = (c) => Number(/\((\d+)%\)/.exec(c)[1]);
  table[cells[0].replace(/^\| /, '')] = { first: pct(cells[1]), last: pct(cells[2]), w: pct(cells[3]) };
}
const brief = out.slice(out.indexOf('## Weekly brief'));

test('every model share the brief states equals the table cell', () => {
  const re = /^- (.+?): (\d+)% of won revenue on first touch, (\d+)% on last touch, (\d+)% Account W-shaped\.$/gm;
  let n = 0;
  for (const m of brief.matchAll(re)) {
    n++;
    assert.deepEqual([Number(m[2]), Number(m[3]), Number(m[4])], [table[m[1]].first, table[m[1]].last, table[m[1]].w], m[1]);
  }
  assert.ok(n >= 3, `checked ${n} lines`);
});

test('every "at most X% of won revenue" equals the largest table cell for that program', () => {
  let n = 0;
  for (const m of brief.matchAll(/- (?:Shift budget toward )?([^.\n]+?)(?:\. It sat .*?| )earns at most (\d+)% of won revenue/gm)) {
    n++;
    const t = table[m[1]];
    assert.equal(Number(m[2]), Math.max(t.first, t.last, t.w), m[1]);
  }
  assert.ok(n >= 2, `checked ${n} lines`);
});

test('first-touch shares named in the next-dollar section equal the table', () => {
  let n = 0;
  for (const m of brief.matchAll(/Leave (.+?) out of this call\..*?holding (\d+)% of won revenue/g)) {
    n++;
    assert.equal(Number(m[2]), table[m[1]].first, m[1]);
  }
  assert.ok(n >= 1);
});
