import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterTouches } from '../src/filters.mjs';

const contacts = [
  { id: 'c1', companyId: 'co1', email: 'ana@brand.example.com' },
  { id: 'c2', companyId: 'co1', email: 'sam@vendor.example.com' },
  { id: 'c3', companyId: null, email: 'lone@x.example.com' },
];
const t = (over) => ({ id: 't', contactId: 'c1', type: 'webinar', program: 'W', at: '2026-01-10T10:00:00Z', ...over });

test('keeps a real touch', () => {
  const r = filterTouches([t({ id: 't1' })], { contacts });
  assert.deepEqual(r.kept.map((x) => x.id), ['t1']);
  assert.equal(r.dropped.length, 0);
});

test('drops an email click seconds after send as a bot', () => {
  const r = filterTouches([t({ id: 't1', type: 'email', sentAt: '2026-01-10T09:59:55Z' })], { contacts });
  assert.deepEqual(r.dropped.map((d) => [d.touch.id, d.reason]), [['t1', 'bot']]);
});

test('keeps an email click minutes after send', () => {
  const r = filterTouches([t({ id: 't1', type: 'email', sentAt: '2026-01-10T09:50:00Z' })], { contacts });
  assert.equal(r.kept.length, 1);
});

test('drops a flagged bot, an auto-reply, an internal contact and an orphan', () => {
  const r = filterTouches([
    t({ id: 'b', botFlag: true }),
    t({ id: 'a', type: 'email', autoReply: true }),
    t({ id: 'i', contactId: 'c2' }),
    t({ id: 'o', contactId: 'c3' }),
    t({ id: 'u', contactId: 'nobody' }),
  ], { contacts, internalDomains: ['vendor.example.com'] });
  assert.deepEqual(r.dropped.map((d) => [d.touch.id, d.reason]), [['b', 'bot'], ['a', 'auto-reply'], ['i', 'internal'], ['o', 'orphan'], ['u', 'orphan']]);
  assert.equal(r.kept.length, 0);
});

test('drops a duplicate of a kept touch, keeping the first', () => {
  const r = filterTouches([t({ id: 'x1' }), t({ id: 'x2' })], { contacts });
  assert.deepEqual(r.kept.map((x) => x.id), ['x1']);
  assert.deepEqual(r.dropped.map((d) => [d.touch.id, d.reason]), [['x2', 'duplicate']]);
});

test('counts drops by reason', () => {
  const r = filterTouches([t({ id: 'x1' }), t({ id: 'x2' }), t({ id: 'b', botFlag: true, at: '2026-02-01T00:00:00Z' })], { contacts });
  assert.deepEqual(r.counts, { total: 3, kept: 1, dropped: 2, byReason: { duplicate: 1, bot: 1 } });
});

test('a domain match is exact or a subdomain, never a suffix of another name', () => {
  const cs = [{ id: 'c9', companyId: 'co1', email: 'x@notvendor.example.com' }];
  const r = filterTouches([t({ id: 'k', contactId: 'c9' })], { contacts: cs, internalDomains: ['vendor.example.com'] });
  assert.equal(r.kept.length, 1);
});
