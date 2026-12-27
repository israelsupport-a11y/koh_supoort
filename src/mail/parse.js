// המרת מייל גולמי (MIME) לרשומה שהמערכת עובדת איתה.
const { simpleParser } = require('mailparser');
const { isSignature } = require('./signature');
const bounce = require('./bounce');
const held = require('./held');

// מפריד בין הטקסט החדש לבין ההודעה המצוטטת (תשובה על מייל קודם)
// (בלי \s שחוצה שורות ובלי חזרות מקוננות – כדי שמייל ארוך לא יקפיא את השרת)
const QUOTE_MARKERS = [
  /^[ \t]*(בתאריך|ב-?[ \t]?\d).{0,120}(מאת|כתב\/ה|כתבה|כתב|<[^>\n]{1,200}@[^>\n]{1,200}>)[ \t]*:?[ \t]*$/m,
  /^[ \t]*On .{0,200}wrote:[ \t]*$/m,
  /^[ \t]*-{2,}[ \t]*(Original Message|הודעה מקורית|Forwarded message|הודעה שהועברה)[ \t]*-{2,}/mi,
  // Outlook – גם בגרסה עם כוכביות של הדגשה: *מאת:* ... *נשלח:*
  /^[ \t]*\*?(From|מאת)\*?[ \t]*:\*?[^\n]+\n[ \t]*\*?(Sent|Date|נשלח|תאריך)\*?[ \t]*:/mi,
  // Gmail בעברית כשהכתובת נשברת לשורה הבאה: "בתאריך יום ג׳, 22 בספט׳ 2026 ב-23:30 מאת שם <x@y\n>:"
  /^[ \t]*בתאריך[^\n]{0,160}\d{1,2}:\d{2}[^\n]{0,40}מאת[^\n]{0,250}$/m,
  // Gmail באנגלית כש-"wrote:" נשבר לשורה הבאה
  /^[ \t]*On [^\n]{0,200}\n[^\n]{0,200}wrote:[ \t]*$/m,
  // קו מפריד של Outlook לפני כותרות ההודעה המקורית
  /^[ \t]*-{20,}[ \t]*\n[ \t]*\*?(From|מאת)/mi,
  /^_{10,}[ \t]*$/m,
];

// מיקום ה-\n שלפני גוש השורות המצוטטות (>) שבסוף הטקסט, או -1
function trailingQuoteIndex(text) {
  const lines = text.split('\n');
  let i = lines.length;
  while (i > 0 && !lines[i - 1].trim()) i--;
  let j = i;
  while (j > 0 && lines[j - 1].startsWith('>')) j--;
  if (j === i) return -1;
  if (j === 0) return i >= 2 ? lines[0].length : -1;   // הכול מצוטט – כמו ההתנהגות הקודמת
  let pos = -1;
  for (let k = 0; k < j; k++) pos += lines[k].length + 1;
  return pos;
}

// הסרת חתימה: מהשורה "-- " (המפריד הסטנדרטי) ועד הסוף
function stripSignature(text) {
  const lines = text.split('\n');
  const i = lines.findIndex(l => l === '-- ' || l === '--');
  return i < 0 ? text : lines.slice(0, i).join('\n').trim();
}

function splitQuoted(text) {
  text = (text || '').replace(/\r\n/g, '\n').replace(/[\u200e\u200f\u202a\u202b\u202c]/g, '');
  let cut = -1;
  for (const re of QUOTE_MARKERS) {
    const m = re.exec(text);
    if (m && (cut < 0 || m.index < cut)) cut = m.index;
  }
  // שורות שמתחילות ב-> ברצף עד הסוף (סריקת שורות – ביטוי רגולרי כאן נתקע על מיילים מסוימים ומקפיא את השרת)
  const gt = trailingQuoteIndex(text);
  if (gt >= 0 && (cut < 0 || gt < cut)) cut = gt;
  if (cut <= 0) return { body: stripSignature(text.trim()) || text.trim(), quoted: null };
  const body = stripSignature(text.slice(0, cut).trim());
  const quoted = stripSignature(text.slice(cut).trim());
  if (!body) return { body: stripSignature(text.trim()) || text.trim(), quoted: null };
  return { body, quoted };
}

// אם מייל הועבר ידנית (Fwd) מכתובת מעבירה – חילוץ הפונה המקורי מתוך הגוף
function extractForwardedSender(text) {
  // שורת From/מאת הראשונה, ואז חילוץ הכתובת מתוכה (בשלבים – בלי ביטוי רגולרי שיכול להיתקע)
  const line = /^[ \t]*(?:From|מאת)[ \t]*:([^\n]*)/im.exec(text || '');
  if (!line) return null;
  const rest = line[1].slice(0, 400);
  const em = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,6}/.exec(rest);
  if (!em) return null;
  const name = rest.slice(0, em.index).replace(/[<"\s]+$/, '').replace(/^[\s"]+/, '').trim();
  if (/[<"]/.test(name)) return null;
  return { name: name || em[0], address: em[0].toLowerCase() };
}

const addr = a => (a && a.value && a.value[0]) ? { name: a.value[0].name || a.value[0].address, address: (a.value[0].address || '').toLowerCase() } : { name: '', address: '' };

// כל הקבצים – כולל תמונות שהודבקו בתוך גוף ההודעה (multipart/related עם cid).
// בעבר סוננו החוצה, ולכן צילום מסך מודבק לא הופיע בכלל. מדלגים רק על לוגואים זעירים של חתימה.
// גם תמונת החתימה של הדשבורד (signature.js) לא מוצגת כקובץ.
const fileParts = p => (p.attachments || []).filter(a => !(a.related && a.contentDisposition !== 'attachment' && (a.size || 0) < 4096) && !isSignature(a));

// כותרות X-KOH-* נכתבות רק ע"י הדשבורד – אבל כל שולח יכול להוסיף אותן למייל שהוא שולח לתיבה.
// לכן מאמינים להן רק כשתווית בג'ימייל מוכיחה שההודעה נכתבה ע"י השרת (תוויות קובע רק מי שמחובר לתיבה):
//   X-KOH-System / X-KOH-Note – רק עם התווית KOH-System (מצב, ארכיון, קבצים של הערות)
//   X-KOH-Import             – רק עם התווית KOH/import (הודעות שהייבוא עצמו שמר)
//   X-KOH-Author / Outbound / Forward – רק בהודעה שנשלחה מהתיבה (\Sent)
// בלי זה, מייל מבחוץ עם X-KOH-System: state היה יכול להחליף את רשימת המשתמשים והסיסמאות.
const SYSTEM_LABEL = 'KOH-System';
const IMPORT_LABEL = 'KOH/import';
function trustedHeaders(h, labels) {
  const sys = labels.has(SYSTEM_LABEL), sent = labels.has('\\Sent');
  return {
    system: sys ? h('x-koh-system') : null,
    note: sys ? h('x-koh-note') : null,
    imported: labels.has(IMPORT_LABEL) && !!h('x-koh-import'),
    author: sent ? h('x-koh-author') : null,
    outbound: sent ? h('x-koh-outbound') : null,
    forward: sent ? h('x-koh-forward') : null,
  };
}

async function parseRaw(raw, meta = {}) {
  const p = await simpleParser(raw, { skipImageLinks: true, skipTextToHtml: true });
  let text = p.text || '';
  if (!text && p.html) text = String(p.html).replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const { body, quoted } = splitQuoted(text);
  const refs = p.references ? (Array.isArray(p.references) ? p.references : [p.references]) : [];
  const h = k => { const v = p.headers.get(k); return v == null ? null : String(v); };
  const labels = new Set(meta.labels || []);
  const koh = trustedHeaders(h, labels);
  // מייל חוזר (הודעת אי-מסירה) – משויך אחר כך למייל המקורי שנשלח מהדשבורד
  const b = koh.system ? null : bounce.detect(p, text);
  return {
    uid: meta.uid,
    threadId: meta.threadId ? String(meta.threadId) : null,
    labels,
    date: (p.date || meta.internalDate || new Date()).toISOString(),
    messageId: p.messageId || null,
    inReplyTo: p.inReplyTo || null,
    references: refs,
    from: addr(p.from),
    replyTo: p.replyTo ? addr(p.replyTo) : null,
    to: [p.to, p.cc].filter(Boolean).flatMap(x => [].concat(x)).flatMap(t => t.value).map(v => (v.address || '').toLowerCase()),
    subject: p.subject || '(ללא נושא)',
    body, quoted, fullText: text,
    route: [h('return-path'), h('x-forwarded-for'), h('x-forwarded-to'), h('x-original-to'), h('delivered-to')].filter(Boolean).join(' ').toLowerCase(),
    author: koh.author,
    system: koh.system,
    // טוען/ת שהיא הודעת מצב, אבל בלי התווית – לא נטענת (ראו gmail.loadState)
    claimsState: !koh.system && h('x-koh-system') === 'state',
    note: koh.note,
    imported: koh.imported,
    // מייל חדש שנשלח יזום מהדשבורד ('done' / 'track') + שם הנמען (לתצוגה כ"פונה")
    outbound: koh.outbound,
    // הועבר במייל מתוך פניה (המזהה שלה) – לא תשובה ללקוח (ראו forward.js)
    forward: koh.forward,
    toName: p.to && [].concat(p.to)[0] && [].concat(p.to)[0].value[0] ? [].concat(p.to)[0].value[0].name || '' : '',
    bounce: b,
    // הודעת חסימה של Mimecast – רשימת המיילים שנחסמו עם קישורי השחרור (ראו held.js)
    held: koh.system || b ? null : held.detect(p.html),
    attachments: b ? [] : fileParts(p).map((a, i) => ({
      index: i, name: a.filename || `קובץ-${i + 1}`, type: a.contentType, size: a.size, inline: !!a.related,
    })),
  };
}

async function extractAttachment(raw, index) {
  const p = await simpleParser(raw);
  const list = fileParts(p);
  const a = list[index];
  if (!a) return null;
  return { name: a.filename || `קובץ-${index + 1}`, type: a.contentType, content: a.content };
}

// כל הקבצים במייל, מפוענחים, באותו סדר של index (לשמירה ב-attcache)
async function attachmentList(raw) {
  const p = await simpleParser(raw);
  return fileParts(p).map((a, i) => ({ name: a.filename || `קובץ-${i + 1}`, type: a.contentType, content: a.content }));
}

async function allAttachments(raw) {
  const p = await simpleParser(raw);
  return fileParts(p)
    .map(a => ({ filename: a.filename, contentType: a.contentType, content: a.content }));
}

module.exports = { parseRaw, splitQuoted, extractForwardedSender, extractAttachment, attachmentList, allAttachments };
