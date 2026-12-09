// עדכון תוויות: המצב המקומי מתעדכן מיד, מבוטל אם ג'ימייל דוחה, וסנכרון באמצע לא דורס אותו.
// בלי רשת: לקוח IMAP מדומה.
const test = require('node:test');
const assert = require('node:assert');
const GmailProvider = require('../src/mail/gmail');

function setup() {
  const p = new GmailProvider();
  p.status.connected = true;
  p.knownBoxes = new Set(['KOH/done', 'KOH/track', 'KOH/reopened']);
  p.messages.set(1, { uid: 1, labels: new Set(['\\Inbox', 'KOH/reopened']) });
  p.messages.set(2, { uid: 2, labels: new Set(['\\Inbox']) });
  let release;
  const gate = new Promise(r => { release = r; });
  const calls = [];
  p.client = {
    mailbox: { exists: 2 },
    messageFlagsAdd: async (range, l) => { calls.push(['add', range, l]); await gate; },
    messageFlagsRemove: async (range, l) => { calls.push(['remove', range, l]); },
    mailboxCreate: async () => {},
  };
  return { p, release, calls };
}

test('המצב המקומי מתעדכן מיד, לפני שג׳ימייל מאשר', async () => {
  const { p, release, calls } = setup();
  const pr = p.modifyLabels([1, 2], ['KOH/track'], ['KOH/reopened']);
  assert.ok(p.messages.get(1).labels.has('KOH/track'));
  assert.ok(!p.messages.get(1).labels.has('KOH/reopened'));
  assert.ok(p.messages.get(2).labels.has('KOH/track'));
  assert.strictEqual(p.labelOps.size, 2);
  release();
  await pr;
  assert.deepStrictEqual(calls.map(c => c[0]), ['add', 'remove']);
  assert.strictEqual(p.labelOps.size, 0);
  assert.ok(p.messages.get(1).labels.has('KOH/track'));
});

test('ג׳ימייל דוחה – השינוי מבוטל והשגיאה עוברת הלאה', async () => {
  const { p } = setup();
  p.client.messageFlagsAdd = async () => { throw new Error('boom'); };
  let changed = 0;
  p.on('change', () => changed++);
  await assert.rejects(p.modifyLabels([1], ['KOH/track'], ['KOH/reopened']), /boom/);
  const l = p.messages.get(1).labels;
  assert.ok(!l.has('KOH/track'));
  assert.ok(l.has('KOH/reopened'));
  assert.strictEqual(changed, 1);
  assert.strictEqual(p.labelOps.size, 0);
});

test('סנכרון שקורא תוויות ישנות באמצע העדכון לא דורס אותו', async () => {
  const { p, release } = setup();
  p.maxUid = 2;
  // ג'ימייל עדיין מחזיר את התוויות הישנות (העדכון מחכה בתור)
  p.client.fetch = async function* (range) {
    if (range === '3:*') return;
    yield { uid: 1, labels: ['\\Inbox', 'KOH/reopened'], threadId: 't1' };
    yield { uid: 2, labels: ['\\Inbox'], threadId: 't2' };
  };
  const pr = p.modifyLabels([1], ['KOH/done'], ['KOH/reopened']);
  await p._sync();
  const l = p.messages.get(1).labels;
  assert.ok(l.has('KOH/done'));
  assert.ok(!l.has('KOH/reopened'));
  release();
  await pr;
});

test('בקשת סנכרון בזמן סנכרון רץ – רצה שוב אחריו', async () => {
  const p = new GmailProvider();
  let runs = 0, open;
  p._sync = async () => { runs++; if (runs === 1) await new Promise(r => { open = r; }); };
  const first = p.sync();
  p.sync(); p.sync();          // שתי בקשות באמצע → ריצה נוספת אחת
  open();
  await first;
  await new Promise(r => setImmediate(r));
  await (p.syncing || Promise.resolve());
  assert.strictEqual(runs, 2);
});
