// HubSpot marketing events as touches: each contact's event attendance becomes a webinar or event
// touch. Only ATTENDED counts: a registration is intent, not engagement, and counting it would credit
// one event twice for everyone who registered and then came; a no-show did not engage at all. Built against HubSpot's published marketing events v3
// shapes and tested on fixtures in that shape; used only when the token has
// crm.objects.marketing_events.read.
const EVENTS = '/marketing/v3/marketing-events';
const COUNTED = new Set(['ATTENDED']);

export async function canReadEvents(client) {
  const r = await client.request('GET', EVENTS, { params: { limit: '1' }, allow: [403] });
  return r.status !== 403;
}

const iso = (v) => new Date(typeof v === 'number' || /^\d+$/.test(String(v)) ? Number(v) : v).toISOString();

export async function readEventTouches(client, contacts) {
  const events = await client.listAll(EVENTS);
  const typeOf = new Map(events.map((e) => [String(e.objectId), /webinar/i.test(e.eventType ?? '') ? 'webinar' : 'event']));
  const touches = [];
  for (const c of contacts) {
    const rows = await client.listAll(`${EVENTS}/participations/contacts/${encodeURIComponent(c.id)}/breakdown`);
    for (const p of rows) {
      if (!COUNTED.has(p.properties?.attendanceState)) continue;
      const ev = p.associations?.marketingEvent ?? {};
      touches.push({
        id: `mev-${p.id}`, contactId: String(c.id), type: typeOf.get(String(ev.marketingEventId)) ?? 'event', program: ev.name,
        at: iso(p.properties.occurredAt ?? p.createdAt), botFlag: false, autoReply: false,
      });
    }
  }
  return touches;
}
