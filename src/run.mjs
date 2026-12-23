// The live run: read the portal, pick a touch source, analyze, report.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createClient } from './hubspot.mjs';
import { readPortal } from './read.mjs';
import { readTouchFile } from './touches/file.mjs';
import { canReadEvents, readEventTouches } from './touches/hubspot-events.mjs';
import { analyze, dataAt } from './analyze.mjs';
import { output } from './cli.mjs';
import { buildBrief } from './brief.mjs';

export const EVENTS_SCOPE = 'crm.objects.marketing_events.read';

export async function runLive(flags, { env, stdout, fetch, now = new Date().toISOString() }) {
  const tokenEnv = flags.tokenEnv ?? 'HUBSPOT_TOKEN';
  const client = createClient({ token: env[tokenEnv], fetch, minGapMs: 110 });
  let data = await readPortal(client, { now });

  if (flags.touches) {
    data.touches = readTouchFile(readFileSync(flags.touches, 'utf8'), { contacts: data.contacts, name: flags.touches });
    data.source.touches = { kind: 'file', path: flags.touches };
  } else if (await canReadEvents(client)) {
    data.touches = await readEventTouches(client, data.contacts);
    data.source.touches = { kind: 'marketing-events' };
  } else {
    throw new Error(`No touch source. This token cannot read HubSpot marketing events (it needs the ${EVENTS_SCOPE} scope), so pass a touch export with --touches <file.csv|file.json>. The schema is in the README, "Touch file".`);
  }

  // Pinned: rebuild the portal and touches as they stood then, so the same command gives the same numbers.
  if (flags.asOf) data = { ...dataAt(data, flags.asOf), source: { ...data.source, pinned: true } };

  const prior = flags.state && existsSync(flags.state) ? JSON.parse(readFileSync(flags.state, 'utf8')) : {};
  const analysis = analyze(data, { internalDomains: flags.internalDomains ?? [], previousAt: prior.lastAsOf ?? null });
  stdout.write(output(analysis, flags));
  // The state file doubles as the local activation record: how many runs,
  // since when, and whether the last one produced a recommendation.
  if (flags.state) {
    const state = { lastAsOf: analysis.asOf, runs: (prior.runs ?? 0) + 1, firstRunAt: prior.firstRunAt ?? analysis.asOf, lastRecommendation: buildBrief(analysis).recommendation };
    writeFileSync(flags.state, JSON.stringify(state, null, 2) + '\n');
  }
  return 0;
}
