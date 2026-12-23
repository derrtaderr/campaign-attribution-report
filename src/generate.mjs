// Deterministic enterprise demo data: the buyers of a digital asset management vendor. The same
// seed gives the same accounts, committees, deals and touches, for the offline demo fixture and
// for the portal seed. The data carries a planted pattern (see docs/SPEC.md, Seed) and planted
// noise for every touch filter.
import { rng } from './rng.mjs';

export const DEMO_SEED = 42;
export const AS_OF = '2026-12-01T00:00:00.000Z';
export const PREFIX = 'zz-demo-';
export const INTERNAL_DOMAIN = 'zz-demo-assetvault.example.com';
const DAY = 86400000;

// HubSpot's default deal pipeline, so seeded deals use the stage ids every portal already has.
export const STAGES = [
  { id: 'appointmentscheduled', label: 'Appointment scheduled', order: 0, kind: 'open' },
  { id: 'qualifiedtobuy', label: 'Qualified to buy', order: 1, kind: 'open' },
  { id: 'presentationscheduled', label: 'Presentation scheduled', order: 2, kind: 'open' },
  { id: 'decisionmakerboughtin', label: 'Decision maker bought in', order: 3, kind: 'open' },
  { id: 'contractsent', label: 'Contract sent', order: 4, kind: 'open' },
  { id: 'closedwon', label: 'Closed won', order: 5, kind: 'won' },
  { id: 'closedlost', label: 'Closed lost', order: 6, kind: 'lost' },
];
const OPEN = STAGES.filter((s) => s.kind === 'open').map((s) => s.id);

export const PROGRAMS = [
  { name: 'Webinar: Brand ops live', type: 'webinar' },
  { name: 'Digital Asset Summit 2026', type: 'event' },
  { name: 'LinkedIn paid: creative ops', type: 'paid' },
  { name: 'Paid search: DAM software', type: 'paid' },
  { name: 'Guide: DAM buyer checklist', type: 'content' },
  { name: 'ABM: global retail brands', type: 'abm' },
  { name: 'Nurture: asset reuse emails', type: 'email' },
  { name: 'Web: pricing page', type: 'web' },
];
const P = Object.fromEntries(PROGRAMS.map((p) => [p.type === 'paid' ? p.name.split(':')[0] : p.type, p]));
const [WEBINAR, EVENT, LINKEDIN, SEARCH, CONTENT, ABM, NURTURE, PRICING] = PROGRAMS;
void P;

const NAMES = [
  ['Northwind Apparel', 'retail'], ['Larkspur Beauty', 'brand'], ['Copperline Media', 'media'], ['Bluefin Agency', 'agency'],
  ['Harborview Foods', 'brand'], ['Quillstone Publishing', 'media'], ['Redfern Outdoor', 'retail'], ['Sablewood Studios', 'agency'],
  ['Tidepool Cosmetics', 'brand'], ['Brightmoor Home', 'retail'], ['Ironclad Sports', 'brand'], ['Meridian Broadcast', 'media'],
  ['Foxglove Creative', 'agency'], ['Kestrel Footwear', 'retail'], ['Lumen Beverages', 'brand'], ['Oakhurst Grocers', 'retail'],
  ['Pinecrest Toys', 'brand'], ['Riverstone Network', 'media'], ['Saffron Partners', 'agency'], ['Thistle Fashion', 'retail'],
  ['Upland Motors', 'brand'], ['Vantage Streaming', 'media'], ['Wildrose Hotels', 'brand'], ['Yarrow Design Co', 'agency'],
  ['Alderbank Pharmacy', 'retail'], ['Birchfield Pet', 'brand'], ['Cobalt Magazine Group', 'media'], ['Driftwood Interiors', 'retail'],
  ['Emberly Snacks', 'brand'], ['Galeforce Digital', 'agency'], ['Hollis Department Stores', 'retail'], ['Juniper Records', 'media'],
];
const ROLES = ['Marketing ops', 'Brand director', 'Creative director', 'IT architect', 'Procurement lead', 'VP marketing', 'Content manager', 'Digital asset librarian'];
const FIRST = ['Ana', 'Ben', 'Chloe', 'Dev', 'Elif', 'Femi', 'Grace', 'Hugo', 'Isla', 'Jonas', 'Kira', 'Leo', 'Maya', 'Nico', 'Omar', 'Priya', 'Quinn', 'Rosa', 'Sven', 'Tara'];
const LAST = ['Abara', 'Brandt', 'Castillo', 'Dubois', 'Eriksen', 'Fong', 'Garza', 'Haddad', 'Ito', 'Jensen', 'Kowalski', 'Lindqvist', 'Moreau', 'Nakamura', 'Okafor', 'Petrov'];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const iso = (t) => new Date(t).toISOString();

export function generate(seed = DEMO_SEED) {
  const r = rng(seed);
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  const chance = (p) => r() < p;
  const asOf = Date.parse(AS_OF);

  const companies = [];
  const contacts = [];
  const deals = [];
  const raw = [];
  const touch = (contact, program, t, extra = {}) => raw.push({ contactId: contact.id, type: program.type, program: program.name, at: Math.round(t / 1000) * 1000, ...extra });

  NAMES.forEach(([name, segment], i) => {
    const n = String(i + 1).padStart(2, '0');
    const domain = `${PREFIX}${slug(name)}.example.com`;
    const co = { id: `co-${n}`, name: `${PREFIX}${name}`, domain, segment };
    companies.push(co);

    const size = int(3, 8);
    const roles = [...ROLES].sort(() => r() - 0.5).slice(0, size);
    const committee = roles.map((role, k) => {
      const first = pick(FIRST);
      const last = pick(LAST);
      return { id: `ct-${n}-${k + 1}`, companyId: co.id, firstname: `${PREFIX}${first}`, lastname: last, email: `${slug(first)}.${slug(last)}${k + 1}@${domain}`, role };
    });
    // Three accounts carry a vendor employee on the record (an SE who registered for the webinar).
    if (i % 11 === 3) committee[committee.length - 1] = { id: `ct-${n}-${committee.length}`, companyId: co.id, firstname: `${PREFIX}Sam`, lastname: 'Vendor', email: `sam.vendor${i}@${INTERNAL_DOMAIN}`, role: 'Internal: solutions engineer' };
    contacts.push(...committee);
    const buyers = committee.filter((c) => !c.email.endsWith(INTERNAL_DOMAIN));
    const internal = committee.find((c) => c.email.endsWith(INTERNAL_DOMAIN));

    // The deal's path through the pipeline.
    const roll = r();
    const outcome = roll < 0.47 ? 'won' : roll < 0.67 ? 'lost' : 'open';
    const reach = outcome === 'won' ? OPEN.length - 1 : int(0, OPEN.length - 1);
    const gaps = Array.from({ length: reach + 1 }, () => int(25, 70) * DAY);
    const span = gaps.reduce((s, g) => s + g, 0);
    const created = asOf - span - int(5, 90) * DAY;
    const history = [{ stage: OPEN[0], at: created }];
    let t = created;
    for (let k = 1; k <= reach; k++) { t += gaps[k - 1]; history.push({ stage: OPEN[k], at: t }); }
    let closedAt = null;
    if (outcome !== 'open') { t += gaps[reach]; closedAt = t; history.push({ stage: outcome === 'won' ? 'closedwon' : 'closedlost', at: t }); }
    const amount = int(8, 80) * 5000;
    deals.push({ id: `dl-${n}`, companyId: co.id, name: `${PREFIX}${name.split(' ')[0]} DAM platform`, amount, stage: history.at(-1).stage, createdAt: iso(created), closedAt: closedAt && iso(closedAt), stageHistory: history.map((h) => ({ stage: h.stage, at: iso(h.at) })) });
    const end = closedAt ?? asOf;

    // Before the deal: how the account found us.
    const opener = r();
    touch(pick(buyers), opener < 0.6 ? SEARCH : opener < 0.8 ? CONTENT : LINKEDIN, created - int(20, 75) * DAY - int(0, 86399) * 1000);
    if (chance(0.6)) touch(pick(buyers), chance(0.5) ? CONTENT : LINKEDIN, created - int(2, 14) * DAY - int(0, 86399) * 1000);
    if (chance(0.3)) touch(pick(buyers), SEARCH, created - int(30, 60) * DAY);

    // Before each advance: webinars mid-cycle, ABM later on, paid search rarely.
    const advances = history.slice(1).filter((h) => h.stage !== 'closedlost');
    for (const [k, a] of advances.entries()) {
      if (chance(0.8)) touch(pick(buyers), WEBINAR, a.at - int(2, 12) * DAY - int(0, 86399) * 1000);
      if (k >= 1 && chance(0.45)) touch(pick(buyers), ABM, a.at - int(5, 25) * DAY);
      if (chance(0.02)) touch(pick(buyers), SEARCH, a.at - int(3, 20) * DAY);
    }
    if (chance(0.35)) touch(pick(buyers), EVENT, created + int(0, Math.max(1, Math.floor((end - created) / DAY))) * DAY);
    for (let k = int(0, 2); k > 0; k--) touch(pick(buyers), LINKEDIN, created + int(-30, Math.floor((end - created) / DAY)) * DAY);

    // Nurture email all the time: high presence everywhere, so its lift sits near 1.
    for (let s = created - 30 * DAY; s < end - 2 * DAY; s += int(9, 16) * DAY) {
      if (!chance(0.6)) continue;
      const sent = s;
      const who = pick(buyers);
      touch(who, NURTURE, sent + int(1, 48) * 3600000, { sentAt: iso(sent) });
      // A mail security scanner clicks every link seconds after delivery.
      if (chance(0.25)) touch(who, NURTURE, sent + int(2, 8) * 1000, { sentAt: iso(sent) });
    }
    // The pricing page right before signing.
    if (outcome === 'won' && chance(0.8)) touch(pick(buyers), PRICING, closedAt - int(1, 4) * DAY);
    if (outcome === 'open' && chance(0.3)) touch(pick(buyers), PRICING, end - int(3, 20) * DAY);
    // A scanner click on the renewal-terms email the day before close: last touch if unfiltered.
    if (closedAt && chance(0.5)) { const sent = closedAt - DAY / 2; touch(pick(buyers), NURTURE, sent + 4000, { sentAt: iso(sent) }); }
    if (chance(0.25)) touch(pick(buyers), NURTURE, created + int(10, 40) * DAY, { autoReply: true });
    if (chance(0.1)) touch(pick(buyers), LINKEDIN, created + int(5, 30) * DAY, { botFlag: true });
    if (internal) touch(internal, WEBINAR, created + int(5, 20) * DAY);
  });

  // Duplicate export rows: a handful of touches written twice.
  const dupes = raw.filter((t) => t.type === 'webinar' || t.type === 'content').filter(() => chance(0.12)).map((t) => ({ ...t }));
  const all = [...raw, ...dupes]
    .filter((t) => t.at < asOf)
    .sort((a, b) => a.at - b.at || a.contactId.localeCompare(b.contactId) || a.program.localeCompare(b.program))
    .map((t, k) => ({ id: `tc-${String(k + 1).padStart(4, '0')}`, ...t, at: iso(t.at) }));

  return {
    source: { kind: 'fixture', seed, note: 'Generated demo data, not a real portal.' },
    asOf: AS_OF,
    stages: STAGES,
    companies,
    contacts,
    deals,
    touches: all,
  };
}
