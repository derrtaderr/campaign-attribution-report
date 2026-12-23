// Drop touches that are not a real person engaging, each with a stated reason. A touch is
// dropped by the first rule that matches, in REASONS order.
export const REASONS = ['orphan', 'internal', 'bot', 'auto-reply', 'duplicate'];
export const BOT_SECONDS = 10;

const domainOf = (email) => String(email ?? '').toLowerCase().split('@')[1] ?? '';
const isInternal = (email, domains) => {
  const d = domainOf(email);
  return domains.some((x) => d === x || d.endsWith(`.${x}`));
};

function reasonFor(touch, contact, internalDomains, seen) {
  if (!contact || !contact.companyId) return 'orphan';
  if (isInternal(contact.email, internalDomains)) return 'internal';
  if (touch.botFlag) return 'bot';
  if (touch.type === 'email' && touch.sentAt) {
    const gap = (Date.parse(touch.at) - Date.parse(touch.sentAt)) / 1000;
    if (gap >= 0 && gap < BOT_SECONDS) return 'bot';
  }
  if (touch.autoReply) return 'auto-reply';
  if (seen.has(dupKey(touch))) return 'duplicate';
  return null;
}

const dupKey = (t) => [t.contactId, t.program, t.type, Date.parse(t.at)].join('|');

export function filterTouches(touches, { contacts, internalDomains = [] }) {
  const byId = new Map(contacts.map((c) => [String(c.id), c]));
  const domains = internalDomains.map((d) => d.toLowerCase());
  const seen = new Set();
  const kept = [];
  const dropped = [];
  for (const touch of touches) {
    const reason = reasonFor(touch, byId.get(String(touch.contactId)), domains, seen);
    if (reason) { dropped.push({ touch, reason }); continue; }
    seen.add(dupKey(touch));
    kept.push(touch);
  }
  const byReason = {};
  for (const d of dropped) byReason[d.reason] = (byReason[d.reason] ?? 0) + 1;
  return { kept, dropped, counts: { total: touches.length, kept: kept.length, dropped: dropped.length, byReason } };
}
