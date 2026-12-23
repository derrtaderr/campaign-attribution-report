// The weekly brief. Every number is a value carrying the HubSpot record IDs it was computed from;
// a line whose number carries none does not render. Recommendations are reasoning over the numbers
// already shown, never new claims.
import { MODELS } from './attribution.mjs';
import { modelShares } from './shares.mjs';

export const RECORD_KINDS = ['deals', 'companies', 'contacts'];
export const MIN_SOURCE_SHARE = 0.1;
// A recommendation needs both: a lift of at least MIN_LIFT and MIN_NET advances above base rate.
export const MIN_LIFT = 1.5;
export const MIN_NET = 5;
const uniq = (xs) => [...new Set((xs ?? []).map(String))].sort();

export function val(v, kind, ids = {}) {
  const clean = {};
  for (const [k, list] of Object.entries(ids)) if (list?.length) clean[k] = uniq(list);
  return { v, kind, ids: clean };
}
export const line = (template, values = []) => ({ template, values });
export const traced = (v) => RECORD_KINDS.some((k) => v.ids[k]?.length);

export function fmt({ v, kind }) {
  if (kind === 'usd') return `$${Math.round(v).toLocaleString('en-US')}`;
  if (kind === 'pct') return `${Math.round(v * 100)}%`;
  if (kind === 'signed') return `${v > 0 ? '+' : ''}${v}`;
  if (kind === 'x') return `${v.toFixed(1)}x`;
  return String(v);
}

const fill = (l) => l.template.replace(/\{(\d+)\}/g, (_, i) => fmt(l.values[Number(i)]));

export function renderLines(lines) {
  const text = [];
  let withheld = 0;
  for (const l of lines) {
    if (l.values.every(traced)) text.push(fill(l));
    else withheld++;
  }
  return { text, withheld };
}

const MODEL_LABEL = { first: 'first touch', last: 'last touch', w: 'Account W-shaped' };

export function buildBrief(a) {
  const contactOf = new Map(a.filter.kept.map((t) => [String(t.id), String(t.contactId)]));
  const contactsOf = (touchIds) => uniq(touchIds.map((id) => contactOf.get(String(id))).filter(Boolean));
  // Shares are the apportioned whole percents the revenue table shows (src/shares.mjs).
  const shares = modelShares(a);
  const share = (m, p) => shares.pct(m, p) / 100;
  const modelIds = (p) => ({
    deals: MODELS.flatMap((m) => a.attribution.models[m][p]?.dealIds ?? []),
    contacts: MODELS.flatMap((m) => a.attribution.models[m][p]?.contactIds ?? []),
  });
  const maxShare = (p) => Math.max(...MODELS.map((m) => share(m, p)));
  const inf = a.influence;
  const advIds = { deals: inf.advanceDealIds ?? [] };
  const rowIds = (row) => ({ deals: row.present.dealIds, contacts: contactsOf(row.present.touchIds) });
  const programs = Object.entries(inf.programs);
  // Ranked by excess advances: how many more advances it sat before than its base rate predicts.
  // Lift alone favors a rare program; excess weighs lift by how many deals it actually reached.
  const excess = (r) => r.present.count - r.base.rate * r.advances;
  const judged = programs.filter(([, r]) => !r.lowSample && r.lift !== null).sort((x, y) => excess(y[1]) - excess(x[1]) || x[0].localeCompare(y[0]));
  const sections = [];

  // This run.
  const won = a.attribution.won;
  const run = [line('{0} of closed-won revenue across {1} deals, credited three ways below.', [val(won.value, 'usd', { deals: won.dealIds }), val(won.dealIds.length, 'n', { deals: won.dealIds })])];
  const keptContacts = uniq(a.filter.kept.map((t) => t.contactId));
  run.push(line('{0} touches kept from {1} committee contacts.', [val(a.filter.counts.kept, 'n', { contacts: keptContacts }), val(keptContacts.length, 'n', { contacts: keptContacts })]));
  for (const [reason, n] of Object.entries(a.filter.counts.byReason).sort()) {
    const ids = uniq(a.filter.dropped.filter((d) => d.reason === reason).map((d) => d.touch.contactId).filter(Boolean));
    run.push(line(`{0} touches dropped as ${reason}.`, [val(n, 'n', { contacts: ids })]));
  }
  const orphanWins = (a.source?.noCompany ?? []).filter((d) => d.won);
  if (orphanWins.length) {
    const ids = orphanWins.map((d) => d.id);
    run.push(line('{0} closed-won deals worth {1} have no company on the record, so no account to attribute to: they are left out of every number here. Associate them with a company in HubSpot.', [
      val(orphanWins.length, 'n', { deals: ids }), val(orphanWins.reduce((s, d) => s + d.amount, 0), 'usd', { deals: ids }),
    ]));
  }
  if (a.attribution.unattributed.value) {
    const u = a.attribution.unattributed;
    run.push(line('{0} of won revenue had no touch at the account before close and is left unattributed.', [val(u.value, 'usd', { deals: u.dealIds })]));
  }
  sections.push({ key: 'run', title: 'This run', lines: run });

  // What changed.
  const ch = a.changes;
  const changed = [];
  if (ch.newWon.length) {
    const amount = ch.newWon.reduce((s, id) => s + (a.dealAmounts?.[id] ?? 0), 0);
    changed.push(line('{0} deals closed won, worth {1}.', [val(ch.newWon.length, 'n', { deals: ch.newWon }), val(amount, 'usd', { deals: ch.newWon })]));
  }
  if (ch.newAdvances.length) {
    const ids = ch.newAdvances.map((x) => x.dealId);
    changed.push(line('{0} stage advances on {1} deals.', [val(ch.newAdvances.length, 'n', { deals: ids }), val(uniq(ids).length, 'n', { deals: ids })]));
  }
  if (ch.newDeals.length) changed.push(line('{0} new deals opened.', [val(ch.newDeals.length, 'n', { deals: ch.newDeals })]));
  for (const [p, row] of judged) {
    const before = a.previous.influence.programs[p];
    if (!before || before.lift === null || Math.abs(before.lift - row.lift) < 0.3) continue;
    changed.push(line(`${p} lift moved from {0} to {1}.`, [val(before.lift, 'x', { deals: before.present.dealIds }), val(row.lift, 'x', rowIds(row))]));
  }
  if (!changed.length) changed.push(line('No deals closed, advanced or opened in this period.'));
  sections.push({ key: 'changes', title: `What changed since ${a.previous.asOf.slice(0, 10)}`, lines: changed });

  // Which programs show up before deals advance (presence, not cause).
  const movers = [];
  for (const [p, row] of judged) {
    movers.push(line(`${p} touched the account in the ${inf.windowDays} days before {0} of {1} stage advances ({2}), against {3} of ordinary open-deal weeks: lift {4}, net {5} ${Math.abs(Math.round(excess(row))) === 1 ? 'advance' : 'advances'} against its base rate.`, [
      val(row.present.count, 'n', rowIds(row)), val(row.advances, 'n', advIds), val(row.rate, 'pct', rowIds(row)),
      val(row.base.rate, 'pct', { deals: row.base.dealIds }), val(row.lift, 'x', rowIds(row)), val(Math.round(excess(row)), 'signed', rowIds(row)),
    ]));
  }
  const thin = programs.filter(([, r]) => r.lowSample).map(([p]) => p);
  if (thin.length) movers.push(line(`Too few stage advances, or no base rate to compare against, to judge: ${thin.join(', ')}.`));
  if (!movers.length) movers.push(line('No stage advances in the data yet.'));
  sections.push({ key: 'movers', title: 'Which programs show up before deals advance', lines: movers });

  // Where the models disagree.
  const disagree = [];
  const gaps = Object.keys(a.programTypes)
    .map((p) => [p, Math.max(...MODELS.map((m) => share(m, p))) - Math.min(...MODELS.map((m) => share(m, p)))])
    .filter(([, g]) => g >= 0.1)
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
    .slice(0, 3);
  for (const [p] of gaps) {
    const values = MODELS.map((m) => val(share(m, p), 'pct', { deals: a.attribution.models[m][p]?.dealIds ?? [], contacts: a.attribution.models[m][p]?.contactIds ?? [] }));
    // A zero share has no deals behind it; it is still a traced fact about the same won deals.
    for (const v of values) if (!traced(v)) v.ids = { deals: won.dealIds };
    disagree.push(line(`${p}: {0} of won revenue on ${MODEL_LABEL.first}, {1} on ${MODEL_LABEL.last}, {2} ${MODEL_LABEL.w}.`, values));
  }
  const under = judged.filter(([p, r]) => r.lift > 1 && a.programTypes[p] !== 'web' && maxShare(p) < r.rate);
  for (const [p, row] of under.slice(0, 2)) {
    disagree.push(line(`${p} earns at most {0} of won revenue in any model, yet sat before {1} of stage advances.`, [
      val(maxShare(p), 'pct', { ...modelIds(p), deals: [...modelIds(p).deals, ...won.dealIds] }), val(row.rate, 'pct', rowIds(row)),
    ]));
  }
  if (!disagree.length) disagree.push(line('The three models agree within 10 points on every program.'));
  sections.push({ key: 'disagree', title: 'Where the models disagree', lines: disagree });

  // Where the next dollar goes.
  const next = [];
  let recommendation = null;
  const buyable = judged.filter(([p]) => a.programTypes[p] !== 'web');
  const clears = buyable.filter(([, r]) => r.lift >= MIN_LIFT && excess(r) >= MIN_NET);
  if (!won.value) {
    next.push(line('No closed-won revenue yet, so there is no budget call to make. The stage view above still shows which programs show up before deals advance.'));
  } else if (clears.length) {
    const [p, row] = clears[0];
    const values = [
      val(row.rate, 'pct', rowIds(row)), val(row.base.rate, 'pct', { deals: row.base.dealIds }), val(row.lift, 'x', rowIds(row)),
      val(maxShare(p), 'pct', { ...modelIds(p), deals: [...modelIds(p).deals, ...won.dealIds] }), val(Math.round(excess(row)), 'n', rowIds(row)),
    ];
    // The same undervaluation check as "Where the models disagree": only claim an undercount
    // when every model credits the program below its presence before advances.
    const undercounted = maxShare(p) < row.rate;
    const tail = undercounted
      ? 'yet earns at most {3} of won revenue in any of the three models. A budget set on any one model would undercut it.'
      : 'and already earns up to {3} of won revenue in the models, so the revenue view and the stage view agree on it.';
    const shiftLine = line(`Shift budget toward ${p}. It sat in the ${inf.windowDays}-day window before {0} of stage advances against {1} of ordinary open-deal weeks (lift {2}), {4} more advances than its base rate predicts and the most of any program you can buy, ${tail}`, values);
    next.push(shiftLine);
    // Recorded only when the line will render: a withheld recommendation is not a recommendation.
    if (shiftLine.values.every(traced)) recommendation = p;
    // A meaningful first-touch source (at least MIN_SOURCE_SHARE of first-touch revenue) sources
    // pipeline, and a stage-advance window cannot judge pipeline creation, so it is always sent to
    // be judged on pipeline created, whatever its lift. Only a judged program that is NOT a
    // meaningful first-touch source, with a lift under 1 and real credit, is named as a budget source.
    const firstTop = Object.entries(a.attribution.models.first).sort((x, y) => y[1].credit - x[1].credit || x[0].localeCompare(y[0]))[0];
    const q = firstTop?.[0];
    if (q && q !== p && a.programTypes[q] !== 'web' && share('first', q) >= MIN_SOURCE_SHARE) {
      const ft = a.attribution.models.first[q];
      const ftVal = val(share('first', q), 'pct', { deals: ft.dealIds, contacts: ft.contactIds });
      const tq = a.timing?.[q];
      if (tq?.before) {
        next.push(line(`Leave ${q} out of this call. It was the first touch on deals holding {0} of won revenue, and {1} of its touches on deals came before the deal was created, where a stage-advance window cannot see them, so judge it on pipeline created, not on stage advances.`, [
          ftVal, val(tq.before / tq.total, 'pct', { deals: tq.dealIds, contacts: tq.contactIds }),
        ]));
      } else {
        next.push(line(`Leave ${q} out of this call. It was the first touch on deals holding {0} of won revenue. A stage-advance window cannot judge how a program sources pipeline, so judge it on pipeline created, not on stage advances.`, [ftVal]));
      }
    }
    // Half or more of its deal touches before creation: it also works as a pipeline source.
    const mostlyBeforeCreation = (x) => { const t = a.timing?.[x]; return Boolean(t?.total) && t.before / t.total >= 0.5; };
    const source = judged
      .filter(([x, r]) => x !== p && a.programTypes[x] !== 'web' && r.lift < 1 && share('first', x) < MIN_SOURCE_SHARE && maxShare(x) >= MIN_SOURCE_SHARE && !mostlyBeforeCreation(x))
      .sort((x, y) => maxShare(y[0]) - maxShare(x[0]) || x[0].localeCompare(y[0]))[0];
    if (source) {
      const [x, r] = source;
      next.push(line(`The first place to look for that budget is ${x}. It earns up to {0} of won revenue in the models but sat before only {1} of stage advances against {2} of ordinary open-deal weeks (lift {3}).`, [
        val(maxShare(x), 'pct', { ...modelIds(x), deals: [...modelIds(x).deals, ...won.dealIds] }), val(r.rate, 'pct', rowIds(r)),
        val(r.base.rate, 'pct', { deals: r.base.dealIds }), val(r.lift, 'x', rowIds(r)),
      ]));
    }
    const web = judged.find(([x]) => a.programTypes[x] === 'web');
    if (web) next.push(line(`${web[0]} also shows a high lift, but a page visit is a buyer signal rather than a program to buy more of, so it is not ranked here.`));
    if (recommendation) next.push(line('Presence before an advance is a correlation. Treat the shift as a test: move part of the budget for a quarter and check whether stage advances follow.'));
  } else if (buyable.length) {
    const [p, row] = buyable[0];
    next.push(line(`No program you can buy clears a lift of ${MIN_LIFT}x with at least ${MIN_NET} net advances above its base rate, so there is no shift to recommend. The strongest was ${p} at lift {0}, net {1}.`, [
      val(row.lift, 'x', rowIds(row)), val(Math.round(excess(row)), 'signed', rowIds(row)),
    ]));
  } else {
    next.push(line('No program has enough stage advances behind it to recommend a shift. Keep collecting touches.'));
  }
  sections.push({ key: 'next', title: 'Where the next dollar goes', lines: next });

  return { asOf: a.asOf, previousAsOf: a.previous.asOf, recommendation, sections };
}

export function renderBrief(brief) {
  const out = [`## Weekly brief, as of ${brief.asOf.slice(0, 10)}`, ''];
  let withheld = 0;
  for (const s of brief.sections) {
    const r = renderLines(s.lines);
    withheld += r.withheld;
    out.push(`### ${s.title}`, '', ...r.text.map((t) => `- ${t}`), '');
  }
  if (withheld) out.push('Some lines were withheld because their numbers trace to no HubSpot record. Run with --evidence to see them.', '');
  return out.join('\n');
}

export function renderEvidence(brief) {
  const out = ['## Evidence', '', 'Each brief line with the record IDs behind every number in it.', ''];
  for (const s of brief.sections) {
    out.push(`### ${s.title}`, '');
    for (const l of s.lines) {
      if (!l.values.length) continue;
      const ok = l.values.every(traced);
      out.push(`- ${ok ? fill(l) : `WITHHELD (no HubSpot record): ${l.template}`}`);
      l.values.forEach((v, i) => {
        const parts = Object.entries(v.ids).map(([k, ids]) => `${k}: ${ids.join(', ')}`);
        out.push(`  - {${i}} ${ok ? fmt(v) : v.v}: ${parts.join('; ') || 'none'}`);
      });
    }
    out.push('');
  }
  return out.join('\n');
}

export const briefJson = (brief) => ({
  asOf: brief.asOf,
  recommendation: brief.recommendation,
  previousAsOf: brief.previousAsOf,
  sections: brief.sections.map((s) => ({
    key: s.key, title: s.title,
    lines: s.lines.filter((l) => l.values.every(traced)).map((l) => ({ text: fill(l), values: l.values.map((v) => ({ value: v.v, kind: v.kind, ids: v.ids })) })),
    withheld: s.lines.filter((l) => !l.values.every(traced)).length,
  })),
});
