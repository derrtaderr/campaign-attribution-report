// A small HubSpot REST client. The token lives only in the Authorization header; error messages
// are built from status codes and paths, and any echo of the token is scrubbed.
export const API_BASE = 'https://api.hubapi.com';
const MAX_RETRIES = 5;
const MAX_WAIT_SECONDS = 60;

export class HubSpotError extends Error {
  constructor(message, status = null) {
    super(message);
    this.name = 'HubSpotError';
    this.status = status;
  }
}

function errorFor(status, method, path) {
  const where = `${method} ${path}`;
  if (status === 401) return new HubSpotError(`HubSpot rejected the token (401) on ${where}. Check that HUBSPOT_TOKEN holds a current private app token for this portal.`, 401);
  if (status === 403) return new HubSpotError(`HubSpot refused ${where} (403): the token is missing a scope this call needs.`, 403);
  if (status === 429) return new HubSpotError(`HubSpot kept rate limiting ${where} (429) after ${MAX_RETRIES} retries. Try again in a few minutes.`, 429);
  return new HubSpotError(`HubSpot ${where} failed with status ${status}.`, status);
}

export function createClient({ token, fetch = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), baseUrl = API_BASE, minGapMs = 0 }) {
  if (!token) throw new HubSpotError('No HubSpot token. Set HUBSPOT_TOKEN (or the variable named by --token-env) to a private app token.');
  let last = 0;

  async function request(method, path, { params = {}, body, allow = [] } = {}) {
    const url = new URL(path, baseUrl);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, v);
    const headers = new Headers({ authorization: `Bearer ${token}`, accept: 'application/json' });
    if (body !== undefined) headers.set('content-type', 'application/json');
    for (let attempt = 0; ; attempt++) {
      // A floor between calls keeps bulk writes well under HubSpot's burst limit.
      const wait = last + minGapMs - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      let res;
      try {
        res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      } catch {
        if (attempt < MAX_RETRIES) { await sleep(1000 * 2 ** attempt); continue; }
        throw new HubSpotError(`Could not reach HubSpot for ${method} ${path}. Check the network connection.`);
      }
      // An allowed failure status comes back as { status } so the caller can branch on it.
      if (!res.ok && allow.includes(res.status)) return { status: res.status };
      if (res.ok) {
        const text = await res.text();
        if (!text) return {};
        try { return JSON.parse(text.split(token).join('[token]')); } catch { throw new HubSpotError(`HubSpot's response to ${method} ${path} was not JSON.`, res.status); }
      }
      if ((res.status === 429 || res.status >= 500) && attempt < MAX_RETRIES) {
        const after = Number(res.headers.get('retry-after'));
        if (after > MAX_WAIT_SECONDS) throw new HubSpotError(`HubSpot rate limited ${path} for ${after} seconds. Try again later.`, res.status);
        await sleep(after > 0 ? after * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      throw errorFor(res.status, method, path);
    }
  }

  const get = (path, params) => request('GET', path, { params });
  const post = (path, body, opts = {}) => request('POST', path, { ...opts, body });

  async function listAll(path, params = {}) {
    const out = [];
    let after;
    do {
      const page = await get(path, { limit: '100', ...params, after });
      out.push(...(page.results ?? []));
      after = page.paging?.next?.after;
    } while (after);
    return out;
  }

  return { request, get, post, listAll };
}
