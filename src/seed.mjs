// Seed the generated demo data into a HubSpot developer test portal you name with --portal, and only there.
// Every record carries zz_demo_aa_key (its generated key): that tag is how a resumed run finds
// what already exists and how cleanup finds what to remove. Nothing without the tag is touched.
import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { createClient } from './hubspot.mjs';
import { generate, PREFIX } from './generate.mjs';

export const KEY = 'zz_demo_aa_key';
const TYPES = ['companies', 'contacts', 'deals'];
const GROUP = { companies: 'companyinformation', contacts: 'contactinformation', deals: 'dealinformation' };
const PROPERTIES = [
  ...TYPES.map((t) => [t, { name: KEY, label: 'zz-demo- attribution seed key', type: 'string', fieldType: 'text', groupName: GROUP[t] }]),
  ['deals', { name: 'zz_demo_aa_stage_history', label: 'zz-demo- seeded stage history (JSON)', type: 'string', fieldType: 'textarea', groupName: GROUP.deals }],
  ['deals', { name: 'zz_demo_aa_created_at', label: 'zz-demo- seeded create date', type: 'datetime', fieldType: 'date', groupName: GROUP.deals }],
];
const NAME_PROP = { companies: 'name', contacts: 'firstname', deals: 'dealname' };
const BATCH = 100;
const defaultState = (portal) => new URL(`../out/seed-state-${portal}.json`, import.meta.url).pathname;

const chunks = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

export async function guard(client, portal) {
  if (!/^\d+$/.test(String(portal ?? ''))) throw new Error('Name the developer test portal to write to: seed --portal <portal id>. Nothing was written.');
  const a = await client.get('/account-info/v3/details');
  if (String(a.portalId) !== String(portal)) throw new Error(`Refusing: this token belongs to portal ${a.portalId}. You named portal ${portal}. Nothing was written.`);
  if (a.accountType !== 'DEVELOPER_TEST') throw new Error(`Refusing: portal ${a.portalId} is a ${a.accountType} account, not DEVELOPER_TEST. Nothing was written.`);
}

// Generated records in HubSpot's create shape, keyed by their generated id.
export function records(data = generate()) {
  return {
    companies: data.companies.map((c) => ({ key: c.id, properties: { name: c.name, domain: c.domain, [KEY]: c.id } })),
    contacts: data.contacts.map((c) => ({ key: c.id, companyKey: c.companyId, properties: { email: c.email, firstname: c.firstname, lastname: c.lastname, jobtitle: c.role, [KEY]: c.id } })),
    deals: data.deals.map((d) => ({
      key: d.id, companyKey: d.companyId,
      properties: {
        dealname: d.name, amount: String(d.amount), pipeline: 'default', dealstage: d.stage, [KEY]: d.id,
        zz_demo_aa_stage_history: JSON.stringify(d.stageHistory), zz_demo_aa_created_at: d.createdAt,
        ...(d.closedAt ? { closedate: d.closedAt } : {}),
      },
    })),
  };
}

async function tagged(client, type) {
  const out = [];
  let after;
  do {
    const page = await client.post(`/crm/v3/objects/${type}/search`, {
      filterGroups: [{ filters: [{ propertyName: KEY, operator: 'HAS_PROPERTY' }] }], properties: [KEY, NAME_PROP[type], 'email'], limit: 100, ...(after ? { after } : {}),
    });
    out.push(...(page.results ?? []));
    after = page.paging?.next?.after;
  } while (after);
  return out;
}

const loadState = (path, portal) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { portalId: String(portal), ids: { companies: {}, contacts: {}, deals: {} } });
function saveState(path, state) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(state, null, 1) + '\n');
}

export async function seed(client, { portal, statePath = defaultState(portal), log = process.stdout, data } = {}) {
  await guard(client, portal);
  for (const [type, body] of PROPERTIES) await client.request('POST', `/crm/v3/properties/${type}`, { body, allow: [409] });
  const state = loadState(statePath, portal);
  const recs = records(data);
  const created = { companies: 0, contacts: 0, deals: 0 };
  for (const type of TYPES) {
    // What exists: the state file, plus a search by tag, so a lost state file never duplicates.
    for (const r of await tagged(client, type)) state.ids[type][r.properties[KEY]] = String(r.id);
    const missing = recs[type].filter((r) => !state.ids[type][r.key]);
    for (const batch of chunks(missing, BATCH)) {
      let res;
      try {
        res = await client.post(`/crm/v3/objects/${type}/batch/create`, { inputs: batch.map((r) => ({ properties: r.properties })) });
      } catch (err) {
        // Seen live: with the state file gone, HubSpot search can lag records created seconds
        // earlier, and the create then conflicts on a unique email. Nothing was duplicated.
        if (err.status === 409) throw new Error(`HubSpot says some ${type} already exist (409), but its search has not indexed them yet, usually because they were created moments ago and the state file is gone. Nothing was duplicated. Wait a minute and run seed again.`);
        throw err;
      }
      for (const r of res.results ?? []) state.ids[type][r.properties[KEY]] = String(r.id);
      created[type] += res.results?.length ?? 0;
      saveState(statePath, state);
      log.write(`${type}: created ${created[type]} of ${missing.length} missing\n`);
    }
  }
  // Associations are idempotent: re-applying one that exists changes nothing.
  for (const [from, list] of [['contacts', recs.contacts], ['deals', recs.deals]]) {
    const pairs = list.map((r) => ({ from: { id: state.ids[from][r.key] }, to: { id: state.ids.companies[r.companyKey] } }));
    for (const batch of chunks(pairs, BATCH)) await client.post(`/crm/v4/associations/${from}/companies/batch/associate/default`, { inputs: batch });
  }
  saveState(statePath, state);
  const total = Object.fromEntries(TYPES.map((t) => [t, Object.keys(state.ids[t]).length]));
  log.write(`Seeded portal ${portal}: ${total.companies} companies, ${total.contacts} contacts, ${total.deals} deals (created this run: ${created.companies}, ${created.contacts}, ${created.deals}).\n`);
  return { created, total };
}

const isMine = (type, r) => {
  const p = r.properties ?? {};
  return Boolean(p[KEY]) && (String(p[NAME_PROP[type]] ?? '').startsWith(PREFIX) || String(p.email ?? '').includes(`@${PREFIX}`));
};

export async function cleanup(client, { portal, statePath = defaultState(portal), log = process.stdout } = {}) {
  await guard(client, portal);
  const archived = { companies: 0, contacts: 0, deals: 0 };
  for (const type of ['deals', 'contacts', 'companies']) {
    let found;
    try { found = await tagged(client, type); } catch (err) { if (err.status === 400) continue; throw err; }
    const ids = found.filter((r) => isMine(type, r)).map((r) => String(r.id));
    for (const batch of chunks(ids, BATCH)) await client.post(`/crm/v3/objects/${type}/batch/archive`, { inputs: batch.map((id) => ({ id })) });
    archived[type] = ids.length;
  }
  for (const [type, body] of PROPERTIES) await client.request('DELETE', `/crm/v3/properties/${type}/${body.name}`, { allow: [404] });
  if (existsSync(statePath)) unlinkSync(statePath);
  log.write(`Cleaned portal ${portal}: archived ${archived.companies} companies, ${archived.contacts} contacts, ${archived.deals} deals carrying ${KEY}, and removed the seed's ${PROPERTIES.length} properties.\n`);
  return { archived };
}

export async function seedCommand(flags, { env, stdout, fetch }) {
  const client = createClient({ token: env[flags.tokenEnv ?? 'HUBSPOT_TOKEN'], fetch, minGapMs: 150 });
  if (flags.cleanup) await cleanup(client, { portal: flags.portal, log: stdout });
  else await seed(client, { portal: flags.portal, log: stdout });
  return 0;
}
