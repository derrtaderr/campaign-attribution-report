#!/usr/bin/env node
// Rewrites the committed fixtures from the generator. Run after changing src/generate.mjs.
import { writeFileSync } from 'node:fs';
import { generate, DEMO_SEED } from '../src/generate.mjs';
import { toCsv } from '../src/touches/file.mjs';

const data = generate(DEMO_SEED);
writeFileSync(new URL('../fixtures/demo.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
writeFileSync(new URL('../fixtures/zz-demo-touches.csv', import.meta.url), toCsv(data.touches, data.contacts, { withIds: false }));
console.log(`fixtures written: ${data.companies.length} companies, ${data.contacts.length} contacts, ${data.deals.length} deals, ${data.touches.length} touches`);
