// שחרור אוטומטי של מיילים שנחסמו ב-Mimecast.
//
// Mimecast חוסם בטעות את המיילים שמגיעים ל-help@, ושולח הודעת "You have new held messages" (Digest)
// עם קישור "Release" לכל מייל. במקום שהצוות ילחץ ידנית – השרת "לוחץ" בעצמו על קישור השחרור
// של כל מייל חדש (מלפני פחות מ-14 יום), והמייל המקורי מגיע לתיבה ולדשבורד כרגיל.
//
// - רק "Release" (שחרור המייל הזה). לא "Permit" – כדי לא להכניס שולחים לרשימת ההיתר של Mimecast.
// - רק קישורי https לשרתים של Mimecast (ראו held.js → allowedUrl), גם בהפניות (redirect).
// - כל קישור נפתח פעם אחת בלבד. מייל שמישהו מהצוות כבר לחץ עליו – לא נפתח שוב.
// - הודעת ה-Digest מוסתרת מהדשבורד רק אם Mimecast אישר את השחרור של כל המיילים שבה.
//   אחרת (לא אושר / נכשל) – היא מוצגת כרגיל, עם כפתורי השחרור הידניים והסבר מה קרה.
//
// מצב כל הודעת Digest נשמר כתווית בג'ימייל:
//   KOH/held-auto        – כל המיילים בה שוחררו (מוסתרת)
//   KOH/held-auto-skip   – נוסה ולא הכול אושר → מוצגת בדשבורד
// כיבוי: MIMECAST_AUTO_RELEASE=0
const config = require('./config');
const held = require('./mail/held');

const DONE = 'KOH/held-auto';
const SKIP = 'KOH/held-auto-skip';
const FRESH_MS = 14 * 864e5;           // אחרי 14 יום הקישורים של Mimecast כבר לא עובדים
const GAP_MS = +(process.env.MIMECAST_RELEASE_GAP_MS || 1500);   // הפסקה בין בקשות
const TIMEOUT_MS = 20000;
const MAX_TRIES = 3;

const enabled = () => config.MIMECAST_AUTO_RELEASE;
const fresh = m => Date.now() - Date.parse(m.date) <= FRESH_MS;
const candidate = m => !!(m.held && !m.system && !m.labels.has('\\Sent') && !m.labels.has('\\Draft') && !m.imported);
// מוסתרת: שוחררה במלואה, או ממתינה לשחרור (כמה שניות), כדי שלא תקפוץ לצוות לרגע
const hidden = m => candidate(m) && (m.labels.has(DONE) || (enabled() && !m.labels.has(SKIP) && fresh(m)));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const pageText = html => String(html || '')
  .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// מה Mimecast ענה. 'ok' רק כשהדף אומר במפורש שהמייל שוחרר.
const NEG = /expired|invalid|error|fail|unable|not (be )?(found|valid|available)|already|denied|forbidden|log ?in|sign ?in|password|פג תוקף|שגיאה|נכשל|כבר/i;
const POS = /releas(ed|ing)|has been (sent|delivered)|success|שוחרר|נשלח/i;
function verdict(status, text) {
  if (status < 200 || status >= 300) return 'fail';
  if (NEG.test(text)) return 'unclear';
  return POS.test(text) ? 'ok' : 'unclear';
}

// פתיחת קישור השחרור (כמו לחיצה בדפדפן). עוקב אחרי הפניות רק לשרתים של Mimecast.
let fetchImpl = (...a) => fetch(...a);
async function open(url) {
  let u = held.allowedUrl(url);
  for (let hop = 0; hop < 6 && u; hop++) {
    const r = await fetchImpl(u, {
      redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'Mozilla/5.0 (KOH dashboard; auto-release)', Accept: 'text/html,*/*' },
    });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      const next = held.allowedUrl(new URL(r.headers.get('location'), u).href);
      if (!next) return { status: r.status, text: 'redirect outside mimecast', verdict: 'unclear' };
      u = next; continue;
    }
    const body = (await r.text()).slice(0, 200000);
    const text = pageText(body).slice(0, 300);
    return { status: r.status, text, verdict: verdict(r.status, pageText(body)) };
  }
  return { status: 0, text: 'too many redirects', verdict: 'unclear' };
}

const REASON = {
  ok: 'שוחרר אוטומטית',
  unclear: 'נשלחה בקשת שחרור אוטומטית, אבל Mimecast לא אישר שהמייל שוחרר',
  fail: 'השחרור האוטומטי נכשל',
  none: 'אין במייל הזה קישור שחרור – צריך לטפל ידנית',
};

class HeldReleaser {
  constructor(engine) {
    this.e = engine;
    this.busy = false;
    this.again = false;
    this.results = new Map();   // ref → { verdict, at, status, text } – בזיכרון, כדי לא לפתוח קישור פעמיים
    this.tries = new Map();
    const kick = () => setTimeout(() => this.run().catch(e => console.error('[held-auto]', e.message)), 3000);
    engine.p.on('ready', kick);
    engine.p.on('change', kick);
  }

  // מיילים שמישהו כבר לחץ עליהם ידנית ("שחרור"/"אישור"/"חסימה") – לא נוגעים
  manualRefs() {
    return new Set(this.e.log.filter(x => x.action === 'held' && !x.auto && x.ref).map(x => x.ref.split(':').slice(0, 2).join(':')));
  }

  async run() {
    if (!enabled() || !this.e.stateLoaded) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true;
    try {
      do {
        this.again = false;
        const todo = [...this.e.p.messages.values()].filter(m => candidate(m) && fresh(m) && !m.labels.has(DONE) && !m.labels.has(SKIP));
        for (const m of todo) await this.handle(m);
      } while (this.again);
    } finally { this.busy = false; }
  }

  async handle(m) {
    const manual = this.manualRefs();
    const out = [];
    let retryLater = false;
    for (const [i, it] of m.held.items.entries()) {
      const ref = `${m.uid}:${i}`;
      if (manual.has(ref)) { out.push({ i, it, verdict: 'manual' }); continue; }
      let r = this.results.get(ref);
      if (!r) {
        const a = it.actions.find(x => x.kind === 'release');
        if (!a) r = { verdict: 'none' };
        else {
          try {
            r = await open(a.url);
            console.log(`[held-auto] ${r.verdict} (HTTP ${r.status}) uid ${m.uid} #${i} מ-${it.from} "${it.subject}" – ${r.text.slice(0, 160)}`);
          } catch (err) {
            const n = (this.tries.get(ref) || 0) + 1;
            this.tries.set(ref, n);
            console.error(`[held-auto] שגיאה (ניסיון ${n}/${MAX_TRIES}) uid ${m.uid} #${i}:`, err.message);
            if (n < MAX_TRIES) { retryLater = true; continue; }
            r = { verdict: 'fail', status: 0, text: err.message };
          }
          await sleep(GAP_MS);
        }
        r.at = new Date().toISOString();
        this.results.set(ref, r);
      }
      out.push({ i, it, ...r });
    }
    if (retryLater) return;   // ננסה שוב בסנכרון הבא (בערך דקה)

    const allOk = out.every(x => x.verdict === 'ok' || x.verdict === 'manual');
    try { await this.e.p.modifyLabels([m.uid], [allOk ? DONE : SKIP], []); }
    catch (err) { console.error('[held-auto] תווית', m.uid, err.message); }
    this.e.cache = null;
    if (!allOk) this.e.p.emit('change');

    // רישום ביומן של הפניה (כשההודעה מוצגת – כדי שהצוות יראה מה שוחרר ומה לא)
    const t = [...this.e.threads().values()].find(x => x.raw && x.raw.some(r => r.uid === m.uid));
    const tid = t ? t.id : m.threadId;
    for (const x of out) {
      if (x.verdict === 'manual') continue;
      const desc = [x.it.from, x.it.subject].filter(Boolean).join(' · ').slice(0, 160);
      this.e.log.push({ t: tid, at: x.at || new Date().toISOString(), user: null, action: 'held', auto: true, result: x.verdict,
        text: `${REASON[x.verdict] || x.verdict}${desc ? ` – ${desc}` : ''}`, ref: `${m.uid}:${x.i}:release` });
    }
    this.e.saveStateSoon();
  }
}

module.exports = { HeldReleaser, hidden, verdict, DONE, SKIP, _setFetch: f => { fetchImpl = f; } };
