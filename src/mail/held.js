// הודעות שנחסמו ב-Mimecast ("You have new held messages"):
// Mimecast שולח מייל (Digest) עם רשימת המיילים שנחסמו, ולכל אחד קישורים: Release / Permit / Block.
// בגרסת הטקסט של המייל הקישורים נראים כשורות ארוכות של כתובות – ולכן בדשבורד אי אפשר היה להבין מה ללחוץ.
// כאן מפרקים את ה-HTML של המייל לרשימה: לכל מייל חסום – מאת, נושא, תאריך, והפעולות האפשריות עם הקישור שלהן.
//
// בטיחות: רק קישורי https לשרתים של Mimecast (MIMECAST_HOSTS) נחשבים פעולות. מייל מזויף שנראה כמו
// הודעת חסימה, עם קישורים לאתר אחר, לא יקבל כפתורים – הוא מוצג כרגיל כטקסט.
const { parseDocument } = require('htmlparser2');

const HOSTS = (process.env.MIMECAST_HOSTS || 'mimecast.com,mimecast-offshore.com')
  .toLowerCase().split(',').map(s => s.trim()).filter(Boolean);

function allowedUrl(href) {
  let u;
  try { u = new URL(String(href || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase();
  if (!HOSTS.some(h => host === h || host.endsWith('.' + h))) return null;
  return u.href;
}

// טקסט הקישור → סוג הפעולה. "... All" = פעולה על כל הרשימה (לא משויכת למייל אחד)
const KINDS = [
  ['release', /^(release|שחרר|שחרור)$/],
  ['permit', /^(permit|allow|אשר|אישור|התר|היתר)$/],
  ['block', /^(block|חסום|חסימה)$/],
  ['reject', /^(reject|דחה|דחייה)$/],
];
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
function actionOf(text) {
  let t = norm(text).toLowerCase().replace(/[|•·:]+/g, '').trim();
  let all = false;
  const m = /^(.+?)\s+(all|הכול|הכל|את הכול|את הכל)$/.exec(t) || /^(.+?)\s+all messages$/.exec(t);
  if (m) { all = true; t = m[1].trim(); }
  for (const [kind, re] of KINDS) if (re.test(t)) return { kind, all };
  return null;
}
const isPortal = text => /portal|פורטל|personal on-?hold/i.test(norm(text));

// כותרות עמודות וטקסט קבוע שלא שייכים לפרטי המייל
const HEADER = /^(from|sender|to|subject|date|received|time|size|reason|route|status|actions?|מאת|שולח|אל|נושא|תאריך|התקבל|שעה|גודל|סיבה|פעולות?)$/i;
const PUNCT = /^[\s|•·:\-–—,.]*$/;

const BLOCK_TAGS = new Set(['td', 'th', 'tr', 'table', 'tbody', 'thead', 'p', 'div', 'br', 'li', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'center', 'section']);
const SKIP_TAGS = new Set(['script', 'style', 'head', 'title']);

// מעבר על ה-HTML לפי הסדר: קטעי טקסט (תאים), קישורים, וגבולות בין תאים
function tokens(html) {
  const doc = parseDocument(String(html), { decodeEntities: true });
  const out = [];
  let buf = '';
  const flush = () => { const t = norm(buf); if (t) out.push({ type: 'text', text: t }); buf = ''; };
  const textOf = n => n.type === 'text' ? n.data : (n.children || []).map(textOf).join('');
  const walk = n => {
    for (const c of n.children || []) {
      if (c.type === 'text') { buf += c.data; continue; }
      if (c.type !== 'tag' && c.type !== 'script' && c.type !== 'style') continue;
      const tag = c.name.toLowerCase();
      if (SKIP_TAGS.has(tag)) continue;
      if (tag === 'a') {
        const text = norm(textOf(c));
        const act = actionOf(text);
        const url = allowedUrl(c.attribs && c.attribs.href);
        if (url && (act || isPortal(text))) { flush(); out.push({ type: 'link', text, url, act, portal: !act }); }
        else buf += ' ' + text + ' ';
        continue;
      }
      if (BLOCK_TAGS.has(tag)) { flush(); walk(c); flush(); }
      else walk(c);
    }
  };
  walk(doc);
  flush();
  return out;
}

const looksDate = s => /\d/.test(s) && (/\d{1,2}[:/.-]\d{1,2}/.test(s) || /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(s));
const EMAIL = /[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,6}/;

// פרטי המייל החסום מתוך התאים שלפני הקישורים שלו
function details(cells) {
  cells = cells.filter(c => !PUNCT.test(c) && !HEADER.test(c.replace(/:$/, '')) && c.length <= 400).slice(-4);
  let from = '', date = '', rest = [];
  for (const c of cells) {
    if (!from && EMAIL.test(c)) from = c;
    else if (!date && looksDate(c) && c.length <= 60) date = c;
    else rest.push(c);
  }
  const subject = rest.sort((a, b) => b.length - a.length)[0] || '';
  return { from, subject, date };
}

// מחזיר { items: [{ from, subject, date, actions: [{ kind, label, url }] }], all: [...], portal } או null
function detect(html) {
  if (!html || !/mimecast/i.test(html)) return null;
  let toks;
  try { toks = tokens(html); } catch { return null; }
  const items = [], all = [];
  let portal = null, cells = [], cur = null;
  for (const t of toks) {
    if (t.type === 'text') {
      if (PUNCT.test(t.text)) continue;   // "|" בין הקישורים – לא מפריד בין מיילים
      cells.push(t.text); cur = null;
      continue;
    }
    if (t.portal) { if (!portal) portal = t.url; continue; }
    const a = { kind: t.act.kind, label: t.text, url: t.url };
    if (t.act.all) { if (!all.some(x => x.kind === a.kind)) all.push(a); cells = []; cur = null; continue; }
    if (!cur) { cur = { ...details(cells), actions: [] }; items.push(cur); cells = []; }
    if (!cur.actions.some(x => x.kind === a.kind)) cur.actions.push(a);
  }
  if (!items.length) return null;
  return { items: items.slice(0, 200), all, portal };
}

module.exports = { detect, allowedUrl, actionOf };
