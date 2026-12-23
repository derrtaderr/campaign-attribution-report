// The touch export adapter: a CSV or JSON file of marketing touches, the shape teams export from
// a campaign influence report or a marketing automation tool. Schema in README, "Touch file".
export const TOUCH_COLUMNS = ['touch_id', 'contact_id', 'contact_email', 'type', 'program', 'occurred_at', 'sent_at', 'bot_flag', 'auto_reply'];
export const REQUIRED = ['touch_id', 'type', 'program', 'occurred_at'];
export const TYPES = ['webinar', 'event', 'paid', 'content', 'email', 'abm', 'web'];

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// Timestamps must be ISO 8601 with a timezone (Z or an offset): a bare local time would be read in
// whatever timezone the machine runs in. Dates before 2000 or after 2100 are not plausible touches.
const ISO_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i;
function timestamp(value, field, line) {
  const v = String(value ?? '').trim();
  if (!ISO_TZ.test(v)) throw new Error(`${line}: ${field} "${value}" is not an ISO timestamp with a timezone. Write it like 2026-03-01T10:00:00Z or 2026-03-01T10:00:00-08:00.`);
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw new Error(`${line}: ${field} "${value}" is not a valid date.`);
  const year = new Date(t).getUTCFullYear();
  if (year < 2000 || year > 2100) throw new Error(`${line}: ${field} "${value}" is ${year < 2000 ? 'before 2000' : 'after 2100'}, which is not a plausible touch.`);
  return new Date(t).toISOString();
}

const truthy = (v) => v === true || /^(true|1|yes)$/i.test(String(v ?? '').trim());

function records(text, name) {
  if (/\.json$/i.test(name)) {
    const j = JSON.parse(text);
    const list = Array.isArray(j) ? j : j.touches;
    if (!Array.isArray(list)) throw new Error(`${name}: a JSON touch file is an array of touches, or { "touches": [...] }.`);
    return { columns: [...new Set(list.flatMap((r) => Object.keys(r)))], rows: list, firstLine: 1 };
  }
  const [header = [], ...body] = parseCsv(text);
  const columns = header.map((h) => h.trim());
  const rows = body.filter((r) => r.some((x) => x !== '')).map((r) => {
    const row = Object.fromEntries(columns.map((c, k) => [c, r[k] ?? '']));
    // A short row: name the fields it does not reach, rather than failing on one of them.
    if (r.length < columns.length) Object.defineProperty(row, 'missing', { value: columns.slice(r.length) });
    return row;
  });
  return { columns, rows, firstLine: 2 };
}

export function readTouchFile(text, { contacts, name }) {
  const { columns, rows, firstLine } = records(text, name);
  const missing = REQUIRED.filter((c) => !columns.includes(c));
  if (!columns.includes('contact_id') && !columns.includes('contact_email')) missing.push('contact_id or contact_email');
  if (missing.length) throw new Error(`${name}: missing column ${missing.join(', ')}. The touch file needs ${REQUIRED.join(', ')} and contact_id or contact_email.`);
  const byId = new Map(contacts.map((c) => [String(c.id), c]));
  const byEmail = new Map(contacts.filter((c) => c.email).map((c) => [c.email.toLowerCase(), c]));
  const seenIds = new Map();
  return rows.map((r, k) => {
    const line = `${name} line ${firstLine + k}`;
    if (r.missing) throw new Error(`${line}: the row is short, missing ${r.missing.join(', ')}.`);
    const id = String(r.touch_id ?? '').trim();
    if (!id) throw new Error(`${line}: touch_id is empty.`);
    if (seenIds.has(id)) throw new Error(`${name}: touch_id "${id}" appears on line ${seenIds.get(id)} and line ${firstLine + k}. Each touch needs its own id.`);
    seenIds.set(id, firstLine + k);
    if (!String(r.program ?? '').trim()) throw new Error(`${line}: program is empty.`);
    const type = String(r.type ?? '').trim().toLowerCase();
    if (!TYPES.includes(type)) throw new Error(`${line}: type "${r.type}" is not one of ${TYPES.join(', ')}.`);
    const at = timestamp(r.occurred_at, 'occurred_at', line);
    const sentAt = r.sent_at ? timestamp(r.sent_at, 'sent_at', line) : null;
    const contact = byId.get(String(r.contact_id ?? '').trim()) ?? byEmail.get(String(r.contact_email ?? '').trim().toLowerCase());
    const t = { id, contactId: contact ? String(contact.id) : null, type, program: String(r.program), at };
    if (sentAt !== null) t.sentAt = sentAt;
    t.botFlag = truthy(r.bot_flag);
    t.autoReply = truthy(r.auto_reply);
    return t;
  });
}

const cell = (v) => {
  const s = v === undefined || v === null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// withIds false writes contact_email only: for a file whose contact ids belong to another system.
export function toCsv(touches, contacts, { withIds = true } = {}) {
  const email = new Map(contacts.map((c) => [String(c.id), c.email]));
  const lines = touches.map((t) => [
    t.id, withIds ? t.contactId : '', email.get(String(t.contactId)) ?? '', t.type, t.program, t.at, t.sentAt ?? '', t.botFlag ? 'true' : '', t.autoReply ? 'true' : '',
  ].map(cell).join(','));
  return [TOUCH_COLUMNS.join(','), ...lines].join('\n') + '\n';
}
