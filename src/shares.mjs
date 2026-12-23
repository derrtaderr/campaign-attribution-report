// The model shares as people see them: whole dollars and whole percents per program, apportioned
// by largest remainder so each model's column sums to the total. The revenue table and the brief
// both read these, so one number never shows two values.
import { MODELS } from './attribution.mjs';

export const UNATTRIBUTED = 'No touches before close';

// Round each value down, then hand the leftover units to the largest fractional parts, so the
// rounded parts sum exactly to the rounded total.
export function apportion(values, total) {
  const floors = values.map(Math.floor);
  let left = total - floors.reduce((s, x) => s + x, 0);
  const order = values.map((v, i) => [v - Math.floor(v), i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
  for (const [, i] of order) { if (left <= 0) break; floors[i]++; left--; }
  return floors;
}

// { labels, dollars: { m: [] }, pcts: { m: [] }, pct(m, program) -> whole percent }
export function modelShares(a) {
  const won = a.attribution.won.value;
  const credit = (p) => a.attribution.models.w[p]?.credit ?? 0;
  const programs = Object.keys(a.programTypes).sort((x, y) => credit(y) - credit(x) || x.localeCompare(y));
  const un = a.attribution.unattributed.value;
  const labels = [...programs, ...(un ? [UNATTRIBUTED] : [])];
  const dollars = {};
  const pcts = {};
  for (const m of MODELS) {
    const raw = [...programs.map((p) => a.attribution.models[m][p]?.credit ?? 0), ...(un ? [un] : [])];
    // Apportion to the rounded sum of the column (the won total whenever every dollar is credited).
    const sum = (xs) => xs.reduce((t, x) => t + x, 0);
    const pctRaw = raw.map((v) => (won ? (v / won) * 100 : 0));
    dollars[m] = apportion(raw, Math.round(sum(raw)));
    pcts[m] = apportion(pctRaw, Math.round(sum(pctRaw)));
  }
  const index = new Map(labels.map((l, i) => [l, i]));
  const pct = (m, p) => (index.has(p) ? pcts[m][index.get(p)] : 0);
  return { labels, dollars, pcts, pct };
}
