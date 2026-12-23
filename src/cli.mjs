// Command line: demo (offline fixture), run (live HubSpot read), seed (developer test portal).
import { readFileSync } from 'node:fs';
import { analyze } from './analyze.mjs';
import { renderReport } from './render.mjs';
import { buildBrief, briefJson, renderEvidence } from './brief.mjs';
import { INTERNAL_DOMAIN } from './generate.mjs';

export const USAGE = `Usage: campaign-attribution-report <command> [options]

Commands
  demo                 Run on the committed offline fixture. No token, no network.
  run                  Read a HubSpot portal and a touch source, then report.
  seed --portal <id>   Write zz-demo- data to your own HubSpot developer test portal.
  seed --portal <id> --cleanup
                       Archive only the records this seed created, and its properties.
  help                 Show this help.

Options
  --json                   Print JSON instead of markdown.
  --evidence               Print the record IDs behind every number in the brief.
  --touches <file>         run: a touch export (.csv or .json). Without it, run reads
                           HubSpot marketing event participations when the token can.
  --internal-domain <d>    Drop touches by contacts at this domain. Repeatable.
  --state <file>           run: compare against the last run recorded in this file,
                           then record this run. Without it: the last 7 days.
  --token-env <NAME>       Environment variable holding the token (default HUBSPOT_TOKEN).
  --as-of <YYYY-MM-DD>     run: report the portal as it stood at that date (UTC), so a
                           live run reproduces. Default: now.
`;

export function parseArgs(argv) {
  const [command = 'help', ...rest] = argv;
  const flags = { internalDomains: [] };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--json') flags.json = true;
    else if (a === '--evidence') flags.evidence = true;
    else if (a === '--cleanup') flags.cleanup = true;
    else if (a === '--portal') flags.portal = rest[++i];
    else if (a === '--touches') flags.touches = rest[++i];
    else if (a === '--internal-domain') flags.internalDomains.push(rest[++i]);
    else if (a === '--state') flags.state = rest[++i];
    else if (a === '--token-env') flags.tokenEnv = rest[++i];
    else if (a === '--as-of') {
      const v = rest[++i];
      const t = /^\d{4}-\d{2}-\d{2}(T.*Z)?$/.test(v ?? '') ? Date.parse(v) : NaN;
      if (Number.isNaN(t)) throw new UsageError(`--as-of takes a date like 2026-12-01 (UTC), got "${v}".`);
      flags.asOf = new Date(t).toISOString();
    }
    else throw new UsageError(`Unknown option ${a}.`);
  }
  return { command, flags };
}

export class UsageError extends Error {}

export function output(analysis, flags) {
  const brief = buildBrief(analysis);
  if (flags.json) {
    return JSON.stringify({
      asOf: analysis.asOf,
      source: analysis.source,
      touches: { total: analysis.filter.counts.total, kept: analysis.filter.counts.kept, dropped: analysis.filter.counts.dropped, byReason: analysis.filter.counts.byReason, dropped_ids: analysis.filter.dropped.map((d) => ({ touch: d.touch.id, contact: d.touch.contactId, reason: d.reason })) },
      won: analysis.attribution.won,
      unattributed: analysis.attribution.unattributed,
      models: analysis.attribution.models,
      influence: analysis.influence,
      changes: analysis.changes,
      brief: briefJson(brief),
    }, null, 2) + '\n';
  }
  if (flags.evidence) return renderEvidence(brief) + '\n';
  return renderReport(analysis) + '\n';
}

export function loadFixture() {
  return JSON.parse(readFileSync(new URL('../fixtures/demo.json', import.meta.url), 'utf8'));
}

export function demoOutput(flags = {}) {
  const analysis = analyze(loadFixture(), { internalDomains: [INTERNAL_DOMAIN, ...(flags.internalDomains ?? [])] });
  return output(analysis, flags);
}

export async function main(argv, { env = process.env, stdout = process.stdout, stderr = process.stderr, fetch = globalThis.fetch } = {}) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (err) {
    if (!(err instanceof UsageError)) throw err;
    stderr.write(`${err.message}\n\n${USAGE}`);
    return 2;
  }
  const { command, flags } = parsed;
  try {
    if (command === 'help' || command === '--help' || command === '-h') { stdout.write(USAGE); return 0; }
    if (command === 'demo') { stdout.write(demoOutput(flags)); return 0; }
    if (command === 'run') return await (await import('./run.mjs')).runLive(flags, { env, stdout, stderr, fetch });
    if (command === 'seed') return await (await import('./seed.mjs')).seedCommand(flags, { env, stdout, stderr, fetch });
  } catch (err) {
    stderr.write(`${err.message}\n`);
    return 1;
  }
  stderr.write(`Unknown command ${command}.\n\n${USAGE}`);
  return 2;
}
