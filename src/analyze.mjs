// One pass over a dataset: filter touches, credit revenue three ways, measure influence by stage,
// and compare against the same data as it stood one comparison period earlier.
import { filterTouches } from './filters.mjs';
import { attribute, dealTouches } from './attribution.mjs';
import { influence, advancesOf } from './influence.mjs';

const DAY = 86400000;
const ms = (iso) => Date.parse(iso);

// The dataset as it stood at `at`: deals created by then, their history up to then, touches by then.
export function dataAt(data, at) {
  const t = ms(at);
  const deals = data.deals.filter((d) => ms(d.createdAt) <= t).map((d) => {
    const stageHistory = d.stageHistory.filter((h) => ms(h.at) <= t);
    const closed = d.closedAt && ms(d.closedAt) <= t;
    return { ...d, stageHistory, stage: stageHistory.at(-1)?.stage ?? d.stage, closedAt: closed ? d.closedAt : null };
  });
  return { ...data, asOf: new Date(t).toISOString(), deals, touches: data.touches.filter((x) => ms(x.at) <= t) };
}

function core(data, internalDomains) {
  const filter = filterTouches(data.touches, { contacts: data.contacts, internalDomains });
  const attribution = attribute({ deals: data.deals, contacts: data.contacts, touches: filter.kept, stages: data.stages });
  const inf = influence({ deals: data.deals, contacts: data.contacts, touches: filter.kept, stages: data.stages, asOf: data.asOf });
  return { filter, attribution, influence: inf };
}

// For each program: of its touches that count toward a deal, how many came before that deal was
// created. This is what lets the brief say a program sources pipeline, rather than assume it.
export function timing(deals, contacts, touches) {
  const out = {};
  for (const d of deals) {
    const created = ms(d.createdAt);
    for (const t of dealTouches(d, touches, contacts)) {
      const row = out[t.program] ??= { before: 0, total: 0, dealIds: [], contactIds: [] };
      row.total++;
      if (ms(t.at) >= created) continue;
      row.before++;
      if (!row.dealIds.includes(String(d.id))) row.dealIds.push(String(d.id));
      if (!row.contactIds.includes(String(t.contactId))) row.contactIds.push(String(t.contactId));
    }
  }
  for (const row of Object.values(out)) { row.dealIds.sort(); row.contactIds.sort(); }
  return out;
}

const advKey = (a) => `${a.dealId}|${a.to}|${a.at}`;

export function analyze(data, { internalDomains = [], sinceDays = 7, previousAt = null } = {}) {
  const now = core(data, internalDomains);
  const prevAt = previousAt ?? new Date(ms(data.asOf) - sinceDays * DAY).toISOString();
  const before = dataAt(data, prevAt);
  const prev = core(before, internalDomains);
  const wonBefore = new Set(prev.attribution.won.dealIds);
  const dealsBefore = new Set(before.deals.map((d) => String(d.id)));
  const advBefore = new Set(before.deals.flatMap((d) => advancesOf(d, data.stages)).map(advKey));
  const programTypes = {};
  for (const t of now.filter.kept) programTypes[t.program] ??= t.type;
  return {
    asOf: data.asOf,
    source: data.source ?? null,
    stages: data.stages,
    dealAmounts: Object.fromEntries(data.deals.map((d) => [String(d.id), Number(d.amount) || 0])),
    ...now,
    timing: timing(data.deals, data.contacts, now.filter.kept),
    programTypes: Object.fromEntries(Object.entries(programTypes).sort(([a], [b]) => a.localeCompare(b))),
    previous: { asOf: prevAt, influence: prev.influence, attribution: prev.attribution },
    changes: {
      newWon: now.attribution.won.dealIds.filter((id) => !wonBefore.has(id)),
      newDeals: data.deals.map((d) => String(d.id)).filter((id) => !dealsBefore.has(id)).sort(),
      newAdvances: now.influence.advances.filter((a) => !advBefore.has(advKey(a))),
    },
  };
}
