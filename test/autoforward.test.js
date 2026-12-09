// העברה אוטומטית: קבלות Render לא נכנסות לדשבורד ונשלחות ל-israel@ (פעם אחת), פניות רגילות לא נפגעות
process.env.MAIL_PROVIDER = 'fake';
process.env.GMAIL_USER = process.env.GMAIL_USER || 'dash@example.org';
process.env.TEAM_USERS = process.env.TEAM_USERS || 'a:א:koh,b:ב:koh,manager:מנהל:koh';
const test = require('node:test');
const assert = require('node:assert');
const MailComposer = require('nodemailer/lib/mail-composer');
const FakeProvider = require('../src/mail/fake');
const { Engine } = require('../src/engine');
const { Users } = require('../src/users');
const af = require('../src/autoforward');

const build = opts => new Promise((res, rej) => new MailComposer(opts).compile().build((e, m) => e ? rej(e) : res(m)));
const tick = () => new Promise(r => setTimeout(r, 50));

async function setup() {
  const p = new FakeProvider();
  const sent = [];
  const realSend = p.send.bind(p);
  p.send = async mail => { sent.push(mail); return realSend(mail); };
  const users = new Users(); users.load();
  const e = new Engine(p, users);
  e.stateLoaded = true;
  const add = async opts => p.add(await build({ to: 'israel.support@kerenolamhatorah.org', ...opts }), ['\\Inbox']);
  return { p, e, sent, add };
}

test('קבלה מ-Render: לא בדשבורד, נשלחת ל-israel@ עם הקובץ, פעם אחת', async () => {
  const { p, e, sent, add } = await setup();
  const r = await add({ from: 'Render <billing@render.com>', subject: 'Your Render receipt for November 2026', html: '<p>Total $7.00</p>',
    attachments: [{ filename: 'receipt.pdf', content: Buffer.from('%PDF-1.4 fake'), contentType: 'application/pdf' }] });
  await add({ from: 'רחל <rachel@example.com>', subject: 'לא קיבלתי קבלה', text: 'תרמתי ולא קיבלתי קבלה' });
  await tick();
  e.cache = null;
  const subjects = [...e.threads().values()].map(t => t.subject);
  assert.deepStrictEqual(subjects, ['לא קיבלתי קבלה']);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].to, 'israel@kerenolamhatorah.org');
  assert.match(sent[0].subject, /^Fwd: Your Render receipt/);
  assert.match(sent[0].html, /Total \$7\.00/);
  assert.deepStrictEqual(sent[0].attachments.map(a => a.filename), ['receipt.pdf']);
  assert.ok(p.messages.get(r.uid).labels.has(af.DONE));
  // סנכרון נוסף – לא נשלח שוב
  await af.processAutoForwards(p, { checkAuth: false });
  assert.strictEqual(sent.length, 1);
});

test('קבלה שנשלחת דרך Stripe בשם Render – מועברת', async () => {
  const { e, sent, add } = await setup();
  await add({ from: 'Render <invoice+statements@stripe.com>', subject: 'Your receipt from Render Services, Inc. #1234-5678', text: 'Paid' });
  await tick();
  e.cache = null;
  assert.strictEqual([...e.threads().values()].length, 0);
  assert.strictEqual(sent.length, 1);
});

test('מייל אחר מ-Render (לא קבלה) ופונה שכותב "קבלה" – נשארים בדשבורד', async () => {
  const { e, sent, add } = await setup();
  await add({ from: 'Render <no-reply@render.com>', subject: 'Deploy failed for koh-support', text: 'build failed' });
  await add({ from: 'Rendera Cohen <r@example.com>', subject: 'receipt', text: 'where is my receipt' });
  await tick();
  e.cache = null;
  assert.strictEqual([...e.threads().values()].length, 2);
  assert.strictEqual(sent.length, 0);
});

test('אימות: בלי DMARC/DKIM של הדומיין – לא מועבר ונשאר בדשבורד', async () => {
  const raw = h => Buffer.from(`Authentication-Results: mx.google.com;\r\n       ${h}\r\nFrom: Render <billing@render.com>\r\nSubject: receipt\r\n\r\nx`);
  assert.ok(af.authentic(raw('dkim=pass header.i=@render.com header.s=s1; spf=pass; dmarc=pass (p=REJECT) header.from=render.com'), 'billing@render.com'));
  assert.ok(af.authentic(raw('dkim=pass header.i=@stripe.com; dmarc=pass (p=NONE) header.from=stripe.com'), 'invoice@stripe.com'));
  assert.ok(!af.authentic(raw('dkim=pass header.i=@evil.com; spf=fail; dmarc=fail header.from=render.com'), 'billing@render.com'));
  assert.ok(!af.authentic(raw('dmarc=pass header.from=render.com.evil.com'), 'billing@render.com'));

  const { p, e, sent, add } = await setup();
  const r = await add({ from: 'Render <billing@render.com>', subject: 'Your Render receipt', text: 'x' });
  await tick();
  p.messages.get(r.uid).labels.delete(af.DONE);
  sent.length = 0; p.autoFwdSent.clear();
  await af.processAutoForwards(p);   // עם בדיקת אימות – למייל של fake אין כותרת אימות
  e.cache = null;
  assert.strictEqual(sent.length, 0);
  assert.ok(p.messages.get(r.uid).labels.has(af.SKIP));
  assert.strictEqual([...e.threads().values()].length, 1);
});

test('שליחה נכשלת 3 פעמים – ההודעה חוזרת לדשבורד', async () => {
  const { p, e, add } = await setup();
  p.send = async () => { throw new Error('smtp down'); };
  const r = await add({ from: 'Render <billing@render.com>', subject: 'Invoice', text: 'x' });
  await tick();
  e.cache = null;
  assert.strictEqual([...e.threads().values()].length, 0, 'בינתיים מוסתרת');
  await af.processAutoForwards(p, { checkAuth: false });
  await af.processAutoForwards(p, { checkAuth: false });
  e.cache = null;
  assert.ok(p.messages.get(r.uid).labels.has(af.SKIP));
  assert.strictEqual([...e.threads().values()].length, 1);
});
