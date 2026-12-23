import { test } from 'node:test';
import assert from 'node:assert/strict';
import { val, line, renderLines, buildBrief, renderBrief, renderEvidence, fmt, briefJson } from '../src/brief.mjs';
import { analyze } from '../src/analyze.mjs';
import { generate, INTERNAL_DOMAIN } from '../src/generate.mjs';

test('formats dollars, percents, lifts and counts', () => {
  assert.equal(fmt(val(1234567, 'usd', { deals: ['1'] })), '$1,234,567');
  assert.equal(fmt(val(0.7349, 'pct', { deals: ['1'] })), '73%');
  assert.equal(fmt(val(2.234, 'x', { deals: ['1'] })), '2.2x');
  assert.equal(fmt(val(12, 'n', { deals: ['1'] })), '12');
  assert.equal(fmt(val(4, 'signed', { deals: ['1'] })), '+4');
  assert.equal(fmt(val(-6, 'signed', { deals: ['1'] })), '-6');
});

test('a line renders its values in place', () => {
  const l = line('Webinars preceded {0} of {1} advances.', [val(3, 'n', { deals: ['d1'] }), val(4, 'n', { deals: ['d1', 'd2'] })]);
  assert.deepEqual(renderLines([l]), { text: ['Webinars preceded 3 of 4 advances.'], withheld: 0 });
});

test('a number that cannot be traced to a HubSpot record does not render', () => {
  const untraced = line('Touches from nowhere: {0}.', [val(9, 'n', { touches: ['t1'] })]);
  const traced = line('Traced: {0}.', [val(1, 'n', { contacts: ['c1'] })]);
  assert.deepEqual(renderLines([untraced, traced]), { text: ['Traced: 1.'], withheld: 1 });
});

test('a line with no numbers always renders', () => {
  assert.deepEqual(renderLines([line('Presence is a correlation, not proof.', [])]).text, ['Presence is a correlation, not proof.']);
});

const data = generate();
const analysis = analyze(data, { internalDomains: [INTERNAL_DOMAIN] });
const brief = buildBrief(analysis);
const md = renderBrief(brief);

test('the demo brief recommends the webinar from its own numbers', () => {
  const next = brief.sections.find((s) => s.key === 'next');
  assert.match(renderLines(next.lines).text.join('\n'), /Webinar: Brand ops live/);
  assert.match(md, /## Where the next dollar goes/);
});

test('a page visit is never the recommendation, whatever its lift', () => {
  const next = renderLines(brief.sections.find((s) => s.key === 'next').lines).text[0];
  assert.doesNotMatch(next, /pricing page/);
});

test('the brief names where the models disagree', () => {
  assert.match(md, /## Where the models disagree/);
  assert.match(md, /Paid search: DAM software/);
});

test('every rendered number has record IDs in the evidence view', () => {
  const ev = renderEvidence(brief);
  for (const s of brief.sections) for (const l of s.lines) for (const v of l.values) {
    for (const id of v.ids.deals ?? []) assert.ok(ev.includes(id), id);
  }
  assert.match(ev, /deals: dl-\d\d/);
});

test('with no previous winners the recommendation says so, never invents one', () => {
  const quiet = buildBrief({ ...analysis, influence: { ...analysis.influence, programs: {} } });
  assert.match(renderLines(quiet.sections.find((s) => s.key === 'next').lines).text.join('\n'), /No program has enough/);
});

test('the brief names its recommendation for the activation record', () => {
  assert.equal(brief.recommendation, 'Webinar: Brand ops live');
});

import { mkAnalysis } from './helpers/analysis.mjs';
const nextText = (b) => renderLines(b.sections.find((s) => s.key === 'next').lines).text.join('\n');
const STRONG = { present: 40, base: 0.3, first: 0.05, last: 0.05, w: 0.05 };

test('the demo never takes budget from a low-sample program; paid search is named as a pipeline source', () => {
  const t = nextText(brief);
  assert.doesNotMatch(t, /first place to look/);
  assert.match(t, /Paid search: DAM software .*pipeline/);
  assert.match(t, /judge it on pipeline created/);
});

test('a low-sample first-touch leader is a pipeline source, never a budget source', () => {
  const t = nextText(buildBrief(mkAnalysis({ W: STRONG, S: { present: 2, base: 0.2, first: 0.6 } }, { types: { S: 'paid' } })));
  assert.doesNotMatch(t, /first place to look/);
  assert.match(t, /S .*pipeline created/);
});

test('a first-touch leader with a null lift (zero base rate) is a pipeline source too', () => {
  const t = nextText(buildBrief(mkAnalysis({ W: STRONG, S: { present: 6, base: 0, lowSample: false, first: 0.6 } }, { types: { S: 'paid' } })));
  assert.doesNotMatch(t, /first place to look/);
  assert.match(t, /S .*pipeline created/);
});

test('a weak program with little credit is not named as a budget source', () => {
  const t = nextText(buildBrief(mkAnalysis({ W: { ...STRONG, first: 0.5 }, S: { present: 10, base: 0.5, first: 0.05 } }, { types: { S: 'paid' } })));
  assert.doesNotMatch(t, /first place to look/);
});

test('the brief names the model Account W-shaped', () => {
  assert.match(md, /on last touch, \d+% Account W-shaped\./);
});

test('the brief heading names presence, not causation', () => {
  assert.match(md, /### Which programs show up before deals advance/);
  assert.doesNotMatch(md, /move deals/);
});

test('a weak lift recommends nothing and states the thresholds', () => {
  const b = buildBrief(mkAnalysis({ N: { present: 44, base: 0.8, w: 0.3 } }, { types: { N: 'email' } }));
  assert.equal(b.recommendation, null);
  assert.match(nextText(b), /No program you can buy clears a lift of 1\.5x with at least 5 net advances/);
  assert.match(nextText(b), /strongest was N at lift 1\.1x/);
});

test('a strong program that already holds the credit is recommended without claiming it is undercounted', () => {
  const b = buildBrief(mkAnalysis({ W: { present: 40, base: 0.3, first: 1, last: 1, w: 1 } }));
  assert.equal(b.recommendation, 'W');
  assert.doesNotMatch(nextText(b), /undercut|undercount/);
  assert.match(nextText(b), /already earns up to 100% of won revenue/);
});

test('the demo recommendation still names the undercount, because the check holds', () => {
  assert.match(nextText(brief), /A budget set on any one model would undercut it\./);
});

test('won deals with no company are named in the brief with count and amount, IDs in evidence', () => {
  const a = mkAnalysis({ W: STRONG });
  a.source = { kind: 'hubspot', portalId: '1', noCompany: [{ id: '904', amount: 75000, won: true }, { id: '905', amount: 25000, won: true }, { id: '906', amount: 9, won: false }] };
  const b = buildBrief(a);
  assert.match(renderBrief(b), /2 closed-won deals worth \$100,000 have no company on the record/);
  assert.match(renderEvidence(b), /deals: 904, 905/);
});

test('one net advance is singular', () => {
  const b = buildBrief(mkAnalysis({ W: STRONG, E: { present: 6, base: 0.1 } }));
  assert.match(renderBrief(b), /E touched .* net \+1 advance against its base rate\./);
});

test('the low-sample line covers the zero base rate case', () => {
  const b = buildBrief(mkAnalysis({ W: STRONG, Z: { present: 6, base: 0, lowSample: true } }));
  assert.match(renderBrief(b), /Too few stage advances, or no base rate to compare against, to judge: Z\./);
});

test('I-b: the reviewer scenario, paid search renamed to LinkedIn paid, is a pipeline source, not a budget source', () => {
  const d = generate();
  const renamed = { ...d, touches: d.touches.map((t) => (t.program === 'Paid search: DAM software' ? { ...t, program: 'LinkedIn paid: creative ops' } : t)) };
  const b = buildBrief(analyze(renamed, { internalDomains: [INTERNAL_DOMAIN] }));
  const t = nextText(b);
  assert.doesNotMatch(t, /first place to look for that budget is LinkedIn paid/);
  assert.match(t, /Leave LinkedIn paid: creative ops out of this call/);
  assert.match(t, /judge it on pipeline created/);
});

test('I-b: a judged first-touch leader with lift under 1 is still a pipeline source, never a budget source', () => {
  const t = nextText(buildBrief(mkAnalysis({ W: STRONG, S: { present: 10, base: 0.5, first: 0.4 } }, { types: { S: 'paid' } })));
  assert.doesNotMatch(t, /first place to look for that budget is S/);
  assert.match(t, /Leave S out of this call/);
});

test('I-b: only a weak program that is not a meaningful first-touch source can be the budget source', () => {
  const t = nextText(buildBrief(mkAnalysis({ W: { ...STRONG, first: 0.6 }, L: { present: 10, base: 0.5, first: 0.05, w: 0.2 } }, { types: { L: 'paid' } })));
  assert.match(t, /first place to look for that budget is L/);
});

test('m2: the pipeline-source line prints the computed share of touches before deal creation', () => {
  assert.match(nextText(brief), /Paid search: DAM software out of this call\. It was the first touch on deals holding 72% of won revenue, and 100% of its touches on deals came before the deal was created/);
  assert.doesNotMatch(nextText(brief), /mostly before a deal exists/);
});

test('m2: without timing data the line claims only what it knows', () => {
  const t = nextText(buildBrief(mkAnalysis({ W: STRONG, S: { present: 2, base: 0.2, first: 0.6 } }, { types: { S: 'paid' } })));
  assert.match(t, /Leave S out of this call\. It was the first touch on deals holding 60% of won revenue\. A stage-advance window cannot judge/);
});

test('I-b: a program whose deal touches mostly come before creation is never the budget source', () => {
  const a = mkAnalysis({ W: { ...STRONG, first: 0.6 }, L: { present: 10, base: 0.5, first: 0.05, w: 0.2 } }, { types: { L: 'paid' } });
  a.timing = { L: { before: 6, total: 10, dealIds: ['d1'], contactIds: ['c1'] } };
  assert.doesNotMatch(nextText(buildBrief(a)), /first place to look/);
});

test('m1: with no won revenue there is no recommendation and no "treat the shift as a test"', () => {
  const a = mkAnalysis({ W: STRONG });
  a.attribution = { ...a.attribution, won: { value: 0, dealIds: [] }, models: { first: {}, last: {}, w: {} } };
  const b = buildBrief(a);
  assert.equal(b.recommendation, null);
  const t = nextText(b);
  assert.doesNotMatch(t, /Treat the shift as a test/);
  assert.doesNotMatch(t, /Shift budget toward/);
  assert.match(t, /No closed-won revenue yet/);
  assert.equal(briefJson(b).recommendation, null);
});

test('m1: when nothing is recommended, the correlation line about a shift is not printed', () => {
  const t = nextText(buildBrief(mkAnalysis({ N: { present: 44, base: 0.8, w: 0.3 } }, { types: { N: 'email' } })));
  assert.doesNotMatch(t, /Treat the shift as a test/);
});

test('m1: a recommendation line that would be withheld is never recorded as the recommendation', () => {
  const a = mkAnalysis({ W: STRONG });
  a.attribution.won = { value: 1000000, dealIds: [] };
  a.attribution.models = { first: {}, last: {}, w: {} };
  const b = buildBrief(a);
  const shown = renderLines(b.sections.find((s) => s.key === 'next').lines).text.join('\n');
  if (!/Shift budget toward W/.test(shown)) assert.equal(b.recommendation, null);
});
