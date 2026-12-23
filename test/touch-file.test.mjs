import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, readTouchFile, toCsv, TOUCH_COLUMNS } from '../src/touches/file.mjs';

const contacts = [{ id: '101', companyId: '9', email: 'Ana@Brand.example.com' }];

test('parses quoted CSV fields with commas, quotes and newlines', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","he said ""hi"""\n"multi\nline",z\n'), [['a', 'b'], ['x, y', 'he said "hi"'], ['multi\nline', 'z']]);
});

test('reads a CSV export, resolving contacts by email case-insensitively', () => {
  const csv = 'touch_id,contact_email,type,program,occurred_at,sent_at,bot_flag,auto_reply\n'
    + 't1,ana@brand.example.com,email,"Nurture, Q3",2026-01-02T00:00:00Z,2026-01-01T23:59:58Z,false,\n';
  assert.deepEqual(readTouchFile(csv, { contacts, name: 'x.csv' }), [
    { id: 't1', contactId: '101', type: 'email', program: 'Nurture, Q3', at: '2026-01-02T00:00:00.000Z', sentAt: '2026-01-01T23:59:58.000Z', botFlag: false, autoReply: false },
  ]);
});

test('reads a JSON export with contact_id', () => {
  const json = JSON.stringify([{ touch_id: 't2', contact_id: '101', type: 'webinar', program: 'W', occurred_at: '2026-01-02T00:00:00Z', bot_flag: true }]);
  const [t] = readTouchFile(json, { contacts, name: 'x.json' });
  assert.equal(t.contactId, '101');
  assert.equal(t.botFlag, true);
});

test('an unknown email keeps the touch with no contact, for the orphan filter', () => {
  const csv = 'touch_id,contact_email,type,program,occurred_at\nt1,nobody@x.example.com,web,P,2026-01-02T00:00:00Z\n';
  assert.equal(readTouchFile(csv, { contacts, name: 'x.csv' })[0].contactId, null);
});

test('rejects a file missing a required column, naming it', () => {
  assert.throws(() => readTouchFile('touch_id,contact_email,type,program\n', { contacts, name: 'x.csv' }), /occurred_at/);
});

test('rejects a bad type or timestamp with its line number', () => {
  const head = 'touch_id,contact_email,type,program,occurred_at\n';
  assert.throws(() => readTouchFile(head + 't1,a@b.example.com,fax,P,2026-01-02T00:00:00Z\n', { contacts, name: 'x.csv' }), /line 2.*type "fax"/);
  assert.throws(() => readTouchFile(head + 't1,a@b.example.com,web,P,yesterday\n', { contacts, name: 'x.csv' }), /line 2.*occurred_at/);
});

test('toCsv writes the documented columns and round-trips', () => {
  const touches = [{ id: 't1', contactId: '101', type: 'email', program: 'A, "B"', at: '2026-01-02T00:00:00.000Z', sentAt: '2026-01-01T23:00:00.000Z', autoReply: true }];
  const csv = toCsv(touches, contacts);
  assert.equal(csv.split('\n')[0], TOUCH_COLUMNS.join(','));
  assert.deepEqual(readTouchFile(csv, { contacts, name: 'x.csv' }), [{ ...touches[0], botFlag: false }]);
});

const HEAD = 'touch_id,contact_email,type,program,occurred_at\n';
const read = (body) => () => readTouchFile(HEAD + body, { contacts, name: 'x.csv' });

test('a timestamp without a timezone is rejected, saying how to fix it', () => {
  assert.throws(read('t1,a@b.example.com,web,P,2026-03-01T10:00:00\n'), /line 2.*occurred_at.*timezone/);
  assert.throws(read('t1,a@b.example.com,web,P,2026-03-01\n'), /line 2.*occurred_at.*timezone/);
});

test('implausible timestamps are rejected: bare numbers and dates before 2000', () => {
  assert.throws(read('t1,a@b.example.com,web,P,1\n'), /line 2.*occurred_at/);
  assert.throws(read('t1,a@b.example.com,web,P,1999-12-31T00:00:00Z\n'), /line 2.*before 2000/);
});

test('an offset timestamp is read correctly', () => {
  assert.equal(read('t1,a@b.example.com,web,P,2026-03-01T10:00:00-08:00\n')()[0].at, '2026-03-01T18:00:00.000Z');
});

test('empty touch_id or program is rejected', () => {
  assert.throws(read(',a@b.example.com,web,P,2026-03-01T10:00:00Z\n'), /line 2.*touch_id is empty/);
  assert.throws(read('t1,a@b.example.com,web,,2026-03-01T10:00:00Z\n'), /line 2.*program is empty/);
});

test('a duplicate touch_id is reported with both lines', () => {
  assert.throws(read('t1,a@b.example.com,web,P,2026-03-01T10:00:00Z\nt1,a@b.example.com,web,Q,2026-03-02T10:00:00Z\n'), /touch_id "t1" appears on line 2 and line 3/);
});

test('a short row names the missing field', () => {
  assert.throws(read('t1,a@b.example.com,web\n'), /line 2.*missing program, occurred_at/);
});
