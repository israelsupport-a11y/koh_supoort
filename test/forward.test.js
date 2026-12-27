// "העברה במייל": שליחת השרשור לכתובת חיצונית, בלי להשפיע על הפניה המקורית
process.env.MAIL_PROVIDER = 'fake';
process.env.GMAIL_USER = process.env.GMAIL_USER || 'dash@example.org';
process.env.TEAM_USERS = 'dana:דנה:pw,rina:רינה:pw,manager:מנהל:pw';
const test = require('node:test');
const assert = require('node:assert');
const { simpleParser } = require('mailparser');
const MailComposer = require('nodemailer/lib/mail-composer');
const FakeProvider = require('../src/mail/fake');
const { parseRaw } = require('../src/mail/parse');
const { Engine } = require('../src/engine');
const { Users } = require('../src/users');

const build = o => new Promise((res, rej) => new MailComposer(o).compile().build((e, m) => e ? rej(e) : res(m)));
const DANA = { key: 'dana', name: 'דנה' }, RINA = { key: 'rina', name: 'רינה' };
const ago = h => new Date(Date.now() - h * 3600e3);

async function setup() {
  const p = new FakeProvider(), e = new Engine(p, new Users());
  e.loadState(); clearTimeout(e.saveTimer);
  e.saveStateSoon = () => {};
  const att = { filename: 'אסמכתא.pdf', content: Buffer.from('PDF-1'), contentType: 'application/pdf' };
  const m1 = await p.add(await build({ from: 'רחל <rachel@example.com>', to: 'help@koh.org.il', subject: 'לא קיבלתי קבלה', text: 'תרמתי <b>1800</b> ולא קיבלתי קבלה', date: ago(5), attachments: [att] }), ['\\Inbox']);
  const id = () => { e.cache = null; return e.get(m1.threadId).id; };
  await e.take(id(), DANA);
  await e.reply(id(), DANA, 'נבדוק ונחזור אלייך', []);
  const m2 = await p.add(await build({ from: 'רחל <rachel@example.com>', to: 'dash@example.org', subject: 'Re: לא קיבלתי קבלה', text: 'מצרפת שוב', date: new Date(Date.now() + 2000), inReplyTo: m1.messageId, references: [m1.messageId], attachments: [att] }), ['\\Inbox']);
  e.cache = null;
  return { p, e, id: id(), m1, m2 };
}
const ids = (e, id, u = DANA) => e.detail(e.get(id, u), u).messages.map(m => String(m.id));
const lastRaw = p => p.raws.get(p.uid);

test('כל השרשור נשלח עם הערה וקבצים, והפניה המקורית לא משתנה', async () => {
  const { p, e, id } = await setup();
  const before = e.summary(e.get(id)), inc = ids(e, id);
  assert.strictEqual(inc.length, 3);
  const d = await e.forwardMail(id, DANA, { to: 'Bank@Example.net, x@example.net', note: 'לבדיקתכם', include: inc });
  const mail = await simpleParser(lastRaw(p));
  assert.deepStrictEqual(mail.to.value.map(v => v.address), ['bank@example.net', 'x@example.net']);
  assert.strictEqual(mail.subject, 'Fwd: לא קיבלתי קבלה');
  assert.ok(!mail.inReplyTo && !mail.references);
  const pos = ['לבדיקתכם', 'תרמתי', 'נבדוק ונחזור', 'מצרפת שוב'].map(s => mail.text.indexOf(s));
  assert.ok(pos.every((x, i) => x >= 0 && (!i || x > pos[i - 1])), String(pos));
  assert.ok(mail.html.includes('&lt;b&gt;1800') && !mail.html.includes('<b>1800'));
  assert.strictEqual(mail.attachments.filter(a => a.filename === 'אסמכתא.pdf').length, 1);   // אותו קובץ פעמיים – פעם אחת
  const after = e.summary(e.get(id));
  for (const k of ['status', 'assignee', 'messageCount', 'lastActivity', 'returned', 'waiting']) assert.deepStrictEqual(after[k], before[k], k);
  assert.ok(d.events.some(x => x.action === 'forward' && x.text.includes('bank@example.net') && x.text.includes('כל השרשור')));
  assert.strictEqual(e.threads().size, 1);   // ההעברה עצמה לא נפתחת כפניה
});

test('תשובת הנמען – פניה נפרדת אצל מי שהעביר/ה, ותשובה אליה הולכת לנמען', async () => {
  for (const from of ['פקיד <clerk@bank.example>', 'ישראל <israel@kerenolamhatorah.org>', 'help <help@koh.org.il>']) {
    const { p, e, id } = await setup();
    const before = e.summary(e.get(id));
    await e.forwardMail(id, DANA, { to: 'clerk@bank.example', include: ids(e, id) });
    const f = p.messages.get(p.uid);
    const quoted = `נבדק, הכול תקין\n\nבתאריך יום ה׳, 17 בספט׳ 2026 ב-16:37 מאת KOH Help <dash@example.org>:\n\n> מאת: רחל <rachel@example.com>\n> תאריך: 1.1.2026\n> תרמתי`;
    const r = await p.add(await build({ from, to: 'dash@example.org', subject: 'Re: Fwd: לא קיבלתי קבלה', text: quoted, date: new Date(Date.now() + 5000), inReplyTo: f.messageId, references: [f.messageId] }), ['\\Inbox']);
    e.cache = null;
    assert.strictEqual(e.threads().size, 2, from);
    const t = [...e.threads().values()].find(x => x.raw.includes(r));
    assert.strictEqual(t.assignee, 'dana'); assert.strictEqual(t.status, 'in_progress');
    assert.strictEqual(t.replyTarget.address, r.from.address);
    assert.strictEqual(e.summary(e.get(id)).status, before.status);
    const o = e.detail(e.get(id), DANA);
    assert.deepStrictEqual(o.forwardReplies.map(x => x.id), [t.id]);
    assert.strictEqual(e.detail(t, DANA).forwardedFrom.id, id);
    await e.reply(t.id, DANA, 'תודה', []);
    assert.deepStrictEqual(p.messages.get(p.uid).to, [r.from.address]);
    e.cache = null; assert.strictEqual(e.threads().size, 2);
  }
});

test('בחירת הודעות, בלי קבצים, ובדיקות קלט', async () => {
  const { p, e, id } = await setup();
  const inc = ids(e, id), n = p.uid;
  const bad = (o, status) => assert.rejects(e.forwardMail(id, DANA, { to: 'a@b.co', include: inc, ...o }), x => x.status === status);
  await bad({ to: '' }, 400); await bad({ to: 'nope' }, 400); await bad({ to: 'help@koh.org.il' }, 400); await bad({ to: p.address }, 400);
  await bad({ include: [] }, 400); await bad({ include: ['999'] }, 409);
  await assert.rejects(e.forwardMail(id, RINA, { to: 'a@b.co', include: inc }), x => x.status === 403);   // בטיפול של אחרת – צפייה בלבד
  assert.strictEqual(p.uid, n);
  await e.forwardMail(id, DANA, { to: 'a@b.co', include: [inc[0]], withFiles: false });
  const mail = await simpleParser(lastRaw(p));
  assert.ok(mail.text.includes('תרמתי') && !mail.text.includes('נבדוק ונחזור'));
  assert.ok(!mail.attachments.some(a => a.filename === 'אסמכתא.pdf'));
});

test('קבצים מעל המגבלה – לא נשלח', async () => {
  const { p, e, id } = await setup();
  const m = [...p.messages.values()][0], n = p.uid;
  e.attachment = async () => ({ name: 'x', type: 'a/b', content: Buffer.alloc(19 * 1024 * 1024) });
  assert.ok(m.attachments.length);
  await assert.rejects(e.forwardMail(id, DANA, { to: 'a@b.co', include: ids(e, id) }), x => x.status === 413);
  assert.strictEqual(p.uid, n);
});

test('התכתבות פנימית מסומנת; העברה פשוטה של הלקוח – לא', async () => {
  const p = new FakeProvider(), e = new Engine(p, new Users());
  const hdr = (n, a, b) => `From: ${n} <${a}>\nSent: Monday, November 16, 2026 9:37 AM\nSubject: שאלה\n\n${b}\n\n`;
  const mk = async text => p.add(await build({ from: 'מנהלת <boss@kerenolamhatorah.org>', to: 'help@koh.org.il', subject: 'FW: שאלה ' + p.uid, text, date: ago(1) }), ['\\Inbox']);
  const a = await mk('נא לטפל\n\n' + hdr('Lef', 'lef@koh.org.il', 'מה דעתך?') + hdr('Client', 'c1@example.com', 'שאלה שלי'));
  const b = await mk(hdr('Client', 'c2@example.com', 'שאלה אחרת'));
  const of = r => { const t = [...e.threads().values()].find(x => x.raw.includes(r)); return t.messages; };
  const am = of(a);
  assert.ok(am.filter(m => m.internal).length >= 2, JSON.stringify(am));
  assert.ok(am.filter(m => m.direction === 'in' && m.reconstructed).every(m => !m.internal));
  assert.ok(of(b).every(m => !m.internal));
});

test('הכותרת X-KOH-Forward במייל נכנס – לא נחשבת', async () => {
  const raw = await build({ from: 'x@evil.example', to: 'dash@example.org', subject: 's', text: 't', headers: { 'X-KOH-Forward': '1001' } });
  assert.strictEqual((await parseRaw(raw, { uid: 1, labels: ['\\Inbox'] })).forward, null);
  assert.strictEqual((await parseRaw(raw, { uid: 1, labels: ['\\Sent'] })).forward, '1001');
});
