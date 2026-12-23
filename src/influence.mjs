// Influence by stage: how often each program touched the account in the window before a deal
// advanced a stage, against how often it touched an open deal's account in any such window.
export const WINDOW_DAYS = 30;
export const CHECKPOINT_DAYS = 7;
export const MIN_PRESENT = 5;
const DAY = 86400000;
const ms = (iso) => Date.parse(iso);

export function advancesOf(deal, stages) {
  const order = new Map(stages.map((s) => [s.id, s]));
  const hist = [...(deal.stageHistory ?? [])].sort((a, b) => ms(a.at) - ms(b.at));
  const out = [];
  for (let i = 1; i < hist.length; i++) {
    const prev = order.get(hist[i - 1].stage);
    const cur = order.get(hist[i].stage);
    if (!prev || !cur || cur.kind === 'lost' || cur.order <= prev.order) continue;
    out.push({ dealId: String(deal.id), from: hist[i - 1].stage, to: hist[i].stage, at: hist[i].at });
  }
  return out;
}

export function influence({ deals, contacts, touches, stages, asOf, windowDays = WINDOW_DAYS, minPresent = MIN_PRESENT }) {
  const win = windowDays * DAY;
  const companyOf = new Map(contacts.map((c) => [String(c.id), String(c.companyId)]));
  // Touches per company, so each window is a scan over one account's touches.
  const byCompany = new Map();
  for (const t of touches) {
    const co = companyOf.get(String(t.contactId));
    if (!co) continue;
    if (!byCompany.has(co)) byCompany.set(co, []);
    byCompany.get(co).push(t);
  }
  const inWindow = (co, end) => (byCompany.get(String(co)) ?? []).filter((t) => ms(t.at) > end - win && ms(t.at) <= end);
  const programs = [...new Set(touches.filter((t) => companyOf.has(String(t.contactId))).map((t) => t.program))].sort();
  const rows = Object.fromEntries(programs.map((p) => [p, {
    present: { count: 0, dealIds: [], touchIds: [] }, advances: 0, rate: 0,
    base: { count: 0, rate: 0, dealIds: [] }, lift: null, lowSample: true, byFrom: {},
  }]));
  const addId = (list, v) => { if (!list.includes(String(v))) list.push(String(v)); };

  const advances = deals.flatMap((d) => advancesOf(d, stages).map((a) => ({ ...a, companyId: d.companyId })));
  for (const a of advances) {
    const hits = inWindow(a.companyId, ms(a.at));
    for (const p of programs) {
      const row = rows[p];
      row.byFrom[a.from] ??= { present: 0, advances: 0 };
      row.byFrom[a.from].advances++;
      const mine = hits.filter((t) => t.program === p);
      if (!mine.length) continue;
      row.present.count++;
      row.byFrom[a.from].present++;
      addId(row.present.dealIds, a.dealId);
      for (const t of mine) addId(row.present.touchIds, t.id);
    }
  }

  let checkpoints = 0;
  const end = ms(asOf);
  for (const d of deals) {
    const stop = Math.min(d.closedAt ? ms(d.closedAt) : end, end);
    for (let t = ms(d.createdAt) + CHECKPOINT_DAYS * DAY; t <= stop; t += CHECKPOINT_DAYS * DAY) {
      checkpoints++;
      const seen = new Set(inWindow(d.companyId, t).map((x) => x.program));
      for (const p of seen) { rows[p].base.count++; addId(rows[p].base.dealIds, d.id); }
    }
  }

  for (const p of programs) {
    const row = rows[p];
    row.advances = advances.length;
    row.rate = advances.length ? row.present.count / advances.length : 0;
    row.base.rate = checkpoints ? row.base.count / checkpoints : 0;
    row.lift = row.base.rate ? row.rate / row.base.rate : null;
    row.lowSample = row.present.count < minPresent || !row.base.rate;
    row.present.dealIds.sort();
    row.present.touchIds.sort();
    row.base.dealIds.sort();
  }
  return { windowDays, advanceDealIds: [...new Set(advances.map((a) => a.dealId))].sort(), advances: advances.map(({ companyId, ...a }) => a), checkpoints, programs: rows };
}
