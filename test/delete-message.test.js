// מחיקת הודעה מפניה: יורדת מיד, עוברת לאשפה, ההרשאות, והמזהה של הפניה לא משתנה
process.env.MAIL_PROVIDER = 'fake';
process.env.GMAIL_USER = process.env.GMAIL_USER || 'dash@example.org';
process.env.TEAM_USERS = process.env.TEAM_USERS || 'a:א:koh,b:ב:koh,manager:מנהל:koh';
const test = require('node:test');
const assert = require('node:assert');
const MailComposer = require('nodemailer/lib/mail-composer');
const FakeProvider = require('../src/mail/fake');
const { Engine } = require('../src/engine');
const { Users } = require('../src/users');

const build = opts => new Promise((res, rej) => new MailComposer(opts).compile().build((e, m) => e ? rej(e) : res(m)));
const A = { key: 'a', name: 'א' }, B = { key: 'b', name: 'ב' };

async function setup() {
  const p = new FakeProvider();
  const users = new Users(); users.load();
  const e = new Engine(p, users);
  e.stateLoaded = true;
  const add = async (opts, tid) => {
    const r = await p.add(await build({ to: 'help@koh.org.il', from: 'דינה <dina@example.com>', ...opts }), ['\\Inbox']);
    r.threadId = tid;
    return r;
  };
  // ההודעה הראשונה בשרשור Gmail משלה; השנייה עונה לה ונמצאת בשרשור אחר – הפניה מאוחדת לפי References
  const m1 = await add({ subject: 'קבלה', text: 'לא קיבלתי קבלה', date: new Date('2026-12-01T08:00:00Z'), messageId: '<m1@x>' }, 'T1');
  const m2 = await add({ subject: 'Re: קבלה', text: 'עדיין מחכה', date: new Date('2026-12-02T08:00:00Z'), messageId: '<m2@x>', inReplyTo: '<m1@x>', references: ['<m1@x>'] }, 'T2');
  e.cache = null;
  return { p, e, m1, m2 };
}

test('ההודעה יורדת מהפניה מיד, ועוברת לאשפה', async () => {
  const { p, e, m2 } = await setup();
  const id = [...e.threads().keys()][0];
  const job = e.deleteMessage(id, m2.uid, A);
  await new Promise(r => setImmediate(r));
  assert.ok(!p.messages.has(m2.uid), 'ההודעה ירדה לפני אישור');
  const res = await job;
  assert.strictEqual(res.id, id);
  assert.deepStrictEqual(res.messages.map(m => m.id).filter(x => typeof x === 'number').length, 1);
  assert.ok(p.trash.has(m2.uid));
  assert.ok(e.log.some(l => l.action === 'delete-msg' && l.t === id));
});

test('מחיקת ההודעה הראשונה לא משנה את מזהה הפניה (היומן וההערות נשארים)', async () => {
  const { e, m1 } = await setup();
  const id = [...e.threads().keys()][0];
  assert.strictEqual(id, 'T1');
  e.pushNote(id, A, 'הערה חשובה');
  const res = await e.deleteMessage(id, m1.uid, A);
  assert.strictEqual(res.id, 'T1');
  assert.ok(res.notes.some(n => n.text === 'הערה חשובה'));
  e.cache = null;
  assert.ok(e.threads().has('T1'));
});

test('מחיקת ההודעה היחידה – הפניה יורדת', async () => {
  const { e, m1, m2 } = await setup();
  await e.deleteMessage('T1', m2.uid, A);
  const res = await e.deleteMessage('T1', m1.uid, A);
  assert.deepStrictEqual(res, { id: 'T1', removed: true });
});

test('אם ג\'ימייל דוחה – ההודעה חוזרת ומתקבלת שגיאה', async () => {
  const { p, e, m2 } = await setup();
  process.env.FAKE_TRASH_FAIL = '1';
  try {
    await assert.rejects(e.deleteMessage('T1', m2.uid, A), err => err.status === 502);
    assert.ok(p.messages.has(m2.uid));
    e.cache = null;
    assert.strictEqual(e.threads().get('T1').raw.length, 2);
  } finally { delete process.env.FAKE_TRASH_FAIL; }
});

test('אי אפשר למחוק בפניה שבטיפול של מישהי אחרת', async () => {
  const { e, m2 } = await setup();
  await e.take('T1', A);
  await assert.rejects(e.deleteMessage('T1', m2.uid, B), err => err.status === 403);
  await assert.rejects(e.deleteMessage('T1', 99999, A), err => err.status === 404);
});

test('הפניה לא נעולה בזמן שג\'ימייל מאשר את המחיקה', async () => {
  const { e, m2 } = await setup();
  process.env.FAKE_TRASH_DELAY = '400';
  try {
    const del = e.deleteMessage('T1', m2.uid, A);
    await new Promise(r => setTimeout(r, 20));
    const t0 = Date.now();
    await e.take('T1', A);
    assert.ok(Date.now() - t0 < 200, 'לקיחה לטיפול לא חיכתה למחיקה');
    await del;
  } finally { delete process.env.FAKE_TRASH_DELAY; }
});

test('מחיקת פניה שלמה – כל ההודעות לאשפה וההערות נמחקות', async () => {
  const { p, e, m1, m2 } = await setup();
  e.pushNote('T1', A, 'הערה');
  const job = e.deleteThread('T1', A);
  await new Promise(r => setImmediate(r));
  e.cache = null;
  assert.ok(!e.threads().has('T1'), 'ירדה לפני אישור');
  assert.deepStrictEqual(await job, { id: 'T1', removed: true });
  assert.ok(p.trash.has(m1.uid) && p.trash.has(m2.uid));
  assert.ok(!e.notes.some(n => n.t === 'T1'));
  assert.ok(e.log.some(l => l.action === 'delete-thread'));
});

test('מחיקת פניה שנכשלה – הפניה חוזרת', async () => {
  const { e } = await setup();
  process.env.FAKE_TRASH_FAIL = '1';
  try {
    await assert.rejects(e.deleteThread('T1', A), err => err.status === 502);
    e.cache = null;
    assert.strictEqual(e.threads().get('T1').raw.length, 2);
  } finally { delete process.env.FAKE_TRASH_FAIL; }
});

test('אי אפשר למחוק פניה של מישהי אחרת', async () => {
  const { e } = await setup();
  await e.take('T1', A);
  await assert.rejects(e.deleteThread('T1', B), err => err.status === 403);
});
