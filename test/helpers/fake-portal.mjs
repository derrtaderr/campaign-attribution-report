// A stateful in-memory HubSpot portal for seed tests: properties, batch create and archive,
// HAS_PROPERTY search, default associations. Only the calls the seed makes.
export function fakePortal({ portalId = 12345678, accountType = 'DEVELOPER_TEST', records = {}, failCreate = null } = {}) {
  const props = { companies: new Set(['name', 'domain']), contacts: new Set(['email']), deals: new Set(['dealname']) };
  const store = { companies: [], contacts: [], deals: [], ...structuredClone(records) };
  const assoc = [];
  const calls = [];
  let nextId = 1000;
  let creates = 0;
  const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });

  async function fetch(url, init = {}) {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    const p = u.pathname;
    calls.push({ method, path: p, body });
    let m;
    if (p === '/account-info/v3/details') return json(200, { portalId, accountType });
    if (method === 'POST' && (m = p.match(/^\/crm\/v3\/properties\/(\w+)$/))) {
      if (props[m[1]].has(body.name)) return json(409, { message: 'exists' });
      props[m[1]].add(body.name);
      return json(201, body);
    }
    if (method === 'DELETE' && (m = p.match(/^\/crm\/v3\/properties\/(\w+)\/(\w+)$/))) {
      if (!props[m[1]].delete(m[2])) return json(404, {});
      return json(204);
    }
    if (method === 'POST' && (m = p.match(/^\/crm\/v3\/objects\/(\w+)\/search$/))) {
      const f = body.filterGroups[0].filters[0];
      if (!props[m[1]].has(f.propertyName)) return json(400, { message: 'no such property' });
      const hits = store[m[1]].filter((r) => !r.archived && r.properties[f.propertyName]);
      const start = Number(body.after ?? 0);
      const page = hits.slice(start, start + body.limit);
      return json(200, { total: hits.length, results: page.map((r) => ({ id: r.id, properties: r.properties })), ...(start + body.limit < hits.length ? { paging: { next: { after: String(start + body.limit) } } } : {}) });
    }
    if (method === 'POST' && (m = p.match(/^\/crm\/v3\/objects\/(\w+)\/batch\/create$/))) {
      creates++;
      const failed = failCreate && failCreate(m[1], creates);
      if (failed) return json(typeof failed === 'number' ? failed : 400, { message: 'injected failure' });
      for (const i of body.inputs) for (const k of Object.keys(i.properties)) if (!props[m[1]].has(k) && !['firstname', 'lastname', 'jobtitle', 'amount', 'pipeline', 'dealstage', 'closedate'].includes(k)) return json(400, { message: `unknown property ${k}` });
      const made = body.inputs.map((i) => ({ id: String(nextId++), properties: { ...i.properties } }));
      store[m[1]].push(...made);
      return json(201, { status: 'COMPLETE', results: made });
    }
    if (method === 'POST' && (m = p.match(/^\/crm\/v3\/objects\/(\w+)\/batch\/archive$/))) {
      for (const { id } of body.inputs) { const r = store[m[1]].find((x) => x.id === String(id)); if (r) r.archived = true; }
      return json(204);
    }
    if (method === 'POST' && (m = p.match(/^\/crm\/v4\/associations\/(\w+)\/(\w+)\/batch\/associate\/default$/))) {
      for (const i of body.inputs) assoc.push([m[1], String(i.from.id), m[2], String(i.to.id)]);
      return json(200, { status: 'COMPLETE', results: [] });
    }
    return json(404, { message: `no route ${method} ${p}` });
  }

  const live = (type) => store[type].filter((r) => !r.archived);
  return { fetch, calls, store, props, assoc, live, writes: () => calls.filter((c) => c.method !== 'GET' && !c.path.endsWith('/search')) };
}
