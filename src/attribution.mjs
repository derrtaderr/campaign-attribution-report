// Three attribution models over the same closed-won revenue, at the account level: every touch
// by every contact at the deal's company counts, up to the deal's close.
export const W_SHAPE = { first: 0.3, creation: 0.3, last: 0.3, middle: 0.1 };
export const MODELS = ['first', 'last', 'w'];

const ms = (iso) => Date.parse(iso);
const byTime = (a, b) => ms(a.at) - ms(b.at) || String(a.id).localeCompare(String(b.id));

export const stageKind = (stages, id) => stages.find((s) => s.id === id)?.kind ?? 'open';

// The touches that count toward one deal: a contact at its company, at or before its close
// (or every touch so far for an open deal without a close date), oldest first.
export function dealTouches(deal, touches, contacts) {
  const atCompany = new Set(contacts.filter((c) => String(c.companyId) === String(deal.companyId)).map((c) => String(c.id)));
  const end = deal.closedAt ? ms(deal.closedAt) : Infinity;
  return touches.filter((t) => atCompany.has(String(t.contactId)) && ms(t.at) <= end).sort(byTime);
}

// [touch, weight] pairs summing to 1. Anchors: the first touch, the last touch at or before deal
// creation (or the first after it when none came before), the last touch. Coinciding anchors add.
export function wShapedWeights(deal, touches) {
  if (!touches.length) return [];
  const created = ms(deal.createdAt);
  const before = touches.filter((t) => ms(t.at) <= created);
  const creation = before.length ? before[before.length - 1] : touches.find((t) => ms(t.at) > created);
  const weights = new Map(touches.map((t) => [t, 0]));
  weights.set(touches[0], weights.get(touches[0]) + W_SHAPE.first);
  weights.set(creation, weights.get(creation) + W_SHAPE.creation);
  const last = touches[touches.length - 1];
  weights.set(last, weights.get(last) + W_SHAPE.last);
  const middle = touches.filter((t) => weights.get(t) === 0);
  if (middle.length) for (const t of middle) weights.set(t, W_SHAPE.middle / middle.length);
  const total = [...weights.values()].reduce((s, x) => s + x, 0);
  return touches.map((t) => [t, weights.get(t) / total]);
}

function credit(table, program, amount, deal, touch) {
  const row = table[program] ??= { credit: 0, dealIds: [], touchIds: [], contactIds: [] };
  row.credit += amount;
  const add = (list, v) => { if (!list.includes(String(v))) list.push(String(v)); };
  add(row.dealIds, deal.id);
  add(row.touchIds, touch.id);
  add(row.contactIds, touch.contactId);
}

const sortIds = (table) => {
  for (const row of Object.values(table)) for (const k of ['dealIds', 'touchIds', 'contactIds']) row[k].sort();
  return table;
};

export function attribute({ deals, contacts, touches, stages }) {
  const won = deals.filter((d) => stageKind(stages, d.stage) === 'won');
  const models = { first: {}, last: {}, w: {} };
  const unattributed = { value: 0, dealIds: [] };
  const perDeal = [];
  for (const deal of won) {
    const amount = Number(deal.amount) || 0;
    const ts = dealTouches(deal, touches, contacts);
    perDeal.push({ dealId: String(deal.id), touchIds: ts.map((t) => String(t.id)) });
    if (!ts.length) { unattributed.value += amount; unattributed.dealIds.push(String(deal.id)); continue; }
    credit(models.first, ts[0].program, amount, deal, ts[0]);
    credit(models.last, ts[ts.length - 1].program, amount, deal, ts[ts.length - 1]);
    for (const [t, w] of wShapedWeights(deal, ts)) credit(models.w, t.program, amount * w, deal, t);
  }
  for (const m of MODELS) sortIds(models[m]);
  return {
    won: { value: won.reduce((s, d) => s + (Number(d.amount) || 0), 0), dealIds: won.map((d) => String(d.id)).sort() },
    unattributed,
    models,
    perDeal,
  };
}
