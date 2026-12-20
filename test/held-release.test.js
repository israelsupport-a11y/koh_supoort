// שחרור אוטומטי של מיילים שנחסמו ב-Mimecast
process.env.MAIL_PROVIDER = 'fake';
process.env.MIMECAST_RELEASE_GAP_MS = '0';
process.env.GMAIL_USER = process.env.GMAIL_USER || 'dash@example.org';
process.env.TEAM_USERS = process.env.TEAM_USERS || 'a:א:koh,b:ב:koh,manager:מנהל:koh';
const test = require('node:test');
const assert = require('node:assert');
const MailComposer = require('nodemailer/lib/mail-composer');
const hr = require('../src/held-release');

const build = opts => new Promise((res, rej) => new MailComposer(opts).compile().build((e, m) => e ? rej(e) : res(m)));
const MC = 'https://us-api.mimecast.com/mimecast/digest/action';
const link = (k, id) => `<a href="${MC}?a=${k}&amp;t=${id}">${k[0].toUpperCase() + k.slice(1)}</a>`;
const digest = ids => `<html><body><p>You have new held messages.</p><table>
 <tr><th>From</th><th>Subject</th><th>Date</th></tr>
 ${ids.map((id, n) => `<tr><td>donor${n}@example.com</td><td>תרומה ${id}</td><td>18/12/2026 14:0${n}</td></tr>
 <tr><td colspan="3">${link('release', id)} | ${link('permit', id)} | ${link('block', id)}</td></tr>`).join('')}
</table></body></html>`;
const page = (status, body, headers = {}) => ({ status, headers: { get: k => headers[k.toLowerCase()] || null }, text: async () => body });

async function setup() {
  const FakeProvider = require('../src/mail/fake');
  const { Engine } = require('../src/engine');
  const { Users } = require('../src/users');
  const p = new FakeProvider();
  const users = new Users(); users.load();
  const e = new Engine(p, users); e.stateLoaded = true;
  const r = new hr.HeldReleaser(e);
  return { p, e, r };
}
const addDigest = (p, ids, date = new Date()) => build({ from: 'MailAdmin <mimecast@madisoncres.com>', to: 'help@koh.org.il', subject: 'You have new held messages', html: digest(ids), date })
  .then(raw => p.add(raw, ['\\Inbox']));

test('Mimecast אישר – כל המיילים שוחררו וה-Digest מוסתר', async () => {
  const urls = [];
  hr._setFetch(async u => { urls.push(u); return page(200, '<html><body><h1>Message Released</h1><p>The message has been released.</p></body></html>'); });
  const { p, e, r } = await setup();
  const m = await addDigest(p, ['A', 'B']);
  e.cache = null;
  assert.strictEqual(e.threads().size, 0, 'בזמן ההמתנה לשחרור – מוסתר');
  await r.run();
  assert.deepStrictEqual(urls.map(u => new URL(u).searchParams.get('a')), ['release', 'release'], 'רק Release, לא Permit');
  assert.ok(m.labels.has(hr.DONE));
  e.cache = null;
  assert.strictEqual(e.threads().size, 0);
  assert.strictEqual(e.log.filter(x => x.auto && x.result === 'ok').length, 2);
  await r.run();
  assert.strictEqual(urls.length, 2, 'לא נפתח פעמיים');
});

test('Mimecast לא אישר – ה-Digest מוצג עם הסבר והכפתורים', async () => {
  hr._setFetch(async u => new URL(u).searchParams.get('t') === 'A'
    ? page(200, '<p>Message released</p>')
    : page(200, '<p>This link has expired or the message has already been actioned.</p>'));
  const { p, e, r } = await setup();
  const m = await addDigest(p, ['A', 'B']);
  await r.run();
  assert.ok(m.labels.has(hr.SKIP) && !m.labels.has(hr.DONE));
  e.cache = null;
  const [t] = [...e.threads().values()];
  assert.ok(t, 'מוצג בדשבורד');
  const d = e.detail(t, { key: 'b', name: 'ב' });
  const ev = d.events.filter(x => x.action === 'held');
  assert.deepStrictEqual(ev.map(x => [x.ref, x.result]), [[`${m.uid}:0:release`, 'ok'], [`${m.uid}:1:release`, 'unclear']]);
  assert.ok(ev.every(x => x.auto));
});

test('Digest ישן (מעל 14 יום) – לא נוגעים', async () => {
  let n = 0; hr._setFetch(async () => { n++; return page(200, 'released'); });
  const { p, e, r } = await setup();
  await addDigest(p, ['A'], new Date(Date.now() - 20 * 864e5));
  await r.run();
  assert.strictEqual(n, 0);
  e.cache = null;
  assert.strictEqual(e.threads().size, 1);
});

test('מייל שהצוות כבר לחץ עליו – לא נפתח שוב', async () => {
  const urls = []; hr._setFetch(async u => { urls.push(u); return page(200, 'Message released'); });
  const { p, e, r } = await setup();
  const m = await addDigest(p, ['A', 'B']);
  e.log.push({ t: 'x', at: new Date().toISOString(), user: 'b', action: 'held', text: '', ref: `${m.uid}:0:permit` });
  await r.run();
  assert.deepStrictEqual(urls.map(u => new URL(u).searchParams.get('t')), ['B']);
  assert.ok(m.labels.has(hr.DONE));
});

test('הפניות: רק לשרתים של Mimecast; שגיאת רשת – עד 3 ניסיונות', async () => {
  hr._setFetch(async u => u.includes('us-api')
    ? page(302, '', { location: 'https://evil.example/x' })
    : page(200, 'released'));
  let { p, r } = await setup();
  let m = await addDigest(p, ['A']);
  await r.run();
  assert.ok(m.labels.has(hr.SKIP), 'הפניה לאתר אחר – לא נחשב שחרור');

  hr._setFetch(async u => u.includes('us-api')
    ? page(302, '', { location: 'https://login-us.mimecast.com/ok' })
    : page(200, '<p>Message Released</p>'));
  ({ p, r } = await setup());
  m = await addDigest(p, ['A']);
  await r.run();
  assert.ok(m.labels.has(hr.DONE), 'הפניה בתוך Mimecast – נעקבת');

  let calls = 0; hr._setFetch(async () => { calls++; throw new Error('ECONNRESET'); });
  ({ p, r } = await setup());
  m = await addDigest(p, ['A']);
  await r.run(); assert.ok(!m.labels.has(hr.SKIP));
  await r.run(); assert.ok(!m.labels.has(hr.SKIP));
  await r.run(); assert.ok(m.labels.has(hr.SKIP));
  assert.strictEqual(calls, 3);
});

test('verdict', () => {
  assert.strictEqual(hr.verdict(200, 'Message Released successfully'), 'ok');
  assert.strictEqual(hr.verdict(200, 'Please log in to continue'), 'unclear');
  assert.strictEqual(hr.verdict(200, ''), 'unclear');
  assert.strictEqual(hr.verdict(500, 'released'), 'fail');
});
