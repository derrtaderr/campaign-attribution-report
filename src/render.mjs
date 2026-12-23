// Markdown for the full run: source, touch filter, the three models, influence by stage, the brief.
import { MODELS } from './attribution.mjs';
import { buildBrief, renderBrief } from './brief.mjs';
import { modelShares } from './shares.mjs';

const usd = (v) => `$${Math.round(v).toLocaleString('en-US')}`;
const pct = (v) => `${Math.round(v * 100)}%`;
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map((_, i) => (i ? '---:' : '---')).join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');

export function renderSource(a) {
  const s = a.source ?? {};
  if (s.kind === 'fixture') return `Source: offline demo fixture (generated data, seed ${s.seed}), no network. Data as of ${a.asOf.slice(0, 10)}.`;
  if (s.kind === 'hubspot') {
    const touches = s.touches?.kind === 'marketing-events' ? 'HubSpot marketing event participations' : `touch file ${s.touches?.path}`;
    const history = {
      seeded: 'Stage history from the seeded zz_demo_aa_stage_history property (HubSpot cannot backdate dealstage history)',
      mixed: "Stage history: seeded deals from the zz_demo_aa_stage_history property, all others from HubSpot's dealstage property history",
    }[s.history] ?? "Stage history from HubSpot's dealstage property history";
    const when = s.pinned ? `as of ${a.asOf.slice(0, 10)} (pinned with --as-of)` : `read ${a.asOf}`;
    return `Source: HubSpot portal ${s.portalId}, ${when}. Touches from ${touches}. ${history}.`;
  }
  return `Source: ${s.kind ?? 'unknown'}. Data as of ${a.asOf.slice(0, 10)}.`;
}

export function renderFilter(a) {
  const c = a.filter.counts;
  const rows = [['kept', String(c.kept)], ...Object.entries(c.byReason).sort().map(([r, n]) => [r, String(n)]), ['total', String(c.total)]];
  return ['## Touches', '', `${c.dropped} of ${c.total} touches dropped as not real. Rules in docs/SPEC.md, "Touch filters".`, '', table(['Touches', 'Count'], rows)].join('\n');
}

export { apportion } from './shares.mjs';

export function renderModels(a) {
  const won = a.attribution.won.value;
  const head = ['## Revenue credit, three models', ''];
  if (!won) return [...head, 'No closed-won revenue in this data, so there is nothing to credit yet.'].join('\n');
  const sh = modelShares(a);
  const labels = sh.labels;
  const columns = MODELS.map((m) => sh.dollars[m].map((d, i) => `${usd(d)} (${sh.pcts[m][i]}%)`));
  const rows = labels.map((label, i) => [label, ...columns.map((c) => c[i])]);
  rows.push(['Total', ...MODELS.map(() => `${usd(won)} (100%)`)]);
  return [
    ...head,
    `The same ${usd(won)} of closed-won revenue (${a.attribution.won.dealIds.length} deals), every committee touch at the account counted. Account W-shaped: 30% first touch, 30% the touch at deal creation, 30% the last touch before close, 10% across the rest. Rows are rounded so each column sums to the total.`,
    '',
    table(['Program', 'First touch', 'Last touch', 'Account W-shaped'], rows),
  ].join('\n');
}

export function renderInfluence(a) {
  const inf = a.influence;
  const label = new Map(a.stages.map((s) => [s.id, s.label ?? s.id]));
  const entries = Object.entries(inf.programs).sort((x, y) => (y[1].lift ?? -1) - (x[1].lift ?? -1) || x[0].localeCompare(y[0]));
  const liftCell = (r) => (r.lift === null ? 'n/a' : `${r.lift.toFixed(1)}x${r.lowSample ? ', low sample' : ''}`);
  const rows = entries.map(([p, r]) => [p, `${pct(r.rate)} (${r.present.count} of ${r.advances})`, pct(r.base.rate), liftCell(r)]);
  const froms = a.stages.filter((s) => entries.some(([, r]) => r.byFrom[s.id]));
  const byStage = entries.map(([p, r]) => [p, ...froms.map((s) => {
    const b = r.byFrom[s.id];
    return b ? `${pct(b.advances ? b.present / b.advances : 0)} of ${b.advances}` : '';
  })]);
  return [
    '## Influence by stage',
    '',
    `How often each program touched the account in the ${inf.windowDays} days before a deal advanced a stage (${inf.advances.length} advances), against the base rate: the share of ordinary weeks of an open deal (${inf.checkpoints} deal-weeks) with that program in the same window. Lift is the ratio. Low sample: present before fewer than 5 advances, or a zero base rate (nothing to compare against).`,
    '',
    table(['Program', 'Before advances', 'Base rate', 'Lift'], rows),
    '',
    'Presence before an advance, by the stage the deal advanced from:',
    '',
    table(['Program', ...froms.map((s) => `From stage: ${label.get(s.id)}`)], byStage),
  ].join('\n');
}

export function renderReport(a) {
  return [
    '# Account attribution',
    '',
    renderSource(a),
    '',
    renderFilter(a),
    '',
    renderModels(a),
    '',
    renderInfluence(a),
    '',
    renderBrief(buildBrief(a)),
  ].join('\n');
}
