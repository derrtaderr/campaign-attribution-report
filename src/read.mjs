// The live HubSpot read: deals (with dealstage history and company associations), the pipelines,
// the companies on those deals, their contacts. Account-centric: it starts from deals, so a
// portal's unrelated records are never read.
export const DEAL_PROPERTIES = ['dealname', 'amount', 'amount_in_home_currency', 'dealstage', 'pipeline', 'createdate', 'closedate', 'zz_demo_aa_stage_history', 'zz_demo_aa_created_at'];
// HubSpot caps a page at 50 records when property history is requested.
const HISTORY_PAGE = '50';
const BATCH = 100;

// The deal amount in the portal's company currency when HubSpot has converted it, else the raw amount.
const homeAmount = (p) => Number(p.amount_in_home_currency ?? p.amount) || 0;
const chunks = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const iso = (v) => (v ? new Date(Number.isNaN(Number(v)) ? v : Number(v)).toISOString() : null);

export function stagesFrom(pipelines) {
  return pipelines.flatMap((p) => p.stages.map((s) => {
    const closed = String(s.metadata?.isClosed) === 'true';
    const won = closed && Number(s.metadata?.probability) === 1;
    return { id: s.id, label: s.label, order: Number(s.displayOrder), kind: won ? 'won' : closed ? 'lost' : 'open', pipeline: p.id };
  }));
}

// A seeded deal carries its generated history in zz_demo_aa_stage_history, because HubSpot does
// not let an API client backdate dealstage history. Every other deal uses HubSpot's own history.
function historyOf(r) {
  const seeded = r.properties?.zz_demo_aa_stage_history;
  if (seeded) {
    const list = JSON.parse(seeded);
    return { source: 'seeded', history: list.map((h) => ({ stage: h.stage, at: iso(h.at) })), createdAt: iso(r.properties.zz_demo_aa_created_at) ?? iso(r.properties.createdate) };
  }
  const versions = (r.propertiesWithHistory?.dealstage ?? []).map((v) => ({ stage: v.value, at: iso(v.timestamp) })).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return { source: 'hubspot', history: versions, createdAt: iso(r.properties?.createdate) ?? versions[0]?.at ?? null };
}

export async function readPortal(client, { now = new Date().toISOString() } = {}) {
  const account = await client.get('/account-info/v3/details');
  const stages = stagesFrom((await client.get('/crm/v3/pipelines/deals')).results ?? []);
  const kind = new Map(stages.map((s) => [s.id, s.kind]));
  const raw = await client.listAll('/crm/v3/objects/deals', {
    limit: HISTORY_PAGE, properties: DEAL_PROPERTIES.join(','), propertiesWithHistory: 'dealstage', associations: 'companies',
  });

  const deals = [];
  const skippedDeals = [];
  const noCompany = [];
  const sources = new Set();
  for (const r of raw) {
    const companyId = r.associations?.companies?.results?.[0]?.id;
    if (!companyId) {
      skippedDeals.push(String(r.id));
      noCompany.push({ id: String(r.id), amount: homeAmount(r.properties ?? {}), won: kind.get(r.properties?.dealstage) === 'won' });
      continue;
    }
    const h = historyOf(r);
    sources.add(h.source);
    const stage = r.properties.dealstage;
    const closed = kind.get(stage) === 'won' || kind.get(stage) === 'lost';
    const lastAt = h.history.at(-1)?.at ?? null;
    deals.push({
      id: String(r.id), companyId: String(companyId), name: r.properties.dealname, amount: homeAmount(r.properties), stage,
      createdAt: h.createdAt, closedAt: closed ? (h.source === 'seeded' ? lastAt : iso(r.properties.closedate) ?? lastAt) : null,
      stageHistory: h.history, historySource: h.source,
    });
  }

  const companyIds = [...new Set(deals.map((d) => d.companyId))];
  const companies = [];
  const contactCompany = new Map();
  for (const ids of chunks(companyIds, BATCH)) {
    const res = await client.post('/crm/v3/objects/companies/batch/read', { inputs: ids.map((id) => ({ id })), properties: ['name', 'domain'] });
    for (const c of res.results ?? []) companies.push({ id: String(c.id), name: c.properties.name, domain: c.properties.domain });
    const assoc = await client.post('/crm/v4/associations/companies/contacts/batch/read', { inputs: ids.map((id) => ({ id })) });
    for (const a of assoc.results ?? []) {
      // A contact on two accounts counts toward the first one read.
      for (const t of a.to ?? []) if (!contactCompany.has(String(t.toObjectId))) contactCompany.set(String(t.toObjectId), String(a.from.id));
    }
  }
  const contacts = [];
  for (const ids of chunks([...contactCompany.keys()], BATCH)) {
    const res = await client.post('/crm/v3/objects/contacts/batch/read', { inputs: ids.map((id) => ({ id })), properties: ['email', 'firstname', 'lastname', 'jobtitle'] });
    for (const c of res.results ?? []) contacts.push({ id: String(c.id), companyId: contactCompany.get(String(c.id)), email: c.properties.email ?? null, role: c.properties.jobtitle ?? null });
  }
  const byId = (a, b) => a.id.localeCompare(b.id, 'en', { numeric: true });
  return {
    source: { kind: 'hubspot', portalId: String(account.portalId), history: sources.size > 1 ? 'mixed' : [...sources][0] ?? 'hubspot', skippedDeals, noCompany },
    asOf: new Date(now).toISOString(),
    stages,
    companies: companies.sort(byId),
    contacts: contacts.sort(byId),
    deals: deals.sort(byId),
    touches: [],
  };
}
