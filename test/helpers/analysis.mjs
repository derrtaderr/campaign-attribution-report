// A minimal analysis object for brief tests: programs with chosen influence numbers and credit.
// row: { present, advances, base, lowSample, first, last, w } with shares of $1,000,000 won.
export function mkAnalysis(rows, { types = {}, advances = 50 } = {}) {
  const won = { value: 1000000, dealIds: ['d1', 'd2', 'd3'] };
  const models = { first: {}, last: {}, w: {} };
  const programs = {};
  for (const [p, r] of Object.entries(rows)) {
    for (const m of ['first', 'last', 'w']) if (r[m]) models[m][p] = { credit: r[m] * won.value, dealIds: ['d1'], touchIds: ['t1'], contactIds: ['c1'] };
    const rate = r.present / advances;
    const lift = r.base ? rate / r.base : null;
    programs[p] = {
      present: { count: r.present, dealIds: r.present ? ['d1', 'd2'] : [], touchIds: r.present ? ['t1'] : [] }, advances, rate,
      base: { count: 1, rate: r.base, dealIds: ['d1'] }, lift, lowSample: r.lowSample ?? (r.present < 5 || !r.base), byFrom: {},
    };
  }
  return {
    asOf: '2026-12-01T00:00:00.000Z', source: { kind: 'fixture', seed: 1 }, stages: [],
    filter: { kept: [{ id: 't1', contactId: 'c1' }], dropped: [], counts: { total: 1, kept: 1, dropped: 0, byReason: {} } },
    attribution: { won, unattributed: { value: 0, dealIds: [] }, models, perDeal: [] },
    influence: { windowDays: 30, advances: [], advanceDealIds: ['d1', 'd2', 'd3'], checkpoints: 100, programs },
    programTypes: Object.fromEntries(Object.keys(rows).map((p) => [p, types[p] ?? 'webinar'])),
    dealAmounts: {}, previous: { asOf: '2026-11-24T00:00:00.000Z', influence: { programs: {} }, attribution: {} },
    changes: { newWon: [], newDeals: [], newAdvances: [] },
  };
}
