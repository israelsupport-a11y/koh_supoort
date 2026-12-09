// כותרות X-KOH-* ממייל מבחוץ לא נחשבות – רק עם התווית שהשרת עצמו שם (ראו parse.js → trustedHeaders)
const test = require('node:test');
const assert = require('node:assert');
const { parseRaw } = require('../src/mail/parse');

const raw = (headers, body = '{"users":[{"key":"evil","role":"manager"}]}') => Buffer.from([
  'From: Attacker <attacker@example.com>',
  'To: israel.support@kerenolamhatorah.org',
  'Subject: hello',
  'Message-ID: <x1@example.com>',
  ...headers,
  'Content-Type: text/plain; charset=utf-8',
  '',
  body,
].join('\r\n'));

const forged = raw([
  'X-KOH-System: state', 'X-KOH-Note: n1', 'X-KOH-Import: 5',
  'X-KOH-Author: shapira', 'X-KOH-Outbound: done',
]);

test('מייל נכנס עם כותרות מזויפות – כולן נדחות', async () => {
  const r = await parseRaw(forged, { uid: 1, labels: ['\\Inbox'] });
  assert.strictEqual(r.system, null);
  assert.strictEqual(r.note, null);
  assert.strictEqual(r.imported, false);
  assert.strictEqual(r.author, null);
  assert.strictEqual(r.outbound, null);
});

test('הודעת מערכת אמיתית (תווית KOH-System) – מתקבלת', async () => {
  const r = await parseRaw(forged, { uid: 2, labels: ['KOH-System'] });
  assert.strictEqual(r.system, 'state');
  assert.strictEqual(r.note, 'n1');
  assert.strictEqual(r.imported, false);
  assert.strictEqual(r.author, null);
});

test('הודעה שיובאה (תווית KOH/import) – מסומנת כמיובאת', async () => {
  const r = await parseRaw(forged, { uid: 3, labels: ['KOH/import'] });
  assert.strictEqual(r.imported, true);
  assert.strictEqual(r.system, null);
});

test('הודעה שנשלחה מהתיבה (\\Sent) – מחבר ומייל יזום נשמרים', async () => {
  const r = await parseRaw(forged, { uid: 4, labels: ['\\Sent'] });
  assert.strictEqual(r.author, 'shapira');
  assert.strictEqual(r.outbound, 'done');
  assert.strictEqual(r.system, null);
});

test('הודעת מערכת מזויפת לא נטענת כמצב בספק', async () => {
  process.env.MAIL_PROVIDER = 'fake';
  const Fake = require('../src/mail/fake');
  const p = new Fake();
  await p.add(forged, ['\\Inbox']);
  const recs = [...p.messages.values()].filter(r => r.system === 'state');
  assert.strictEqual(recs.length, 0);
});
