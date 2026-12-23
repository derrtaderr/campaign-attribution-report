#!/usr/bin/env node
// Rewrites the README demo block from the real demo output. Run after any change to the output.
import { readFileSync, writeFileSync } from 'node:fs';
import { demoOutput } from '../src/cli.mjs';

const path = new URL('../README.md', import.meta.url);
const readme = readFileSync(path, 'utf8');
const re = /(<!-- demo-output:start -->\n```markdown\n)[\s\S]*?(```\n<!-- demo-output:end -->)/;
if (!re.test(readme)) throw new Error('README has no demo-output block');
writeFileSync(path, readme.replace(re, (_, a, b) => a + demoOutput() + b));
console.log('README demo block synced');
