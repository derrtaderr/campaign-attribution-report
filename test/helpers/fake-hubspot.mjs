// A fake fetch that answers HubSpot API paths from a route table, recording every request.
// Routes: { 'GET /crm/v3/objects/deals': (url, body) => ({ status, json }) | json }.
export function fakeFetch(routes) {
  const calls = [];
  async function fetch(url, init = {}) {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: u.pathname, search: u.search, body, auth: init.headers?.get?.('authorization') });
    const key = `${method} ${u.pathname}`;
    const route = routes[key] ?? Object.entries(routes).find(([k]) => k.endsWith('*') && key.startsWith(k.slice(0, -1)))?.[1];
    if (!route) return new Response(JSON.stringify({ message: `no route ${key}` }), { status: 404 });
    let r = typeof route === 'function' ? route(u, body) : route;
    if (!r || typeof r.status !== 'number') r = { status: 200, json: r };
    return new Response(r.json === undefined ? '' : JSON.stringify(r.json), { status: r.status, headers: r.headers ?? {} });
  }
  return { fetch, calls };
}
