// הודעות החסימה של Mimecast: פירוק לרשימה עם כפתורים, רק לקישורים של Mimecast, ורישום הלחיצה ביומן
process.env.MAIL_PROVIDER = 'fake';
process.env.MIMECAST_AUTO_RELEASE = '0';   // כאן בודקים את הכפתורים הידניים (השחרור האוטומטי – held-release.test.js)
process.env.GMAIL_USER = process.env.GMAIL_USER || 'dash@example.org';
process.env.TEAM_USERS = process.env.TEAM_USERS || 'a:א:koh,b:ב:koh,manager:מנהל:koh';
const test = require('node:test');
const assert = require('node:assert');
const MailComposer = require('nodemailer/lib/mail-composer');
const held = require('../src/mail/held');
const { parseRaw } = require('../src/mail/parse');

const build = opts => new Promise((res, rej) => new MailComposer(opts).compile().build((e, m) => e ? rej(e) : res(m)));
const MC = 'https://us-api.mimecast.com/mimecast/digest/action';
const link = (k, id) => `<a href="${MC}?a=${k}&amp;t=${id}">${k[0].toUpperCase() + k.slice(1)}</a>`;

// דומה למבנה של ה-Digest: פסקת פתיחה, Release All וכו', כותרות עמודות, ושורה לכל מייל עם הקישורים מתחת
const DIGEST = `<html><head><style>td{font:12px Arial}</style></head><body>
<p>You have new held messages. The messages below are being held for your review.</p>
<p><a href="${MC}?a=releaseall&amp;t=1">Release All</a> | <a href="${MC}?a=permitall&amp;t=1">Permit All</a> | <a href="${MC}?a=blockall&amp;t=1">Block All</a></p>
<table>
 <tr><th>From</th><th>Subject</th><th>Date</th></tr>
 <tr><td>Moshe Cohen &lt;moshe@example.com&gt;</td><td>תרומה לקרן – קבלה</td><td>18/12/2026 14:02</td></tr>
 <tr><td colspan="3">${link('release', 'A')} | ${link('permit', 'A')} | ${link('block', 'A')}</td></tr>
 <tr><td>news@shop.example</td><td>SALE 50% today only</td><td>18/12/2026 15:40</td></tr>
 <tr><td colspan="3">${link('release', 'B')} | ${link('permit', 'B')} | ${link('block', 'B')}</td></tr>
</table>
<p><a href="https://login-us.mimecast.com/m/portal/app/#/advanced/personal-on-hold">Personal Portal</a></p>
</body></html>`;

test('ה-Digest מתפרק לרשימת מיילים עם פעולות', () => {
  const r = held.detect(DIGEST);
  assert.ok(r);
  assert.strictEqual(r.items.length, 2);
  assert.deepStrictEqual(r.items[0].from, 'Moshe Cohen <moshe@example.com>');
  assert.strictEqual(r.items[0].subject, 'תרומה לקרן – קבלה');
  assert.strictEqual(r.items[0].date, '18/12/2026 14:02');
  assert.deepStrictEqual(r.items[0].actions.map(a => a.kind), ['release', 'permit', 'block']);
  assert.ok(r.items[0].actions[0].url.includes('t=A') && r.items[0].actions[0].url.includes('a=release'));
  assert.strictEqual(r.items[1].from, 'news@shop.example');
  assert.ok(r.items[1].actions.every(a => a.url.includes('t=B')));
  assert.deepStrictEqual(r.all.map(a => a.kind), ['release', 'permit', 'block']);
  assert.ok(r.portal.startsWith('https://login-us.mimecast.com/'));
});

test('קישורים שאינם של Mimecast לא הופכים לכפתורים', () => {
  const fake = DIGEST.replace(/https:\/\/us-api\.mimecast\.com/g, 'https://evil.example/mimecast.com');
  const r = held.detect(fake.replace('login-us.mimecast.com', 'mimecast.evil.example'));
  assert.strictEqual(r, null);
  assert.strictEqual(held.allowedUrl('http://us-api.mimecast.com/x'), null, 'רק https');
  assert.strictEqual(held.allowedUrl('https://mimecast.com.evil.example/x'), null);
  assert.ok(held.allowedUrl('https://eu-api.mimecast.com/x'));
});

test('מייל רגיל – לא מזוהה', () => {
  assert.strictEqual(held.detect('<p>שלום, <a href="https://example.com">Release</a></p>'), null);
  assert.strictEqual(held.detect(null), null);
});

test('parseRaw שומר את הרשימה על ההודעה', async () => {
  const raw = await build({ from: 'MailAdmin <postmaster@koh.org.il>', to: 'help@koh.org.il', subject: 'You have new held messages', html: DIGEST });
  const rec = await parseRaw(raw, { uid: 7, labels: ['\\Inbox'] });
  assert.strictEqual(rec.held.items.length, 2);
});

test('לחיצה נרשמת ביומן ומוצגת בפניה', async () => {
  const FakeProvider = require('../src/mail/fake');
  const { Engine } = require('../src/engine');
  const { Users } = require('../src/users');
  const p = new FakeProvider();
  const users = new Users(); users.load();
  const e = new Engine(p, users); e.stateLoaded = true;
  const r = await p.add(await build({ from: 'MailAdmin <postmaster@koh.org.il>', to: 'help@koh.org.il', subject: 'You have new held messages', html: DIGEST }), ['\\Inbox']);
  e.cache = null;
  const id = [...e.threads().keys()][0];
  const B = { key: 'b', name: 'ב' };
  const res = e.heldClick(id, B, r.uid, 0, 'release');
  assert.ok(res.event.text.includes('שחרור') && res.event.text.includes('moshe@example.com'));
  assert.strictEqual(res.event.ref, `${r.uid}:0:release`);
  const d = e.detail(e.get(id, B), B);
  assert.ok(d.events.some(x => x.ref === `${r.uid}:0:release`));
  assert.ok(d.messages[0].held.items.length === 2);
  assert.deepStrictEqual(d.categories, ['system']);
  assert.throws(() => e.heldClick(id, B, r.uid, 5, 'release'), /לא נמצא/);
  assert.throws(() => e.heldClick(id, B, r.uid, 0, 'nuke'), /לא נמצא/);
});
