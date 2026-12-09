// העברה אוטומטית: מיילים שאינם פניות (למשל הקבלה החודשית מ-Render) לא נכנסים לדשבורד,
// אלא נשלחים אוטומטית לכתובת אחרת (ברירת מחדל: israel@kerenolamhatorah.org).
//
// כלל: שולח מהדומיין render.com, או ששם השולח הוא "Render" (גם כשהקבלה נשלחת דרך Stripe),
// ונושא שמכיל receipt / invoice / קבלה / חשבונית. אפשר לשנות במשתני הסביבה (ראו config.js).
// כדי שאי אפשר יהיה "להעלים" פניה ע"י זיוף שולח – נדרש אימות DMARC/DKIM של הדומיין השולח.
//
// מצב כל הודעה נשמר כתווית בג'ימייל:
//   KOH/auto-fwd        – הועברה (לא מוצגת בדשבורד)
//   KOH/auto-fwd-skip   – תאמה את הכלל אבל לא אומתה / ההעברה נכשלה 3 פעמים → נשארת בדשבורד כרגיל
// עד שההודעה מסומנת היא לא מוצגת (כמה שניות אחרי שהגיעה), כדי שלא תקפוץ לצוות לרגע.
const { simpleParser } = require('mailparser');
const config = require('./config');

const DONE = 'KOH/auto-fwd';
const SKIP = 'KOH/auto-fwd-skip';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const domainOf = a => String(a || '').split('@')[1] || '';
const word = w => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu');

// האם ההודעה תואמת את הכלל (לפי שולח + נושא בלבד)
function matches(m) {
  if (!config.AUTO_FORWARD_TO || m.system || m.imported || m.labels.has('\\Sent')) return false;
  const from = m.from || {}, addr = (from.address || '').toLowerCase(), dom = domainOf(addr);
  const fromOk = config.AUTO_FORWARD_FROM.some(e => e.includes('@') ? addr === e : dom === e || dom.endsWith('.' + e))
    || config.AUTO_FORWARD_NAMES.some(n => word(n).test(from.name || ''));
  if (!fromOk) return false;
  const subj = String(m.subject || '');
  return config.AUTO_FORWARD_SUBJECTS.some(s => subj.toLowerCase().includes(s));
}

// מוסתרת מהדשבורד: הועברה, או תואמת ועוד מחכה להעברה (לא סומנה "לא הועבר")
const hidden = m => m.labels.has(DONE) || (!m.labels.has(SKIP) && matches(m));

// אימות שהמייל באמת הגיע מהדומיין שבשורת השולח (Authentication-Results של ג'ימייל)
function authentic(raw, fromAddr) {
  const head = raw.toString('latin1', 0, Math.min(raw.length, 64 * 1024)).split(/\r?\n\r?\n/)[0].replace(/\r?\n[ \t]+/g, ' ');
  const ar = (head.match(/^authentication-results:.*$/gim) || []).join(' ').toLowerCase();
  const dom = domainOf(fromAddr);
  if (!dom) return false;
  const re = d => d.replace(/\./g, '\\.');
  return new RegExp(`dmarc=pass[^;]*header\\.from=${re(dom)}(?![\\w.-])`).test(ar)
    || new RegExp(`dkim=pass[^;]*header\\.(i=@|d=)${re(dom)}(?![\\w.-])`).test(ar);
}

// בניית מייל ההעברה: גוף ההודעה המקורית (HTML אם יש) + כל הקבצים (קבלת ה-PDF)
async function buildForward(raw) {
  const p = await simpleParser(raw, { skipImageLinks: true });
  const from = p.from ? p.from.text : '', to = p.to ? [].concat(p.to).map(x => x.text).join(', ') : '';
  const date = p.date ? p.date.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' }) : '';
  const subject = p.subject || '(ללא נושא)';
  const headText = `---------- הודעה שהועברה אוטומטית מתיבת הפניות ----------\nמאת: ${from}\nתאריך: ${date}\nנושא: ${subject}\nאל: ${to}\n\n`;
  const headHtml = `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:13px;color:#555;border-bottom:1px solid #ddd;padding-bottom:8px;margin-bottom:12px">`
    + `הודעה שהועברה אוטומטית מתיבת הפניות<br>מאת: ${esc(from)}<br>תאריך: ${esc(date)}<br>נושא: ${esc(subject)}<br>אל: ${esc(to)}</div>`;
  const mail = {
    to: config.AUTO_FORWARD_TO,
    subject: `Fwd: ${subject}`,
    text: headText + (p.text || ''),
    attachments: (p.attachments || []).map(a => ({
      filename: a.filename, content: a.content, contentType: a.contentType,
      ...(a.cid ? { cid: a.cid } : {}), ...(a.contentDisposition === 'inline' && a.cid ? { contentDisposition: 'inline' } : {}),
    })),
    headers: { 'X-KOH-AutoForward': '1' },
  };
  if (p.html) mail.html = headHtml + p.html;
  return mail;
}

// מעבר על כל ההודעות שתואמות ועוד לא טופלו (נקרא אחרי כל סנכרון)
async function processAutoForwards(provider, opts = {}) {
  const checkAuth = opts.checkAuth !== false;
  if (provider.autoFwdRunning) { provider.autoFwdAgain = true; return; }
  provider.autoFwdRunning = true;
  provider.autoFwdSent ||= new Set();     // נשלחו בריצה הזו של השרת (אם התווית לא נשמרה – לא שולחים שוב)
  provider.autoFwdTries ||= new Map();
  try {
    do {
      provider.autoFwdAgain = false;
      const todo = [...provider.messages.values()].filter(m => !m.labels.has(DONE) && !m.labels.has(SKIP) && matches(m));
      for (const m of todo) {
        const tag = label => provider.modifyLabels([m.uid], [label], []).catch(e => console.error('[auto-fwd] תווית', m.uid, e.message));
        if (provider.autoFwdSent.has(m.uid)) { await tag(DONE); continue; }
        try {
          const raw = await provider.getRaw(m.uid);
          if (checkAuth && !authentic(raw, m.from.address)) {
            console.log(`[auto-fwd] לא הועבר (אימות השולח נכשל) – נשאר בדשבורד: uid ${m.uid} מ-${m.from.address} "${m.subject}"`);
            await tag(SKIP);
            provider.emit('change');
            continue;
          }
          await provider.send(await buildForward(raw));
          provider.autoFwdSent.add(m.uid);
          console.log(`[auto-fwd] הועבר אל ${config.AUTO_FORWARD_TO}: uid ${m.uid} מ-${m.from.address} "${m.subject}"`);
          await tag(DONE);
        } catch (e) {
          const tries = (provider.autoFwdTries.get(m.uid) || 0) + 1;
          provider.autoFwdTries.set(m.uid, tries);
          console.error(`[auto-fwd] ההעברה נכשלה (ניסיון ${tries}/3): uid ${m.uid}:`, e.message);
          // אחרי 3 כישלונות – ההודעה חוזרת לדשבורד, כדי שלא תלך לאיבוד
          // (עד אז – ניסיון נוסף בכל סנכרון, בערך פעם בדקה)
          if (tries >= 3) { await tag(SKIP); provider.emit('change'); }
        }
      }
    } while (provider.autoFwdAgain);
  } finally { provider.autoFwdRunning = false; }
}

module.exports = { matches, hidden, authentic, buildForward, processAutoForwards, DONE, SKIP };
