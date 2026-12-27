/* דשבורד ניהול פניות – צד לקוח */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

const STATUS = { new: 'חדשה', in_progress: 'בטיפול', handled: 'טופלה', escalated: 'הועברה למנהל', ignored: 'הוסתרה' };
const STATUS_COLOR = { new: 'var(--blue)', in_progress: 'var(--amber)', handled: 'var(--green)', tracking: 'var(--teal)', escalated: 'var(--violet)', ignored: '#b5bad0' };
// טופלה מתחלקת לשתיים: הושלם (ברירת מחדל) / במעקב (הנציגה סימנה שמחכים ללקוח)
const doneText = it => it.tracking ? 'טופלה · במעקב' : 'טופלה · הושלם';
const stKey = it => it.status === 'handled' && it.tracking ? 'tracking' : it.status;
const daysSince = iso => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86400e3));
const trackAge = iso => { const n = daysSince(iso); return n === 0 ? 'נענתה היום' : n === 1 ? 'ממתינה יום אחד' : `ממתינה ${n} ימים`; };
// צבע קבוע לכל חבר צוות לפי סדר ההוספה (לא לפי דירוג) – פלטה שנבדקה לעיוורון צבעים על הרקע הכהה
const TEAM_COLORS = ['#6fa3ea', '#e48c5c', '#5cc48d', '#ddb04f', '#d57caa', '#93bc6c', '#9d8ef2', '#e47d7d'];  // גוונים חיים, תואמים לערכת שחור-זהב
// אייקוני קו שקטים (במקום אימוג׳י)
const ICONS = {
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  translate: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  ret: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  clip: '<path d="m21 11-8.6 8.6a5 5 0 0 1-7-7l8.5-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.3-2.3l7.9-7.9"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
  fwd: '<path d="m14 6 6 5-6 5"/><path d="M20 11H10a6 6 0 0 0-6 6v2"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  trash: '<path d="M4.5 7h15"/><path d="M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2"/><path d="M6.5 7l.8 11.6A2 2 0 0 0 9.3 20.5h5.4a2 2 0 0 0 2-1.9L17.5 7"/><path d="M10.2 10.5v6M13.8 10.5v6"/>',
  bounce: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6"/><path d="M12 16.5v.5"/>',
  // כמו כפתורי החלון: ריבוע = הגדלה, שני ריבועים חופפים = חזרה לגודל רגיל
  expand: '<rect x="4.5" y="4.5" width="15" height="15" rx="1.5"/>',
  shrink: '<rect x="3.5" y="8" width="12.5" height="12.5" rx="1.5"/><path d="M8 8V5a1.5 1.5 0 0 1 1.5-1.5H19A1.5 1.5 0 0 1 20.5 5v9.5A1.5 1.5 0 0 1 19 16h-3"/>',
};
const ic = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
const isMgr = () => !!(S.me && S.me.manager);
// תצוגות לפי תפקיד: [מפתח, שם, מונה]
function viewTabs() {
  const c = S.counts;
  // "הכל" – כל הפניות שמותר לי לראות, בכל הסטטוסים. החיפוש עובר אליה אוטומטית.
  if (!isMgr()) return [['all', 'הכל', c.all], ['open', 'פניות כלליות', c.general], ['mine', 'הפניות שלי', c.mine, c.mineReturned]];
  return [['all', 'הכל', c.all], ['open', 'כל הפתוחות', c.open], ['mine', 'הפניות שלי', c.mine, c.mineReturned], ['escalated', 'הועבר למנהל', c.escalatedOpen],
    ['overdue', 'ממתינות זמן רב', c.overdue],
    // מופיע רק כשיש מיילים שלא הגיעו ליעד (או כשהתצוגה פתוחה)
    ...(c.bounced || S.view === 'bounced' ? [['bounced', 'לא הגיעו ליעד', c.bounced]] : []), ['handled', 'טופלו – הושלם', c.handled], ['tracking', 'טופלו – במעקב', c.tracking], ['ignored', 'הוסתרו', c.ignored]];
}
const SUBS = [['open', 'לטיפול'], ['returned', 'חוזרות'], ['overdue', 'ממתינות'], ['done', 'הושלמו'], ['tracking', 'במעקב']];
const RANGES = [['', 'הכל'], ['0', 'היום'], ['6', '7 ימים'], ['29', '30 ימים']];
// מסך מזכירה אצל המנהל: "טיפלה ב…" לפי טווח (אותה ספירה כמו בטבלת ניהול מענה)
const WRANGES = [['0', 'היום', 'today'], ['1', 'אתמול', 'yesterday'], ['6', '7 ימים', 'week'], ['29', '30 ימים', 'month30'], ['month', 'החודש', 'thisMonth']];
const NOW_SUBS = [['open', 'בטיפול'], ['returned', 'חוזרות'], ['overdue', 'ממתינות'], ['tracking', 'במעקב']];
function wrParams() {
  const w = S.wr || { preset: '0' }, today = daysBack(0);
  if (w.preset === 'custom') return { from: w.from || today, to: w.to || today };
  if (w.preset === 'month') return { from: today.slice(0, 8) + '01', to: today };
  if (w.preset === '1') return { from: daysBack(1), to: daysBack(1) };
  return { from: daysBack(+w.preset), to: today };
}
const isWorked = () => S.view === 'member' && S.sub === 'worked';
function wrLabel() {
  const w = S.wr || { preset: '0' };
  const r = WRANGES.find(x => x[0] === w.preset);
  if (r) return r[0] === '0' ? 'היום' : r[0] === '1' ? 'אתמול' : r[0] === 'month' ? 'החודש' : `ב-${r[1]} האחרונים`;
  const { from, to } = wrParams(), f = d => d.split('-').reverse().slice(0, 2).map(Number).join('/');
  return from === to ? `ב-${f(from)}` : `בין ${f(from)} ל-${f(to)}`;
}
const CUST_COLORS = ['#3b6cf6', '#7c4dff', '#0f9f8f', '#e8488a', '#f08c1a', '#0ea5e9', '#16a36a', '#c2410c'];


const S = {
  cfg: null, me: null, view: 'open', sub: 'open', done: false, member: null, range: '', wr: { preset: '0' }, workedCounts: null, screen: 'inbox', category: null, q: '', byCategory: {}, subCounts: null, noteDraft: {}, pushTo: {}, pushMgrOpen: {}, catsOpen: false, wide: ls.get('koh.wide', false), pushOpen: ls.get('koh.pushOpen', false), sideCatsOpen: ls.get('koh.sideCats', false),
  items: [], counts: {}, status: {}, selId: null, detail: null, filesBy: {}, drafts: {}, toBy: {}, quoteBy: {}, sending: null, sendErr: {}, sentOk: {}, tr: {}, trOrig: {}, delAsk: null, delThreadAsk: null,
  seen: ls.get('koh.seen', {}),
};

// ---------- helpers ----------
async function api(path, opts = {}) {
  const headers = {};
  if (opts.json) { headers['content-type'] = 'application/json'; opts.body = JSON.stringify(opts.json); }
  let res;
  try { res = await fetch('/api' + path, { method: opts.method || 'GET', headers, body: opts.body, credentials: 'same-origin' }); }
  catch { throw new Error('אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.'); }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && path !== '/login') { showLogin(); throw new Error((data && data.error) || 'יש להתחבר מחדש'); }
  if (!res.ok) throw new Error(httpError(res.status, data));
  return data || {};
}

function httpError(status, data) {
  if (data && data.error) return data.error;
  if (status === 413) return 'הקבצים גדולים מדי לשליחה.';
  if (status === 418) return 'הבקשה נחסמה בדרך לשרת – כנראה ע״י סינון האינטרנט או תוסף בדפדפן (418).';
  if (status >= 502 && status <= 504) return 'השרת לא הגיב בזמן (ייתכן שהוא מתעורר משינה). נסו שוב בעוד דקה.';
  return `שגיאה בתקשורת עם השרת (${status}).`;
}

// הודעות קופצות: הצלחה נעלמת מהר, שגיאה נשארת עד שסוגרים (או 10 שניות)
const TOAST_ICON = { ok: '✓', err: '!', info: 'i', wait: '' };
function toast(msg, kind = 'info', ms) {
  const box = $('#toasts');
  const life = ms ?? (kind === 'err' ? 10000 : kind === 'wait' ? 0 : 3500);
  // אותה הודעה כבר מוצגת – לא מוסיפים עוד אחת, רק מעדכנים מונה ומאריכים את הזמן
  if (kind !== 'wait') {
    const dup = [...box.children].find(t => !t.classList.contains('out') && t.dataset.kind === kind && t.dataset.msg === msg);
    if (dup) {
      dup._n = (dup._n || 1) + 1;
      dup.querySelector('.t-n').textContent = '×' + dup._n;
      dup.classList.remove('bump'); void dup.offsetWidth; dup.classList.add('bump');
      if (life) { clearTimeout(dup._timer); dup._timer = setTimeout(dup._close, life); }
      return dup._api;
    }
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.dataset.kind = kind; t.dataset.msg = msg;
  t.setAttribute('role', kind === 'err' ? 'alert' : 'status');
  t.innerHTML = `<span class="t-ic">${kind === 'wait' ? '<span class="spin"></span>' : TOAST_ICON[kind] || 'i'}</span><span class="t-msg">${esc(msg)}</span><span class="t-n"></span><button class="t-x" title="סגירה">✕</button>`;
  const close = () => { clearTimeout(t._timer); t.classList.add('out'); setTimeout(() => t.remove(), 220); };
  t._close = close;
  t.querySelector('.t-x').onclick = close;
  box.appendChild(t);
  while (box.children.length > 3) { const kids = [...box.children]; (kids.find(k => k !== t && k.dataset.kind !== 'err' && k.dataset.kind !== 'wait') || kids[0]).remove(); }
  if (life) t._timer = setTimeout(close, life);
  t._api = { close, set(m, k) { t.className = 'toast ' + k; t.dataset.kind = k; t.dataset.msg = m; t.querySelector('.t-msg').textContent = m; t.querySelector('.t-ic').innerHTML = TOAST_ICON[k] || 'i'; clearTimeout(t._timer); t._timer = setTimeout(close, k === 'err' ? 10000 : 3500); } };
  return t._api;
}

const initials = n => { const w = String(n || '?').replace(/["'<>]/g, '').trim().split(/\s+/); return (w[0]?.[0] || '?') + (w[1]?.[0] || ''); };
const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const custColor = key => CUST_COLORS[hash(key) % CUST_COLORS.length];
const teamColor = key => { const i = (S.cfg?.team || []).findIndex(u => u.key === key); return TEAM_COLORS[(i < 0 ? hash(key || '') : i) % TEAM_COLORS.length]; };
const teamName = key => (S.cfg?.team || []).find(u => u.key === key)?.name || key;
const ilDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const daysBack = n => ilDay(new Date(Date.now() - n * 864e5));
function waitText(iso) {
  const h = Math.floor((Date.now() - Date.parse(iso)) / 3600e3);
  return h >= 48 ? `ממתינה ${Math.floor(h / 24)} ימים` : `ממתינה ${h} שע׳`;
}
const avatar = (name, color, cls = '') => `<span class="avatar ${cls}" style="--c:${color}">${esc(initials(name))}</span>`;
const catOf = k => S.cfg.categories.find(c => c.key === k) || { key: k, name: k, color: '#64748b' };
const catPill = k => { const c = catOf(k); return `<span class="cat" style="--c:${c.color}">${esc(c.name)}</span>`; };

function fmtTime(iso) {
  const d = new Date(iso), now = new Date();
  const hm = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  const diff = dayDiff(d, now);
  if (diff === 0) return hm;
  if (diff === 1) return 'אתמול';
  if (diff < 7) return d.toLocaleDateString('he-IL', { weekday: 'long' });
  return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });
}
const dayDiff = (a, b) => Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5);
function dayLabel(iso) {
  const d = new Date(iso), diff = dayDiff(d, new Date());
  if (diff === 0) return 'היום';
  if (diff === 1) return 'אתמול';
  return d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });
}
const hm = iso => new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
const whenText = iso => `${dayLabel(iso)} ${hm(iso)}`;
// מייל שחזר: באנר ברור בראש הפניה (למי, למה, ומה לעשות). אחרי "ראיתי" – שורה שקטה אחת.
function bounceAlert(d) {
  const b = d.bounced;
  if (!b) return '';
  const to = (b.to || []).join(', ');
  const toHtml = to ? ` <span class="ba-to" dir="ltr">${esc(to)}</span>` : '';
  if (b.seen) return `<div class="bounce-quiet">${ic('bounce')}<span>המייל האחרון לא הגיע ליעד${toHtml} · ${esc(b.reason)}</span></div>`;
  const canAck = d.assignee === S.me.key || isMgr() || !d.assignee;
  return `<div class="bounce-alert" role="alert">
    <div class="ba-ic">${ic('bounce')}</div>
    <div class="ba-main">
      <div class="ba-title">המייל האחרון לא הגיע ליעד${toHtml}</div>
      <div class="ba-reason">${esc(b.reason)} <span class="ba-time">· ${esc(whenText(b.at))}</span></div>
      <div class="ba-hint">תקנו את הכתובת בשדה "אל" ושלחו שוב, או סמנו "טופל" אם טופל בדרך אחרת.</div>
    </div>
    ${canAck ? `<button class="btn ghost sm ba-ack" data-act="bounce-seen" title="ההודעה תרד מראש המסך. הפניה נשארת אצלך עד שתשלחי שוב או תסמני טופל">${ic('check')} ראיתי</button>` : ''}
  </div>`;
}
const fmtSize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const MB = 1048576, MAX_FILE = 20 * MB, MAX_TOTAL = 24 * MB, MAX_FILES = 10;
function fileIcon(name, type = '') {
  const ext = (name.split('.').pop() || '').toLowerCase();
  return ic(type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic'].includes(ext) ? 'image' : 'file');
}
const filesOf = id => (S.filesBy[id] ||= []);
function ago(iso) {
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'עכשיו';
  if (s < 3600) return `לפני ${Math.round(s / 60)} דק׳`;
  return `לפני ${Math.round(s / 3600)} שע׳`;
}

// ---------- login ----------
function showLogin() {
  $('#app').hidden = true; $('#login').hidden = false;
  $('#login-err').textContent = '';
  setTimeout(() => ($('#login-email').value ? $('#login-pass') : $('#login-email')).focus(), 0);
}

function bindLogin() {
  try { const last = localStorage.getItem('koh_last_email'); if (last) $('#login-email').value = last; } catch {}
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('#login-email').value.trim(), password = $('#login-pass').value;
    if (!email || !password) { $('#login-err').textContent = 'יש להזין מייל וסיסמה'; return; }
    $('#login-btn').disabled = true; $('#login-err').textContent = '';
    try {
      await api('/login', { method: 'POST', json: { email, password } });
      try { localStorage.setItem('koh_last_email', email); } catch {}
      $('#login-pass').value = '';
      $('#login').hidden = true;
      startApp();
    } catch (err) { $('#login-err').textContent = err.message; $('#login-pass').select(); }
    finally { $('#login-btn').disabled = false; }
  });
}

// ---------- rendering ----------
function renderTop() {
  const st = S.status || {};
  let dot = 'dot', txt;
  if (st.error && !st.connected) { dot = 'dot bad'; txt = 'לא מחובר לתיבת המייל'; }
  else if (st.loading && st.loading.total) { dot = 'dot wait'; txt = `טוען מיילים: ${st.loading.done} מתוך ${st.loading.total}…`; }
  else if (!st.ready) { dot = 'dot wait'; txt = 'טוען מיילים מהתיבה…'; }
  else { txt = `מחובר ל-${S.cfg.inbox} · עודכן ${st.lastSync ? ago(st.lastSync) : ''}`; }
  $('#sync').innerHTML = `<span class="${dot}"></span><span>${esc(txt)}</span>`;
  $('#sync').title = txt;
  const b = $('#banner');
  if (st.error) { b.hidden = false; b.className = 'banner'; b.textContent = st.error; }
  else if (st.send && st.send.ok === false) { b.hidden = false; b.className = 'banner'; b.textContent = 'שליחת מיילים לא זמינה כרגע – אפשר לקרוא פניות, אבל תשובות לא יישלחו. ' + (st.send.error || ''); }
  else if (st.loading && st.loading.total) { b.hidden = false; b.className = 'banner info'; b.textContent = `טוען מיילים מהתיבה: ${st.loading.done} מתוך ${st.loading.total}…`; }
  else if (!st.ready) { b.hidden = false; b.className = 'banner info'; b.textContent = 'המערכת טוענת את כל המיילים מהתיבה. זה לוקח רגע בהפעלה הראשונה.'; }
  else if (recentImports(st).length) {
    const list = recentImports(st);
    b.hidden = false; b.className = 'banner ' + (list.some(r => r.error) ? '' : 'ok');
    b.innerHTML = list.map(importLine).join('<br>');
  }
  else b.hidden = true;
}

// ייבוא הודעות מאאוטלוק – סיכום של מה שיובא ב-30 הדקות האחרונות
const recentImports = st => (st.imports || []).filter(r => Date.now() - Date.parse(r.at) < 30 * 60e3).slice(0, 4);
function importLine(r) {
  const what = r.labels && r.labels.length ? ` (${esc(r.labels.join(', '))})` : '';
  if (r.error) return `ייבוא "${esc(r.subject)}" לא בוצע: ${esc(r.error)}`;
  let t = `יובאו <b>${r.added}</b> הודעות${what}`;
  if (r.dup) t += ` · ${r.dup} כבר היו במערכת ודולגו`;
  if (r.failed) t += ` · ${r.failed} לא נקראו`;
  if (r.unknown && r.unknown.length) t += ` · לא זוהה בנושא: "${esc(r.unknown.join('", "'))}" (יובאו בלי הסיווג הזה)`;
  return t + ` · ${ago(r.at)}`;
}

function renderStats() {
  const c = S.counts;
  const cards = isMgr() ? [
    ['open', '', 'inbox', c.new || 0, 'חדשות – בלי מטפל', 'var(--blue)'],
    ['open', '', 'clock', c.in_progress || 0, 'בטיפול הצוות', 'var(--amber)'],
    ['escalated', '', 'folder', c.escalatedOpen || 0, 'אצל המנהל', 'var(--violet)'],
    ['overdue', '', 'clock', c.overdue || 0, `ממתינות מעל ${S.cfg.overdueHours} שע׳`, 'var(--red)'],
  ] : [
    ['open', '', 'inbox', c.general || 0, 'פניות כלליות', 'var(--blue)'],
    ['mine', 'open', 'user', c.mine || 0, 'לטיפול שלי', 'var(--pink)'],
    ['mine', 'returned', 'ret', c.mineReturned || 0, 'חוזרות אליי', 'var(--amber)'],
    ['mine', 'done', 'check', c.mineDoneToday || 0, 'טיפלתי היום', 'var(--green)'],
  ];
  $('#stats').innerHTML = cards.map(([v, sub, icn, n, l, col]) =>
    `<div class="stat ${S.screen === 'inbox' && S.view === v && (!sub || S.sub === sub) ? 'on' : ''}" data-view="${v}" data-sub="${sub}" style="--c:${col}">
      <div class="stat-ic">${ic(icn)}</div><div><div class="num">${n}</div><div class="lbl">${l}</div></div></div>`).join('');
}

// סרגל הצד במסך מזכירה (מנהל): טיפלה ב… לפי טווח, ומה אצלה כרגע. בלי קטגוריות.
function renderMemberSide() {
  const wc = S.workedCounts || {}, sc = S.subCounts || {}, w = S.wr || { preset: '0' };
  const custom = w.preset === 'custom' ? `<button class="tab ${isWorked() ? 'active' : ''}" data-wr="custom">${esc(wrLabel())}<span class="cnt">${isWorked() ? wc.range || 0 : ''}</span></button>` : '';
  $('#tabs').innerHTML =
    `<button class="tab back-tab" data-screen="stats">${ic('arrow')}חזרה לניהול מענה</button>
    <div class="side-sub">טיפלה בפניות</div>` +
    WRANGES.map(([k, l, c]) => `<button class="tab ${isWorked() && w.preset === k ? 'active' : ''}" data-wr="${k}">${l}<span class="cnt">${wc[c] || 0}</span></button>`).join('') + custom +
    `<div class="side-sub">אצלה כרגע</div>` +
    (sc.bounced || S.sub === 'bounced' ? [...NOW_SUBS.slice(0, 3), ['bounced', 'לא הגיעו ליעד'], ...NOW_SUBS.slice(3)] : NOW_SUBS)
      .map(([k, l]) => `<button class="tab ${S.sub === k ? 'active' : ''} ${(k === 'overdue' && sc.overdue) || (k === 'bounced' && sc.bounced) ? 'warn-tab' : ''}" data-msub="${k}">${l}<span class="cnt">${sc[k] || 0}</span></button>`).join('');
}

function renderTabs() {
  const memberSide = S.screen === 'inbox' && S.view === 'member';
  $('#side-title').innerHTML = memberSide ? `${avatar(teamName(S.member), teamColor(S.member), 'sm team')}<span>${esc(teamName(S.member))}</span>` : 'תצוגה';
  $('#side-title').classList.toggle('who-title', memberSide);
  $('.cats-h').hidden = $('#chips').hidden = memberSide;
  if (memberSide) renderMemberSide();
  const tab = ([k, l, n, hot]) => `<button class="tab ${S.screen === 'inbox' && S.view === k ? 'active' : ''}" data-view="${k}">${l}${hot ? `<span class="hot" title="חוזרות / הועברו אליך">${hot}</span>` : ''}<span class="cnt">${n || 0}</span></button>`;
  if (!memberSide) $('#tabs').innerHTML = viewTabs().map(tab).join('');
  // ניווט ראשי של המנהל – בשורה העליונה
  const admin = isMgr();
  $('#main-nav').hidden = !admin;
  if (admin) {
    const nav = [['stats', 'ניהול מענה'], ['inbox', 'כל הפניות', S.counts.open], ['team', 'ניהול צוות']]
      .map(([k, l, n]) => `<button class="nav-b ${S.screen === k ? 'on' : ''}" data-screen="${k}" ${S.screen === k ? 'aria-current="page"' : ''}>${l}${n ? `<span class="nav-n">${n}</span>` : ''}</button>`).join('');
    if ($('#main-nav').innerHTML !== nav) $('#main-nav').innerHTML = nav;
  }
  $('#stats').hidden = S.screen !== 'inbox' || memberSide;
}

// "טופלו" – תגית ראשונה ברשימת הקטגוריות, כמו כל תגית (לחברות הצוות): הפניות שטופלו לצפייה וחיפוש.
// לפי התצוגה: בפניות הכלליות – של כל הצוות; ב"הפניות שלי" – רק שלי.
const doneOn = () => S.done && !isMgr() && (S.view === 'open' || S.view === 'mine');
function renderChips() {
  if (S.view === 'member') { $('#chips').innerHTML = ''; return; }
  const by = S.byCategory || {}, c = S.counts || {}, d = doneOn();
  const n = S.view === 'mine' ? (c.mineDone || 0) + (c.mineTracking || 0) : c.handledAll || 0;
  const doneChip = isMgr() || !(S.view === 'open' || S.view === 'mine') ? ''
    : `<button class="chip ${d ? 'active' : ''}" data-done="1" style="--c:var(--green)">טופלו${n ? `<span class="n">${n}</span>` : ''}</button>`;
  // סגור: כפתור אחד שמראה מה מסונן עכשיו; פתוח: כל התגיות
  const cur = d ? { name: 'טופלו', color: 'var(--green)' } : S.cfg.categories.find(x => x.key === S.category);
  $('#cats-side-btn').innerHTML = `${ic('tag')}<span class="csb-t">קטגוריות</span>${cur ? `<span class="csb-cur" style="--c:${cur.color}">${esc(cur.name)}</span>` : ''}${ic('chev', 'chev')}`;
  $('#cats-side-btn').setAttribute('aria-expanded', S.sideCatsOpen);
  $('#cats-side-btn').classList.toggle('open', S.sideCatsOpen);
  $('#chips').classList.toggle('collapsed', !S.sideCatsOpen);
  $('#chips').innerHTML = doneChip + `<button class="chip ${!S.category && !d ? 'active' : ''}" data-cat="" style="--c:var(--ink-2)">הכל</button>` +
    S.cfg.categories.map(c => `<button class="chip ${S.category === c.key && !d ? 'active' : ''}" data-cat="${c.key}" style="--c:${c.color}">${esc(c.name)}${by[c.key] && !d ? `<span class="n">${by[c.key]}</span>` : ''}</button>`).join('');
}

function renderListHead() {
  const el = $('#list-head');
  if (S.view === 'member') {
    const name = esc(teamName(S.member)), wc = S.workedCounts || {};
    const nowL = Object.fromEntries(NOW_SUBS)[S.sub];
    el.hidden = false;
    el.innerHTML = `<div class="lh-who">${avatar(teamName(S.member), teamColor(S.member), 'sm team')}<div class="lh-sum">${isWorked()
      ? `<b>${wc.range ? `${name} טיפלה ${esc(wrLabel())} ב-${wc.range} ${wc.range === 1 ? 'פניה' : 'פניות'}` : `${name} לא טיפלה בפניות ${esc(wrLabel())}`}</b><span class="muted">${wc.replies || 0} תשובות נשלחו · נספרת כל פניה שענתה בה או סימנה כטופלה</span>`
      : `<b>פניות ${esc(nowL || '')} אצל ${name}</b><span class="muted">${S.items.length} פניות</span>`}</div></div>`;
    return;
  }
  const personal = S.view === 'mine' || S.view === 'member';
  const ranged = (personal && S.sub === 'done') || S.view === 'handled';
  if (!personal && !ranged) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  const sc = S.subCounts || {};
  let html = '';
  if (S.view === 'member') html += `<div class="lh-who">${avatar(teamName(S.member), teamColor(S.member), 'sm team')}<b>הפניות של ${esc(teamName(S.member))}</b><button class="btn ghost sm" data-screen="stats">חזרה לניהול מענה</button></div>`;
  const subs = sc.bounced || S.sub === 'bounced' ? [...SUBS.slice(0, 3), ['bounced', 'לא הגיעו'], ...SUBS.slice(3)] : SUBS;
  if (personal) html += `<div class="seg">${subs.map(([k, l]) => `<button class="seg-b ${S.sub === k ? 'on' : ''} ${k === 'returned' && sc.returned ? 'warm' : ''} ${(k === 'overdue' && sc.overdue) || (k === 'bounced' && sc.bounced) ? 'alert' : ''}" data-sub="${k}">${l}<span>${sc[k] || 0}</span></button>`).join('')}</div>`;
  if (ranged) html += `<div class="seg small">${RANGES.map(([k, l]) => `<button class="seg-b ${S.range === k ? 'on' : ''}" data-range="${k}">${l}</button>`).join('')}</div>`;
  el.innerHTML = html;
}

// הודעה בולטת: פניות שחזרו אליי / הועברו אליי / ממתינות זמן רב
function renderNotice() {
  const c = S.counts, el = $('#notice');
  const parts = [];
  if (c.pushed) parts.push(`<button class="nt push" data-view="mine" data-sub="open"><span class="nt-ic">${ic('bell')}</span><span>${c.pushed === 1 ? 'יש לך <b>הודעה אחת</b> מהמנהל' : `יש לך <b>${c.pushed}</b> הודעות מהמנהל`} – בראש הפניות הפתוחות</span><span class="nt-go">לצפייה ←</span></button>`);
  if (c.mineBounced) parts.push(`<button class="nt alert bounce" data-view="mine" data-sub="bounced"><span class="nt-ic">${ic('bounce')}</span><span>${c.mineBounced === 1 ? '<b>מייל אחד</b> ששלחת לא הגיע ליעד' : `<b>${c.mineBounced}</b> מיילים ששלחת לא הגיעו ליעד`} – צריך לבדוק ולשלוח שוב</span><span class="nt-go">לצפייה ←</span></button>`);
  if (isMgr() && c.bounced > c.mineBounced) parts.push(`<button class="nt alert bounce" data-view="bounced"><span class="nt-ic">${ic('bounce')}</span><span>בצוות: <b>${c.bounced}</b> ${c.bounced === 1 ? 'פניה שבה המייל האחרון' : 'פניות שבהן המייל האחרון'} לא הגיע ליעד</span><span class="nt-go">לצפייה ←</span></button>`);
  const ret = (c.mineReturned || 0) - (c.mineBounced || 0);   // מיילים שחזרו כבר מופיעים בהודעה משלהם
  if (ret > 0) parts.push(`<button class="nt warm" data-view="mine" data-sub="returned"><span class="nt-ic">${ic('ret')}</span><span>יש לך <b>${ret}</b> ${ret === 1 ? 'פניה חוזרת' : 'פניות חוזרות'} לטיפול</span><span class="nt-go">לצפייה ←</span></button>`);
  if (c.mineOverdue) parts.push(`<button class="nt alert" data-view="mine" data-sub="overdue"><span class="nt-ic">${ic('clock')}</span><span><b>${c.mineOverdue}</b> מהפניות שלך ממתינות למענה יותר מ-${S.cfg.overdueHours} שעות</span><span class="nt-go">לצפייה ←</span></button>`);
  el.hidden = !parts.length;
  el.innerHTML = parts.join('');
}

const isUnread = it => (it.status === 'new' || (it.status === 'escalated' && it.mgr === 'new')) && S.seen[it.id] !== it.lastIncoming;
const MGR_LABEL = { new: 'חדשה', in_progress: 'בטיפול', answered: 'נענתה' };
const statusText = it => it.status === 'escalated'
  ? `אצל המנהל · ${MGR_LABEL[it.mgr] || ''}${it.mgr === 'in_progress' && it.assigneeName ? ' – ' + it.assigneeName : ''}`
  : it.status === 'handled' ? doneText(it)
  : STATUS[it.status] + (it.status === 'in_progress' && it.assignee !== S.me.key ? ' · ' + it.assigneeName : '');
// תיוג "מי מטפל" על הפניה (כמו קטגוריה) – בתצוגות הכלליות של המנהל
const ownerTag = it => it.assignee && it.assignee !== S.me.key && S.view !== 'member'
  ? `<span class="owner-tag" style="--c:${teamColor(it.assignee)}"><i>${esc(initials(it.assigneeName))}</i>${esc(it.assigneeName)}</span>` : '';

const workedText = w => [w.replies ? (w.replies === 1 ? 'ענתה' : `ענתה ${w.replies} פעמים`) : '', w.handled ? 'סימנה כטופל' : ''].filter(Boolean).join(' · ');
function renderList() {
  const el = $('#list');
  if (!S.items.length) {
    const clear = !S.q && !S.category;
    const msg = !clear ? 'לא נמצאו פניות'
      : doneOn() ? 'אין עדיין פניות שטופלו'
      : S.view === 'open' ? 'אין פניות פתוחות – כל הכבוד!'
      : S.view === 'tracking' || S.sub === 'tracking' ? 'אין פניות במעקב כרגע'
      : S.view === 'bounced' || S.sub === 'bounced' ? 'אין מיילים שלא הגיעו ליעד'
      : isWorked() ? `${teamName(S.member)} לא טיפלה בפניות ${wrLabel()}`
      : (S.view === 'mine' || S.view === 'member') && S.sub !== 'done' ? (S.sub === 'open' ? 'אין פניות שממתינות לטיפול' : 'אין כאן כלום כרגע')
      : 'לא נמצאו פניות';
    const good = clear && !isWorked() && !doneOn() && S.view !== 'handled' && S.sub !== 'done' && S.view !== 'tracking' && S.sub !== 'tracking';
    el.innerHTML = `<li class="empty-list"><div class="big">${ic(good ? 'check' : 'search')}</div>${msg}</li>`;
    S._listHtml = null;
    return;
  }
  const html = S.items.map(it => `
    <li class="inq ${it.id === S.selId ? 'sel' : ''} ${it.push ? 'pushed' : ''}" data-id="${esc(it.id)}" style="--s:${STATUS_COLOR[stKey(it)]}">
      ${avatar(it.fromName, custColor(it.fromEmail))}
      <div class="inq-main">
        <div class="inq-row"><span class="inq-from">${isUnread(it) ? '<span class="unread-dot"></span>' : ''}${esc(it.fromName)}</span><span class="inq-time">${fmtTime(it.worked ? it.worked.last : it.lastIncoming)}</span></div>
        <div class="inq-subj">${esc(it.subject)}</div>
        ${it.push ? `<div class="inq-push"><span class="ip-tag">${ic('bell')}הודעה מהמנהל · ${esc(it.push.from)}</span>${it.push.text ? `<span class="ip-text">${esc(it.push.text)}</span>` : ''}</div>`
          : `<div class="inq-snip">${esc(it.snippet)}</div>`}
        <div class="inq-meta">
          ${it.worked ? `<span class="pill worked">${ic('check')}${esc(workedText(it.worked))}</span>` : ''}
          <span class="pill ${stKey(it)}">${it.tracking ? ic('eye') : ''}${esc(statusText(it))}</span>
          ${it.tracking ? `<span class="pill track-age" title="מאז התשובה האחרונה">${trackAge(it.lastActivity)}</span>` : ''}
          ${it.outbound ? `<span class="pill outbound" title="מייל שנשלח יזום מהדשבורד">${ic('mail')}מייל יזום</span>` : ''}
          ${it.fromTracking ? '<span class="pill from-track">חזרה ממעקב</span>' : ''}
          ${it.assigned ? '<span class="pill assigned">הועבר אליך</span>' : ''}
          ${it.returned ? '<span class="pill returned">הלקוח חזר</span>' : ''}
          ${it.bounced ? `<span class="pill bounced${it.bounced.seen ? ' seen' : ''}" title="${esc(it.bounced.reason)}">${ic('bounce')}לא הגיע ליעד</span>` : ''}
          ${it.bounceOrphan ? `<span class="pill bounced">${ic('bounce')}מייל חוזר</span>` : ''}
          ${it.overdue ? `<span class="pill overdue">${waitText(it.lastIncoming)}</span>` : ''}
          ${ownerTag(it)}
          ${it.pushedTo ? `<span class="pill pushed-to" title="ההודעה שהקפצת עוד לא נקראה">${ic('bell')}הוקפץ אל ${esc(it.pushedTo.map(x => x.name).join(', '))} · טרם נקרא</span>` : ''}
          ${it.categories.map(catPill).join('')}
          ${it.hasAttachments ? `<span class="mini">${ic('clip')}</span>` : ''}
          ${it.messageCount > 1 ? `<span class="mini">${ic('chat')} ${it.messageCount}</span>` : ''}
        </div>
      </div>
    </li>`).join('');
  if (html === S._listHtml && el.children.length) return; // שום דבר לא השתנה – לא נוגעים ברשימה
  S._listHtml = html;
  // עוגן גלילה: הפריט הנבחר (אם גלוי) או הפריט העליון הגלוי נשאר בדיוק באותו מקום על המסך,
  // גם כשהרשימה מתעדכנת ברקע (פניה חדשה למעלה, פניה שירדה וכו') – שום פניה לא "קופצת".
  const top = el.getBoundingClientRect().top;
  const visible = [...el.children].filter(li => li.dataset.id && li.getBoundingClientRect().bottom > top + 1);
  const anchorLi = visible.find(li => li.dataset.id === S.selId && li.getBoundingClientRect().top >= top - 1) || visible[0];
  const anchorId = anchorLi?.dataset.id;
  const anchorOff = anchorLi ? anchorLi.getBoundingClientRect().top - top : 0;
  const prevScroll = el.scrollTop;
  el.innerHTML = html;
  const again = anchorId && [...el.children].find(li => li.dataset.id === anchorId);
  const pinned = prevScroll > 0 || (S.selId && anchorId === S.selId); // למעלה ובלי בחירה – פניות חדשות מופיעות כרגיל
  if (again && pinned && el.offsetParent !== null) el.scrollTop += again.getBoundingClientRect().top - el.getBoundingClientRect().top - anchorOff;
  else el.scrollTop = prevScroll;
}

// ---------- מיילים שנחסמו ב-Mimecast ----------
// Mimecast שולח מייל ("You have new held messages") עם רשימת המיילים שנחסמו בתיבת help@ וקישורים לשחרור.
// במקום שרשור ארוך של קישורים – רשימה אחת מסודרת בראש הפניה, לכל מייל כפתורים ברורים.
// הכפתור פותח את הקישור של Mimecast בלשונית חדשה (שם מתבצעת הפעולה), והלחיצה נרשמת ביומן – כדי שכולן יראו מה כבר טופל.
const HELD_ACT = {
  release: { label: 'שחרור', cls: 'green', tip: 'המייל ייכנס לתיבה. מיילים הבאים מאותו שולח עדיין ייבדקו.' },
  permit: { label: 'שחרור ואישור השולח', cls: 'teal', tip: 'המייל ייכנס לתיבה, וגם המיילים הבאים מהשולח הזה לא ייחסמו יותר.' },
  block: { label: 'חסימת השולח', cls: 'ghost held-block', tip: 'המייל יימחק, והמיילים הבאים מהשולח הזה ייחסמו.' },
  reject: { label: 'דחייה', cls: 'ghost held-block', tip: 'המייל יימחק.' },
};
const HELD_FRESH_DAYS = 14;   // אחרי זה הקישורים של Mimecast בדרך כלל כבר לא עובדים
function heldItems(d) {
  const seen = new Set(), out = [];
  const msgs = d.messages.filter(m => m.held && typeof m.id === 'number').sort((a, b) => b.date.localeCompare(a.date));
  for (const m of msgs) m.held.items.forEach((it, i) => {
    const key = [it.from, it.subject, it.date].join('|');
    if (it.date && seen.has(key)) return;
    seen.add(key);
    const ref = `${m.id}:${i}:`;
    const evs = (d.events || []).filter(e => e.action === 'held' && e.ref && e.ref.startsWith(ref));
    // שחרור אוטומטי שלא אושר – לא נחשב טיפול (הכפתורים הידניים נשארים פעילים)
    const clicks = evs.filter(e => !e.auto || e.result === 'ok');
    const autoFail = evs.filter(e => e.auto && e.result !== 'ok').pop();
    out.push({ ...it, uid: m.id, i, at: m.date, clicks, autoFail, old: Date.now() - Date.parse(m.date) > HELD_FRESH_DAYS * 864e5 });
  });
  return out;
}
function heldRow(it) {
  const kinds = it.clicks.map(c => c.ref.split(':')[2]);
  const last = it.clicks[it.clicks.length - 1];
  const lastKind = last && last.ref.split(':')[2];
  return `<li class="held-it${last ? ' done' : ''}">
      <div class="hi-main">
        <div class="hi-subj" dir="auto">${esc(it.subject || '(ללא נושא)')}</div>
        <div class="hi-meta">${it.from ? `<span class="hi-from" dir="ltr">${esc(it.from)}</span>` : ''}${it.date ? `<span class="hi-date" dir="ltr">${esc(it.date)}</span>` : ''}</div>
        ${last ? `<div class="hi-clicked">${ic('check')} ${last.auto ? 'שוחרר אוטומטית' : `${esc(last.user || '')} לחץ/ה "${esc((HELD_ACT[lastKind] || {}).label || lastKind)}"`} · ${esc(whenText(last.at))}</div>`
          : it.autoFail ? `<div class="hi-autofail">${esc(it.autoFail.result === 'none' ? 'אין קישור שחרור – צריך לטפל ידנית' : 'השחרור האוטומטי לא אושר ע"י Mimecast – אפשר ללחוץ "שחרור"')} · ${esc(whenText(it.autoFail.at))}</div>` : ''}
      </div>
      <div class="hi-acts">${it.actions.map(a => {
        const k = HELD_ACT[a.kind] || { label: a.label, cls: 'ghost', tip: '' };
        return `<a class="btn sm ${k.cls}${kinds.includes(a.kind) ? ' clicked' : ''}" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer"
          data-held="${it.uid}:${it.i}:${esc(a.kind)}" title="${esc(k.tip)}">${a.kind === 'release' ? ic('check') + ' ' : ''}${esc(k.label)}</a>`;
      }).join('')}</div>
    </li>`;
}
function heldPanel(d) {
  const items = heldItems(d);
  if (!items.length) return '';
  const fresh = items.filter(x => !x.old), old = items.filter(x => x.old);
  const open = fresh.filter(x => !x.clicks.length).length;
  const portal = (d.messages.find(m => m.held && m.held.portal) || {}).held?.portal;
  return `<section class="held" id="held" aria-label="מיילים שנחסמו">
      <div class="held-head">
        <span class="held-ic">${ic('lock')}</span>
        <div class="held-ttl"><b>מיילים שנחסמו ב-Mimecast</b>
          <span class="held-count">${open ? `${open} ממתינים להחלטה` : fresh.length ? 'כל המיילים החדשים טופלו' : 'אין מיילים חדשים'}</span></div>
        ${portal ? `<a class="btn ghost sm held-portal" href="${esc(portal)}" target="_blank" rel="noopener noreferrer" title="כל המיילים החסומים, בכניסה עם המשתמש של help@">פורטל Mimecast</a>` : ''}
      </div>
      <div class="held-hint"><b>שחרור</b> – המייל יגיע לתיבה. <b>שחרור ואישור השולח</b> – גם המיילים הבאים ממנו יגיעו. <b>חסימת השולח</b> – המייל יימחק והבאים ממנו ייחסמו.
        הלחיצה פותחת דף של Mimecast בלשונית חדשה, ושם רואים אם הפעולה הצליחה.
        ${items.some(x => x.autoFail || x.clicks.some(c => c.auto)) ? '<br>מיילים חדשים משתחררים אוטומטית. כאן נשארים רק מיילים שהשחרור האוטומטי שלהם לא אושר.' : ''}</div>
      ${fresh.length ? `<ul class="held-list">${fresh.map(heldRow).join('')}</ul>` : ''}
      ${old.length ? `<details class="held-old"${fresh.length ? '' : ' open'}><summary>מיילים ישנים (${old.length}) – מלפני יותר מ-${HELD_FRESH_DAYS} יום, ייתכן שכבר אי אפשר לשחרר אותם</summary>
        <ul class="held-list">${old.map(heldRow).join('')}</ul></details>` : ''}
    </section>`;
}
function heldPaint() {
  const el = $('#held'); if (!el || !S.detail) return;
  const oldOpen = el.querySelector('.held-old')?.open, top = el.querySelector('.held-list')?.scrollTop;
  el.outerHTML = heldPanel(S.detail);
  const n = $('#held'); if (!n) return;
  if (oldOpen != null && n.querySelector('.held-old')) n.querySelector('.held-old').open = oldOpen;
  if (top) n.querySelector('.held-list').scrollTop = top;
}
// הקישור נפתח כרגיל (לשונית חדשה); כאן רק רושמים ביומן
async function heldClicked(ref) {
  const d = S.detail; if (!d) return;
  const [uid, i, kind] = ref.split(':');
  try {
    const r = await api(`/inquiries/${encodeURIComponent(d.id)}/held`, { method: 'POST', json: { uid: +uid, i: +i, kind } });
    if (S.detail !== d) return;
    (d.events ||= []).push(r.event);
    heldPaint();
  } catch (e) { toast('הלחיצה לא נרשמה ביומן: ' + e.message, 'err'); }
}

function bubble(m, first) {
  const out = m.direction === 'out';
  const color = out ? (m.authorKey ? teamColor(m.authorKey) : '#3b6cf6') : custColor(S.detail.fromEmail);
  const who = out ? (m.author ? `${m.author} · צוות KOH` : 'צוות KOH') : (m.name || m.email || 'הפונה');
  const tag = out ? 'תשובת הצוות' : m.forwarded ? 'הועבר מהצוות' : (m.reconstructed && m.email && m.email !== S.detail.fromEmail ? 'צד נוסף' : 'הפונה');
  // ההיסטוריה המצוטטת מוצגת רק בהודעה הראשונה – בשאר היא כבר מופיעה בשרשור עצמו
  const showQuoted = m.quoted && first;
  const en = !out && !m.held && looksEnglish(bodyText(m));
  return `
    <div class="row ${m.direction}">
      ${avatar(out ? (m.author || 'KOH') : who, color, out ? 'sm team' : 'sm')}
      <div class="bubble" style="--c:${color}">
        <div class="b-head">
          <span class="b-who"><span class="b-tag">${tag}</span>${esc(who)}</span>
          ${en ? trBtn(m.id) : ''}
          <span class="b-time">${m.dateUnknown ? '' : hm(m.date)}</span>
          ${canDelMsg(m) ? delBtn(m.id) : ''}
        </div>
        ${!out && m.email && m.email !== m.name ? `<div class="b-email">${esc(m.email)}</div>` : ''}
        ${en ? trBox(m.id) : ''}
        ${m.held ? `<div class="b-held">${ic('lock')}<span>הודעה של Mimecast על ${m.held.items.length === 1 ? 'מייל אחד שנחסם' : m.held.items.length + ' מיילים שנחסמו'}. הכפתורים לשחרור מופיעים <b>בראש הפניה</b>.</span></div>
          <button class="q-toggle" data-raw="${m.id}">הצגת המייל המקורי</button><div class="quoted" id="raw-${m.id}" dir="ltr" hidden>${esc(bodyText(m))}</div>`
        : `<div class="b-body"${en ? ' dir="ltr"' : ''}>${esc(bodyText(m)) || '<span class="b-empty">(הודעה ללא טקסט)</span>'}</div>`}
        ${m.reconstructed ? '<div class="b-recon" title="ההודעה הזו לא יובאה בנפרד – היא שוחזרה מתוך ההיסטוריה שמצוטטת בהודעה מאוחרת יותר">↩ מתוך ההתכתבות המצוטטת</div>' : ''}
        ${showQuoted ? `<button class="q-toggle" data-q="${m.id}">הצג היסטוריה קודמת</button><div class="quoted" id="q-${m.id}" hidden>${esc(m.quoted)}</div>` : ''}
        ${m.attachments.length ? attList(m.attachments) : ''}
        ${out && m.to && m.to.toLowerCase() !== (S.detail.fromEmail || '').toLowerCase() ? `<div class="b-to">נשלח אל <span dir="ltr">${esc(m.to)}</span></div>` : ''}
        ${String(m.id).startsWith('pending') ? '<div class="sending">✓ נשלח</div>' : ''}
        ${m.delivery ? `<div class="b-deliv ${m.delivery.kind}" title="${esc([m.delivery.status, m.delivery.diag].filter(Boolean).join(' · '))}">${ic('bounce')}<span>${m.delivery.kind === 'fail'
          ? `<b>לא הגיע ליעד</b>${m.delivery.to && m.delivery.to.length ? ` (<span dir="ltr">${esc(m.delivery.to.join(', '))}</span>)` : ''} – ${esc(m.delivery.reason)}`
          : `<b>עיכוב במסירה</b> – ${esc(m.delivery.reason)}`}</span></div>` : ''}
        ${m.bounce ? `<div class="b-deliv fail">${ic('bounce')}<span><b>הודעת "מייל חוזר"</b> – ${esc(m.bounce.reason)} לא נמצא במערכת המייל המקורי שחזר${m.bounce.to && m.bounce.to.length ? ` (<span dir="ltr">${esc(m.bounce.to.join(', '))}</span>)` : ''}.</span></div>` : ''}
      </div>
    </div>`;
}

// ---------- מחיקת הודעה ----------
// פח קטן בכותרת ההודעה → אישור קצר במקום → ההודעה נעלמת מיד, וג'ימייל מעביר אותה לאשפה ברקע.
// רק הודעות אמיתיות מהתיבה (לא משוחזרות מציטוט ולא "נשלח" שעוד לא סונכרן), ורק במי שמותר לה לפעול בפניה.
function canDelMsg(m) {
  const d = S.detail;
  if (!d || d.readOnly || typeof m.id !== 'number' || m.reconstructed) return false;
  return isMgr() || d.status === 'new' || d.assignee === S.me.key;
}
function delBtn(id) {
  if (S.delAsk === id) return `<span class="m-del-ask" data-mdel-slot="${id}" role="group" aria-label="אישור מחיקת ההודעה">
      <span class="m-del-q">למחוק את ההודעה?</span>
      <button type="button" class="m-del-yes" data-mdel-yes="${id}">${ic('trash')} מחיקה</button>
      <button type="button" class="m-del-no" data-mdel-no>ביטול</button>
    </span>`;
  return `<button type="button" class="m-del" data-mdel="${id}" data-mdel-slot="${id}" title="מחיקת ההודעה" aria-label="מחיקת ההודעה">${ic('trash')}</button>`;
}
function delPaint(id, focus) {
  const el = document.querySelector(`[data-mdel-slot="${id}"]`); if (!el) return;
  el.outerHTML = delBtn(id);
  if (focus) document.querySelector(focus)?.focus();
}
function delAsk(id) {
  const prev = S.delAsk; S.delAsk = id;
  if (prev != null && prev !== id) delPaint(prev);
  delPaint(id, `[data-mdel-yes="${id}"]`);
}
function delCancel() {
  const id = S.delAsk; if (id == null) return;
  S.delAsk = null; delPaint(id, `[data-mdel="${id}"]`);
}
async function deleteMsg(id) {
  const d = S.detail; if (!d) return;
  S.delAsk = null;
  const row = document.querySelector(`[data-mdel-slot="${id}"]`)?.closest('.row');
  // מיד: ההודעה יוצאת מהמסך (לא מחכים לשרת)
  d.messages = d.messages.filter(m => m.id !== id);
  if (row) {
    row.style.height = row.offsetHeight + 'px';
    void row.offsetHeight;
    row.classList.add('leaving');
    row.style.height = '0px';
    setTimeout(() => row.remove(), 320);
  }
  const rest = d.messages.filter(m => typeof m.id === 'number');
  if (!rest.length) { S.detail = null; S.selId = null; $('#layout').classList.remove('show-detail'); setTimeout(renderDetail, 330); }
  try {
    const res = await api(`/inquiries/${encodeURIComponent(d.id)}/messages/${id}`, { method: 'DELETE' });
    const still = S.selId === d.id || S.selId === res.id;
    if (res.removed || res.hidden) {
      if (still) { S.detail = null; S.selId = null; $('#layout').classList.remove('show-detail'); renderDetail(); }
      toast(res.removed ? 'ההודעה נמחקה. לא נשארו הודעות בפניה, והיא ירדה מהרשימה' : 'ההודעה נמחקה', 'ok');
    } else {
      if (still) { S.selId = res.id; S.detail = res; setTimeout(() => { if (S.detail === res) renderDetail(); }, row ? 330 : 0); }
      toast('ההודעה נמחקה', 'ok', 2200);
    }
    loadList().catch(() => {});
  } catch (e) {
    toast(e.message, 'err');
    if (!S.selId) S.selId = d.id;
    await refresh().catch(() => {});
  }
}

// ---------- מחיקת הפניה כולה (פח ליד כתובת המייל בכותרת) ----------
const canDelThread = d => !!d && !d.readOnly && (isMgr() || d.status === 'new' || d.assignee === S.me.key);
function threadDelBtn(d) {
  const on = S.delThreadAsk === d.id;
  return `<button type="button" class="m-del t-del${on ? ' on' : ''}" id="t-del-btn" data-tdel title="מחיקת הפניה כולה" aria-label="מחיקת הפניה כולה" aria-expanded="${on}">${ic('trash')}</button>`;
}
// האישור נפתח בשורה משלו מתחת לכותרת – רחב מספיק גם כשהכותרת צפופה
function threadAskBar(d) {
  if (S.delThreadAsk !== d.id) return '';
  const n = d.messages.filter(m => typeof m.id === 'number').length;
  return `<div class="t-del-bar" role="group" aria-label="אישור מחיקת הפניה">
      <span class="t-del-q">${ic('trash')} <span>למחוק את כל הפניה של <b><bdi>${esc(d.fromEmail || d.fromName)}</bdi></b>?</span>
        <span class="t-del-n">${n > 1 ? `${n} ההודעות יעברו` : 'ההודעה תעבור'} לאשפה בג׳ימייל ולא יישמרו בדשבורד.</span></span>
      <span class="t-del-btns">
        <button type="button" class="m-del-yes" id="t-del-yes">מחיקת הפניה</button>
        <button type="button" class="m-del-no" id="t-del-no">ביטול</button>
      </span>
    </div>`;
}
function threadDelPaint(focus) {
  const d = S.detail; if (!d) return;
  const b = $('#t-del-btn'); if (b) b.outerHTML = threadDelBtn(d);
  const slot = $('#t-ask-slot'); if (slot) slot.innerHTML = threadAskBar(d);
  if (focus) $(focus)?.focus();
}
async function deleteThread() {
  const d = S.detail; if (!d) return;
  S.delThreadAsk = null;
  // מיד: הפניה יוצאת מהרשימה ומהמסך
  S.items = S.items.filter(x => x.id !== d.id);
  S.detail = null; S.selId = null; S._listHtml = null;
  $('#layout').classList.remove('show-detail');
  renderList(); renderDetail();
  try {
    await api(`/inquiries/${encodeURIComponent(d.id)}`, { method: 'DELETE' });
    delete S.drafts[d.id]; delete S.filesBy[d.id];
    toast('הפניה נמחקה', 'ok', 2500);
    loadList().catch(() => {});
  } catch (e) {
    toast(e.message, 'err');
    await loadList().catch(() => {});
    if (!S.selId) openInquiry(d.id).catch(() => {});
  }
}

// קבצים מצורפים: תמונות מוצגות כתמונה ממוזערת, PDF/טקסט נפתחים בלשונית חדשה – בלי להוריד. ⬇ = הורדה.
const IMG_RE = /^image\/(png|jpe?g|gif|webp|bmp)$/i;
const VIEW_RE = /^(image\/(png|jpe?g|gif|webp|bmp)|application\/pdf|text\/plain)$/i;
function attList(atts) {
  const imgs = atts.filter(a => a.id && IMG_RE.test(a.type || ''));
  const files = atts.filter(a => !imgs.includes(a));
  const url = a => `/api/attachments/${encodeURIComponent(a.id)}`;
  return `<div class="atts">
    ${imgs.map(a => `<a class="att-img" href="${url(a)}?view=1" target="_blank" rel="noopener" title="${esc(a.name)} – לחצו לפתיחה בגודל מלא">
      <img src="${url(a)}?view=1" alt="${esc(a.name)}" loading="lazy"></a>`).join('')}
    ${files.map(a => !a.id ? `<span class="att">${ic('clip')} ${esc(a.name)}</span>`
      : VIEW_RE.test(a.type || '')
        ? `<span class="att"><a href="${url(a)}?view=1" target="_blank" rel="noopener">${ic('clip')} ${esc(a.name)} <span class="sz">${fmtSize(a.size)}</span></a><a class="att-dl" href="${url(a)}" title="הורדה">${ic('download')}</a></span>`
        : `<a class="att" href="${url(a)}">${ic('clip')} ${esc(a.name)} <span class="sz">${fmtSize(a.size)}</span></a>`).join('')}
  </div>`;
}
// ג'ימייל כותב "[image: image.png]" בגרסת הטקסט של תמונה מודבקת – מיותר כשהתמונה עצמה מוצגת
// גם "[image: קרן עולם התורה]" – החתימה של הדשבורד כשהלקוח משיב ומצטט אותה
const SIG_IMG_RE = /^[ \t]*\[image:[ \t]*(קרן עולם התורה|koh-signature\.png)[ \t]*\][ \t]*\n?/gim;
function bodyText(m) {
  if (m.body) m = { ...m, body: m.body.replace(SIG_IMG_RE, '').trim() };
  if (!m.body || !m.attachments.some(a => a.id && IMG_RE.test(a.type || ''))) return m.body;
  return m.body.replace(/^[ \t]*\[image:[^\]\n]{0,200}\][ \t]*\n?/gim, '').trim();
}

// ---------- תרגום (המתרגם המובנה של כרום – רץ במחשב עצמו, הטקסט לא נשלח לשום שרת) ----------
// כמו isEnglish בשרת: לפחות 10 אותיות לטיניות, ועברית עד 25% מהן
function looksEnglish(t) {
  t = String(t || '');
  const lat = (t.match(/[A-Za-z]/g) || []).length, heb = (t.match(/[֐-׿]/g) || []).length;
  return lat >= 10 && heb <= lat * 0.25;
}
const TR_LANG = { he: ['he', 'iw'], en: ['en'] };
const trCache = {};
function trMsg(msg) { const el = $('#tr-status'); return el ? (el.textContent = msg) : null; }
// מחזיר מתרגם מוכן. onProgress(0..1) בזמן הורדת המודל (פעם ראשונה בכל מחשב)
async function getTranslator(from, to, onProgress) {
  const key = from + '>' + to;
  if (trCache[key]) return trCache[key];
  if (!('Translator' in self)) throw new Error('התרגום עובד רק בדפדפן כרום (גרסה 138 ומעלה) או אדג׳ (148 ומעלה) במחשב. בטלפון ובדפדפנים אחרים הוא לא זמין.');
  let opts = null;
  for (const s of TR_LANG[from]) for (const t of TR_LANG[to]) {
    if (opts) break;
    const o = { sourceLanguage: s, targetLanguage: t };
    try { if (await Translator.availability(o) !== 'unavailable') opts = o; } catch {}
  }
  if (!opts) throw new Error('הדפדפן במחשב הזה לא תומך בתרגום בין אנגלית לעברית. נסו לעדכן את כרום לגרסה האחרונה.');
  const p = Translator.create({ ...opts, monitor(m) { m.addEventListener('downloadprogress', e => onProgress && onProgress(e.loaded)); } });
  trCache[key] = p;
  try { return await p; } catch (e) { delete trCache[key]; throw e; }
}
// מתרגם פסקה-פסקה כדי לשמור על חלוקת השורות של המייל
async function translateText(text, from, to, onProgress) {
  const tr = await getTranslator(from, to, onProgress);
  const parts = String(text).split(/(\n[ \t]*\n+)/);
  const out = [];
  for (const part of parts) out.push(/^\s*$/.test(part) ? part : await tr.translate(part));
  return out.join('').trim();
}
function trErr(e) {
  const m = e && e.message || '';
  if (e && e.name === 'NotAllowedError') return 'הדפדפן לא אישר את הורדת מודל התרגום. לחצו שוב על הכפתור.';
  if (/[֐-׿]/.test(m)) return m;
  return 'התרגום נכשל. נסו שוב בעוד רגע.';
}
// הכפתור יושב בכותרת ההודעה, והתרגום נפתח מיד מתחתיה – מעל המקור באנגלית
function trBtn(id) {
  const t = S.tr[id] || {}, k = esc(String(id));
  if (t.state === 'busy') return `<span class="tr-pill busy" data-tr-btn="${k}" role="status">${ic('translate')} ${esc(t.msg || 'מתרגם…')}</span>`;
  const open = t.state === 'done' && t.open;
  const label = open ? 'הסתרת התרגום' : t.state === 'done' ? 'הצגת התרגום' : t.state === 'err' ? 'ניסיון חוזר' : 'תרגום לעברית';
  return `<button type="button" class="tr-pill ${open ? 'on' : ''}" data-tr-btn="${k}" data-tr="${k}" aria-expanded="${open}">${ic('translate')} ${label}</button>`;
}
function trBox(id) {
  const t = S.tr[id] || {}, k = esc(String(id));
  if (t.state === 'err') return `<div class="tr-err" data-tr-box="${k}">${esc(t.err)}</div>`;
  if (t.state !== 'done' || !t.open) return `<div data-tr-box="${k}" hidden></div>`;
  return `<div class="b-tr" data-tr-box="${k}">
      <div class="tr-body" dir="rtl">${esc(t.text)}</div>
      <div class="tr-note">תרגום אוטומטי, ייתכנו טעויות. המקור באנגלית מופיע למטה.</div>
    </div>`;
}
function trPaint(id) {
  const q = a => document.querySelector(`[${a}="${CSS.escape(String(id))}"]`);
  const b = q('data-tr-btn'); if (b) b.outerHTML = trBtn(id);
  const x = q('data-tr-box'); if (x) x.outerHTML = trBox(id);
}
async function toggleTranslate(id) {
  const t = S.tr[id];
  if (t && t.state === 'busy') return;
  if (t && t.state === 'done') { t.open = !t.open; return trPaint(id); }
  const m = S.detail && S.detail.messages.find(x => String(x.id) === id); if (!m) return;
  S.tr[id] = { state: 'busy', msg: 'מתרגם…' }; trPaint(id);
  try {
    const text = await translateText(bodyText(m), 'en', 'he', p => { S.tr[id].msg = `הורדה ראשונה של התרגום… ${Math.round((p || 0) * 100)}%`; trPaint(id); });
    S.tr[id] = { state: 'done', open: true, text };
  } catch (e) { S.tr[id] = { state: 'err', err: trErr(e) }; }
  trPaint(id);
}
// בתיבת התשובה: עברית → אנגלית. הטיוטה המקורית נשמרת, ואפשר לחזור אליה
const wantsEnglishReply = d => d.categories.includes('english') || d.messages.some(m => m.direction !== 'out' && looksEnglish(bodyText(m)));
function trReplyBtn(d) {
  if (!wantsEnglishReply(d)) return '';
  return S.trOrig[d.id] != null
    ? `<button class="btn ghost sm" type="button" id="tr-reply-undo" title="מחזיר את הטקסט שכתבתם בעברית">${ic('translate')} חזרה לעברית</button>`
    : `<button class="btn ghost sm" type="button" id="tr-reply-btn" title="מתרגם את מה שכתבתם לאנגלית. בדקו את התרגום לפני השליחה">${ic('translate')} תרגם לאנגלית</button>`;
}
function paintReplyTr() {
  const old = $('#tr-reply-btn') || $('#tr-reply-undo'); if (!old || !S.detail) return;
  old.outerHTML = trReplyBtn(S.detail);
}
async function translateReply() {
  const d = S.detail, ta = $('#reply-body'), btn = $('#tr-reply-btn'); if (!d || !ta || !btn) return;
  const src = ta.value.trim();
  if (!src) { ta.focus(); return toast('כתבו קודם את התשובה בעברית, ואז לחצו על "תרגם לאנגלית"', 'err', 4000); }
  const id = d.id;
  btn.disabled = true; ta.readOnly = true;
  const label = btn.innerHTML; btn.innerHTML = `${ic('translate')} מתרגם…`;
  try {
    const text = await translateText(src, 'he', 'en', p => { const b = $('#tr-reply-btn'); if (b) b.innerHTML = `${ic('translate')} מוריד מודל… ${Math.round((p || 0) * 100)}%`; });
    S.trOrig[id] = ta.value;
    S.drafts[id] = text;
    if (S.detail && S.detail.id === id && $('#reply-body')) { $('#reply-body').value = text; $('#reply-body').dir = 'ltr'; }
    paintReplyTr();
    toast('התשובה תורגמה לאנגלית. קראו ובדקו אותה לפני השליחה.', 'ok', 5000);
  } catch (e) {
    const b = $('#tr-reply-btn'); if (b) { b.disabled = false; b.innerHTML = label; }
    toast(trErr(e), 'err');
  } finally { const t = $('#reply-body'); if (t) t.readOnly = false; }
}
function undoReplyTr() {
  const d = S.detail; if (!d || S.trOrig[d.id] == null) return;
  const cur = $('#reply-body')?.value || '';
  if (cur.trim() !== (S.drafts[d.id] || '').trim() && !confirm('ערכתם את התרגום. לחזור לטקסט בעברית? השינויים בתרגום יימחקו.')) return;
  S.drafts[d.id] = S.trOrig[d.id]; delete S.trOrig[d.id];
  const ta = $('#reply-body'); if (ta) { ta.value = S.drafts[d.id]; ta.dir = 'auto'; ta.focus(); }
  paintReplyTr();
}

function timeline(d) {
  const items = [
    // "היסטוריה קודמת" רק בהודעה האמיתית הראשונה שיש בה ציטוט שלא פורק לבועות
    ...d.messages.map(m => ({ at: m.date, rank: 1, html: bubble(m, m === d.messages.find(x => x.quoted)) })),
    ...d.events.filter(e => !['reply', 'push', 'push-seen'].includes(e.action)).map(e => {
      const c = e.userKey ? teamColor(e.userKey) : '#8a90ab';
      return { at: e.at, rank: e.action === 'take' ? 0 : 2, html: `<div class="event" style="--c:${c}"><i class="ev-dot"></i><b>${esc(e.user || '')}</b> ${esc(e.text)} · ${hm(e.at)}</div>` };
    }),
    ...(d.notes || []).map(n => ({ at: n.at, rank: 3, html: n.kind === 'push' ? pushNote(n) : `<div class="note" style="--c:${teamColor(n.userKey)}">
      <div class="n-head"><span class="n-tag">${n.kind === 'escalate' ? 'הערה בהעברה למנהל' : 'הערה פנימית'}</span><b>${esc(n.user)}</b><span class="n-time">${hm(n.at)}</span>
        ${n.canDelete && !(S.detail && S.detail.readOnly) ? `<button class="n-del" data-note-del="${esc(n.id)}" title="מחיקת ההערה">✕</button>` : ''}</div>
      ${n.text ? `<div class="n-body">${esc(n.text)}</div>` : ''}
      ${n.files && n.files.length ? `<div class="n-files"><span class="n-files-h">${ic('clip')} ${n.files.length === 1 ? 'מסמך מצורף' : n.files.length + ' מסמכים מצורפים'}${n.files.some(f => !f.id) ? ' · נשמר בתיבה…' : ''}</span>${attList(n.files)}</div>` : ''}
      <div class="n-foot">לא נשלחה לתורם</div></div>` })),
  // כמו במייל: החדש למעלה. באותה שנייה (כותרת Date של מייל מעוגלת לשניות): "לקח לטיפול" מתחת לתשובה, פעולות אחרות מעליה
  ].sort((a, b) => b.at.slice(0, 19).localeCompare(a.at.slice(0, 19)) || b.rank - a.rank);
  let lastDay = null, html = '';
  for (const it of items) {
    const day = dayLabel(it.at);
    if (day !== lastDay) { html += `<div class="day">${day}</div>`; lastDay = day; }
    html += it.html;
  }
  return html;
}

function detailActions(d) {
  const me = S.me.key, mgr = isMgr();
  const esc_ = d.status === 'escalated';
  const mine = (d.status === 'in_progress' || esc_) && d.assignee === me;
  const B = {
    take: l => `<button class="btn primary" data-act="take">${l || 'אני מטפל/ת בזה'}</button>`,
    // סימון כטופל – שתי אפשרויות ברורות
    handled: `<span class="done-split" role="group" aria-label="סימון כטופל">
      <button class="btn green" data-act="handled" title="הטיפול הסתיים">${ic('check')} טופל – הושלם</button>
      <button class="btn teal" data-act="handled-track" title="ענינו, ומחכים ללקוח (למשל ביקשנו קובץ)">${ic('eye')} טופל – במעקב</button></span>`,
    escalate: `<button class="btn violet" data-act="escalate">העבר למנהל</button>`,
    assign: `<button class="btn violet" data-act="assign">העבר לחבר צוות</button>`,
    reopen: l => `<button class="btn amber" data-act="reopen">${l || 'החזר לפניות הכלליות'}</button>`,
    release: `<button class="btn ghost sm" data-act="release">שחרר</button>`,
    ignore: `<button class="btn ghost sm" data-act="ignore" title="למשל: פרסומת או הודעת מערכת">לא פניה</button>`,
  };
  // חבר צוות יכול להעביר רק למנהל. מנהל מעביר לכל חבר צוות ומחזיר לכללי.
  const pass = mgr ? B.assign : B.escalate;
  if (esc_) return (mine ? B.release : !d.assignee ? B.take() : '') + B.handled + B.assign + B.reopen();
  if (d.status === 'new') return B.take() + B.handled + pass + B.ignore;
  if (d.status === 'in_progress' && mine) return B.handled + pass + B.release;
  if (d.status === 'in_progress') return B.take(`קח ממנו לטיפול שלי`) + B.assign + B.reopen() + B.handled;
  if (d.readOnly) return '';
  if (d.status === 'handled') {
    const canTrack = mgr || !d.assignee || d.assignee === me;
    const tr = !canTrack ? '' : d.tracking
      ? `<button class="btn green" data-act="track-off" title="הטיפול הסתיים – יוצא מרשימת המעקב">${ic('check')} סמן כהושלם</button>`
      : `<button class="btn teal" data-act="track-on" title="מחכים ללקוח – נכנס לרשימת המעקב">${ic('eye')} העבר למעקב</button>`;
    return B.take('תגובה נוספת') + tr + (mgr ? B.assign + B.reopen() : '');
  }
  if (d.status === 'ignored') return mgr ? B.reopen() : '';
  return '';
}

// הודעה שהמנהל הקפיץ – בשיחה (ובראש הפניה, כל עוד לא נקראה)
function pushNote(n, pinned) {
  const seen = n.seenAt ? `${ic('check')} נקראה${n.toName ? ` ע״י ${esc(n.toName)}` : ''} · ${hm(n.seenAt)}` : `${ic('clock')} טרם נקראה`;
  return `<div class="note push ${pinned ? 'pinned' : ''}">
    <div class="n-head">
      <span class="pn-badge">${ic('bell')}הודעה מהמנהל</span>
      <b>${esc(n.user)}</b>${n.toName ? `<span class="pn-to">אל ${esc(n.toName)}</span>` : ''}
      <span class="n-time">${hm(n.at)}</span>
      ${n.canDelete && !pinned && !(S.detail && S.detail.readOnly) ? `<button class="n-del" data-note-del="${esc(n.id)}" title="מחיקת ההודעה">✕</button>` : ''}
    </div>
    ${n.text ? `<div class="n-body">${esc(n.text)}</div>` : `<div class="n-body pn-empty">בלי טקסט – בקשה לעבור על הפניה</div>`}
    <div class="pn-foot">${n.canAck ? `<button class="btn sm pn-ack" data-push-ack>${ic('check')} קראתי</button><span class="pn-hint">ההודעה תרד מראש הרשימה</span>` : `<span class="pn-seen ${n.seenAt ? 'ok' : ''}">${seen}</span>`}</div>
  </div>`;
}
const pinnedPushes = d => (d.notes || []).filter(n => n.kind === 'push' && n.canAck);

// למי להקפיץ כברירת מחדל: מי שהפניה אצלה; בפניה שהועברה למנהל – מי שהעבירה
function pushDefault(d) {
  const me = S.me.key, ok = k => k && k !== me && pushTargets().some(u => u.key === k);
  if (ok(d.assignee)) return d.assignee;
  const esc_ = [...(d.events || [])].reverse().find(e => e.action === 'escalate');
  return esc_ && ok(esc_.userKey) ? esc_.userKey : '';
}
const pushTargets = () => (S.cfg.team || []).filter(u => !u.deleted && u.key !== S.me.key && u.role !== 'manager');
// מנהלים אחרים (חוץ ממני) – מאחורי כפתור נפרד, כדי לא להעמיס
const pushMgrTargets = () => (S.cfg.team || []).filter(u => !u.deleted && u.key !== S.me.key && u.role === 'manager');

// מנהל: במקום הערה פנימית – הקפצת הודעה למזכירה (או למנהל אחר)
function pushBox(d) {
  const to = S.pushTo[d.id] ?? pushDefault(d);
  const list = pushTargets(), mgrs = pushMgrTargets();
  const toMgr = !!to && mgrs.some(u => u.key === to);
  const mgrOpen = toMgr || !!S.pushMgrOpen[d.id];
  const chip = (u, mgr) => `<button type="button" role="radio" aria-checked="${u.key === to}" class="pb-who ${u.key === to ? 'on' : ''}" data-push-to="${esc(u.key)}" style="--c:${teamColor(u.key)}">${avatar(u.name, teamColor(u.key), 'xs team')}${esc(u.name)}${u.key === d.assignee ? `<i>${mgr ? 'אצלו' : 'אצלה'}</i>` : ''}</button>`;
  const note = !to ? ''
    : toMgr ? `<div class="pb-note">הפניה נשארת במקומה · תופיע אצל ${esc(teamName(to))} בראש "הפניות שלי"</div>`
    : to !== d.assignee && d.status !== 'handled' ? `<div class="pb-note">הפניה תעבור לטיפול של ${esc(teamName(to))}</div>`
    : to !== d.assignee ? `<div class="pb-note">הפניה תיפתח מחדש אצל ${esc(teamName(to))}</div>` : '';
  // מקופל כברירת מחדל – שורה אחת, כדי שהשיחה עצמה תקבל את המקום. טיוטה נשמרת גם כשמקפלים.
  const open = S.pushOpen;
  const head = `<button type="button" class="pb-head pb-toggle" id="pb-toggle" aria-expanded="${open}"><span class="pb-ic">${ic('bell')}</span><span class="pb-title">${open ? (toMgr ? 'הקפץ הודעה זו למנהל' : 'הקפץ הודעה זו למזכירה') : (toMgr ? 'הקפצה למנהל' : 'הקפצה למזכירה')}</span>
      ${open ? `<span class="pb-sub">${toMgr ? 'תופיע אצלו' : 'תופיע אצלה'} בראש הפתוחות, מודגשת, עם השם שלך · לא נשלחת לתורם</span>` : ''}${!open && S.noteDraft[d.id] ? '<span class="pb-draft">יש טיוטה</span>' : ''}${ic('chev', 'chev')}</button>`;
  if (!open) return `<div class="push-box closed">${head}</div>`;
  return `<div class="push-box">
    ${head}
    <div class="pb-to" role="radiogroup" aria-label="למי להקפיץ">${list.map(u => chip(u, false)).join('') || '<span class="muted">אין מזכירות פעילות</span>'}
      ${mgrs.length ? `<button type="button" class="pb-mgr-btn ${mgrOpen ? 'on' : ''}" data-push-mgr aria-expanded="${mgrOpen}">${ic('user')}הקפצה למנהל${ic('chev', 'chev')}</button>` : ''}</div>
    ${mgrs.length && mgrOpen ? `<div class="pb-to pb-mgrs" role="radiogroup" aria-label="הקפצה למנהל"><span class="pb-lbl">מנהלים:</span>${mgrs.map(u => chip(u, true)).join('')}</div>` : ''}
    <div class="nb-row">
      <textarea id="note-text" rows="1" maxlength="2000" placeholder="הוספת טקסט (לא חובה) – ${toMgr ? 'מה חשוב שיֵדע' : 'מה חשוב שתדע'}…">${esc(S.noteDraft[d.id] || '')}</textarea>
      <button type="button" class="btn sm push-btn" id="push-send" ${to ? '' : 'disabled'}>${ic('send')} הקפצה</button>
    </div>
    ${note}
  </div>`;
}

// סיווג קטגוריות – כפתור אחד שפותח/סוגר את כל התגיות. סגור: רק מה שנבחר.
function catsBox(d) {
  const chosen = S.cfg.categories.filter(c => d.categories.includes(c.key));
  return `<div class="d-cats ${S.catsOpen ? 'open' : ''}" id="d-cats">
    <button type="button" class="cats-btn" id="cats-btn" aria-expanded="${S.catsOpen}">${ic('tag')}<span>סיווג קטגוריות</span>${ic('chev', 'chev')}</button>
    <span class="cats-sel">${chosen.map(c => `<span class="cat-dot" style="--c:${c.color}">${esc(c.name)}</span>`).join('')}</span>
    <div class="cats-all">${S.cfg.categories.map(c =>
      `<button class="cat-toggle ${d.categories.includes(c.key) ? 'on' : ''}" data-cat="${c.key}" style="--c:${c.color}" ${d.readOnly ? 'disabled' : ''}>${esc(c.name)}</button>`).join('')}</div>
  </div>`;
}

// הערות פנימיות – לא נשלחות לתורם
function notesBox(d) {
  if (isMgr()) return pushBox(d);
  return `<div class="notes-box">
    <div class="nb-head"><span>הערה פנימית</span><span class="nb-who">רואים: את/ה, המנהל, ומי שהפניה אצלו · לא נשלחת לתורם</span></div>
    <div class="nb-row">
      <textarea id="note-text" rows="1" maxlength="2000" placeholder="מה עשיתי, למה, מה עוד צריך…">${esc(S.noteDraft[d.id] || '')}</textarea>
      <button type="button" class="btn sm note-btn" id="note-add">הוספה</button>
    </div>
  </div>`;
}

// מסך מלא: מסתירים את סרגל הצד ואת הרשימה, הפניה תופסת את כל הרוחב
// כפתור אייקון בפינה, כמו בחלון: ריבוע להגדלה, שני ריבועים לחזרה
const wideBtn = on => { const t = on ? 'חזרה לגודל רגיל – עם רשימת הפניות (Esc)' : 'מסך מלא – הפניה על כל המסך';
  return `<button type="button" class="wide-btn" id="wide-btn" aria-pressed="${on}" aria-label="${t}" title="${t}">${ic(on ? 'shrink' : 'expand')}</button>`; };
function applyWide() { $('#layout').classList.toggle('wide', !!(S.wide && S.detail)); }
function setWide(on) {
  S.wide = on; ls.set('koh.wide', on); applyWide();
  const b = $('#wide-btn');
  if (b) { b.outerHTML = wideBtn(on); $('#wide-btn').focus(); }
  if (!on && S.selId) requestAnimationFrame(() => $(`#list [data-id="${CSS.escape(S.selId)}"]`)?.scrollIntoView({ block: 'nearest' }));
}

function renderDetail() {
  const d = S.detail, el = $('#detail');
  applyWide();
  if (!d) { el.innerHTML = `<div class="empty-detail"><img class="empty-crest" src="images/koh/koh-logo-white.png" alt="" aria-hidden="true"><div>בחרו פניה מהרשימה כדי לראות את כל השיחה</div></div>`; return; }
  const me = S.me.key;
  const esc_ = d.status === 'escalated';
  const mine = (d.status === 'in_progress' || esc_) && d.assignee === me;
  const other = (d.status === 'in_progress' || esc_) && !!d.assignee && d.assignee !== me;
  // "העבר במייל" – בכל סטטוס, למי שמותר לה לפעול בפניה
  const fwdBtn = d.readOnly ? '' : `<button class="btn ghost" data-act="forward" title="שליחת השרשור לכתובת מייל מחוץ לדשבורד">${ic('fwd')} העבר במייל</button>`;
  const actions = detailActions(d) + fwdBtn;

  let owner = '';
  if (d.assignee) owner = `<span class="owner">${avatar(d.assigneeName, teamColor(d.assignee), 'sm team')} ${
    d.status === 'handled' ? (d.assignee === me ? 'טופלה על ידך' : `טופלה על ידי <b>${esc(d.assigneeName)}</b>`)
    : mine ? 'בטיפול שלך' : `בטיפול של <b>${esc(d.assigneeName)}</b>`}</span>`;

  let composer;
  if (mine) composer = composerHtml(d);
  else if (d.status === 'new' || (esc_ && !d.assignee)) composer = `<div class="locked">כדי לענות, לחצו <b>"אני מטפל/ת בזה"</b>. כך אף אחד אחר לא יענה במקביל.</div>`;
  else if (d.readOnly) composer = `<div class="locked">${ic('eye')} צפייה בלבד – הפניה ${d.status === 'in_progress' ? 'בטיפול של' : 'טופלה על ידי'} <b>${esc(d.assigneeName || 'הצוות')}</b>. אפשר לקרוא ולחפש, בלי לקחת או לענות.</div>`;
  else if (other) composer = `<div class="locked">${ic('lock')} <b>${esc(d.assigneeName)}</b> מטפל/ת בפניה הזו. אפשר לקרוא, אבל לא לענות.</div>`;
  else composer = '';

  el.innerHTML = `
    <div class="d-head">
      <button class="btn ghost sm back-btn" data-act="back">→ חזרה לרשימה</button>
      <div class="d-top">
        ${avatar(d.fromName, custColor(d.fromEmail), 'lg')}
        <div class="d-who">
          <div class="d-line"><span class="d-name">${esc(d.fromName)}</span><span class="d-email"><a href="mailto:${esc(d.fromEmail)}">${esc(d.fromEmail)}</a></span>${canDelThread(d) ? threadDelBtn(d) : ''}</div>
          <div class="d-subj" title="${esc(d.subject)}">${esc(d.subject)}</div>
        </div>
        <div class="d-state">
        <span class="pill ${stKey(d)}">${d.tracking ? ic('eye') : ''}${esc(d.status === 'escalated' ? 'אצל המנהל · ' + (MGR_LABEL[d.mgr] || '') : d.status === 'handled' ? doneText(d) : STATUS[d.status])}</span>
        ${d.tracking ? `<span class="pill track-age" title="מאז התשובה האחרונה ללקוח">${trackAge(d.lastActivity)}</span>` : ''}
        ${d.outbound ? `<span class="pill outbound" title="הפניה נפתחה במייל שנשלח יזום מהדשבורד">${ic('mail')}מייל יזום</span>` : ''}
        ${d.fromTracking ? '<span class="pill from-track">הלקוח חזר – הפניה הייתה במעקב</span>' : ''}
        ${d.assigned ? '<span class="pill assigned">הועבר אליך ע״י המנהל</span>' : ''}
        ${d.returned ? `<span class="pill returned">${d.forwardedFrom ? 'תשובה למייל שהועבר' : 'הלקוח כתב שוב אחרי שענינו'}</span>` : ''}
        ${d.bounced ? `<span class="pill bounced${d.bounced.seen ? ' seen' : ''}">${ic('bounce')}לא הגיע ליעד</span>` : ''}
        ${d.overdue ? `<span class="pill overdue">${waitText(d.lastIncoming)}</span>` : ''}
        ${owner}
        </div>
        ${catsBox(d)}
        ${d.readOnly || !isMgr() ? '' : pushBox(d)}
        ${wideBtn(S.wide)}
      </div>
      <div id="t-ask-slot">${canDelThread(d) ? threadAskBar(d) : ''}</div>
      ${actions || (!d.readOnly && !isMgr()) ? `<div class="d-bar">
        ${actions ? `<div class="d-actions">${actions}</div>` : ''}
        ${d.readOnly || isMgr() ? '' : notesBox(d)}
      </div>` : ''}
    </div>
    ${pinnedPushes(d).map(n => pushNote(n, true)).join('')}
    ${bounceAlert(d)}
    ${forwardBar(d)}
    ${heldPanel(d)}
    ${composer}
    <div class="convo" id="convo">${timeline(d)}</div>`;
  renderFiles();
  renderSendState();
  const cv = $("#convo"); requestAnimationFrame(() => { cv.scrollTop = 0; });
}

// נמען התשובה: ברירת המחדל היא הפונה, ואפשר לשנות ידנית (נשמר לכל פניה עד השליחה)
const defTo = d => d.replyTo || d.fromEmail || '';
const toOf = d => S.toBy[d.id] ?? defTo(d);
// אפשר כמה נמענים – מופרדים בפסיק, נקודה-פסיק או רווח
const toList = d => [...new Set(toOf(d).split(/[,;\s]+/).map(s => s.trim()).filter(Boolean).map(s => s.toLowerCase()))];
const toChanged = d => { const l = toList(d); return !(l.length === 1 && l[0] === defTo(d).toLowerCase()); };
function toNote(d) {
  const l = toList(d), def = defTo(d).toLowerCase();
  if (!l.length) return 'חסרה כתובת מייל של הנמען.';
  if (l.length === 1) return `שימו לב: התשובה תישלח לכתובת אחרת מזו של הפונה (${defTo(d)}).`;
  return `התשובה תישלח ל-${l.length} נמענים` + (l.includes(def) ? ', כולל הפונה.' : `. שימו לב: הפונה (${defTo(d)}) לא ביניהם.`);
}
const validEmail = s => /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:".]{2,}$/.test(s);

// ברירת המחדל: בלי ציטוט – מצרפים רק כשמסמנים
const quoteOn = d => !!d.quote && d.quote.mode !== 'none' && !!S.quoteBy[d.id];
// מה יצוטט בתחתית התשובה (בפניה שהועברה מהצוות – רק הודעת הפונה, בלי ההתכתבות הפנימית)
function quoteHtml(d) {
  const q = d.quote; if (!q) return '';
  if (q.mode === 'none') return `<div class="c-quote none">${esc(q.label)}</div>`;
  const off = !quoteOn(d);
  return `<div class="c-quote ${off ? 'off' : ''}" id="c-quote">
      <span class="q-lbl">${off ? 'התשובה תישלח בלי ציטוט' : `יצורף ציטוט: ${esc(q.label)}`}</span>
      ${q.forwarded ? '<span class="q-safe">ההתכתבות הפנימית לא תישלח ללקוח</span>' : ''}
      <label class="q-off"><input type="checkbox" id="add-quote" ${off ? '' : 'checked'}> ${q.forwarded ? 'צירוף ההודעה של הפונה' : 'צירוף ציטוט'}</label>
      ${off ? '' : `<details class="q-prev"><summary>מה הלקוח יראה</summary><div class="q-body" dir="auto">${esc(q.preview)}</div></details>`}
    </div>`;
}

function composerHtml(d) {
  const blocked = S.status.send && S.status.send.ok === false;
  return `
    <form class="composer" id="composer" novalidate>
      <div class="c-head">
        <label for="reply-to">תשובה אל</label>
        <input type="text" inputmode="email" id="reply-to" class="c-to" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(toOf(d))}" placeholder="name@example.com, other@example.com" title="אפשר לשנות את הנמען, או להוסיף כתובות נוספות מופרדות בפסיק">
        <button type="button" class="c-to-reset" id="reply-to-reset" title="חזרה לכתובת של הפונה" ${toChanged(d) ? '' : 'hidden'}>חזרה לפונה</button>
        <span>· תישלח במייל באותה שרשרת · לכמה נמענים: הפרידו בפסיק</span>
      </div>
      <div class="c-to-note" id="reply-to-note" ${toChanged(d) ? '' : 'hidden'}>${esc(toNote(d))}</div>
      ${d.replyToTeam && !toChanged(d) ? `<div class="c-warn" id="reply-to-team">שימו לב: הכתובת ${esc(defTo(d))} שייכת לצוות, ולא זוהה בשרשור מי הפונה. אם התשובה מיועדת ללקוח – כתבו את הכתובת שלו בשדה "תשובה אל".</div>` : ''}
      ${quoteHtml(d)}
      ${blocked ? `<div class="c-warn">שליחת מיילים לא זמינה כרגע בשרת, ולכן התשובה כנראה לא תישלח. אפשר לכתוב – הטיוטה נשמרת.</div>` : ''}
      <div class="c-box" id="c-box">
        <textarea id="reply-body" dir="${S.trOrig[d.id] != null ? 'ltr' : 'auto'}" placeholder="כתבו כאן את התשובה…">${esc(S.drafts[d.id] || '')}</textarea>
        <div class="files" id="files"></div>
        <div class="c-foot">
          <span class="c-hint">אפשר לגרור קבצים לכאן · Ctrl+Enter לשליחה</span>
          <div class="c-btns">
            ${trReplyBtn(d)}
            <label class="btn ghost sm file-btn">${ic('clip')} צירוף קובץ<input type="file" id="file-input" multiple hidden></label>
            <button class="btn teal send-track" type="button" id="send-track-btn" title="התשובה תישלח, והפניה תעבור ל&quot;טופלו – במעקב&quot; (למשל כשביקשנו מהלקוח קובץ)">${ic('eye')} שליחה והשארה במעקב</button>
            <button class="btn primary" type="submit" id="send-btn" title="התשובה תישלח, והפניה תעבור ל&quot;טופלו – הושלם&quot;">שליחה</button>
          </div>
        </div>
        <div class="drop-hint">${ic('clip')} שחררו כאן כדי לצרף</div>
      </div>
      <div id="send-state"></div>
    </form>`;
}

function renderFiles() {
  const fl = $('#files'); if (!fl || !S.detail) return;
  const files = filesOf(S.detail.id);
  const total = files.reduce((a, f) => a + f.size, 0);
  const locked = S.sending === S.detail.id;
  fl.hidden = !files.length;
  fl.innerHTML = files.map((f, i) => `
    <span class="file">
      <span class="f-ic">${fileIcon(f.name, f.type)}</span>
      <span class="f-name" title="${esc(f.name)}">${esc(f.name)}</span>
      <span class="f-sz">${fmtSize(f.size)}</span>
      ${locked ? '' : `<button type="button" data-rm="${i}" title="הסרת הקובץ">✕</button>`}
    </span>`).join('') +
    (files.length ? `<span class="f-total ${total > MAX_TOTAL ? 'bad' : ''}">${files.length} ${files.length === 1 ? 'קובץ' : 'קבצים'} · ${fmtSize(total)}${total > MAX_TOTAL ? ' – מעל 24MB, הסירו קבצים' : ''}</span>` : '');
}

function addFiles(list) {
  if (!S.detail || S.sending === S.detail.id) return;
  const files = filesOf(S.detail.id), problems = [];
  for (const f of list) {
    if (!f.size) { problems.push(`"${f.name}" ריק או שאינו קובץ`); continue; }
    if (f.size > MAX_FILE) { problems.push(`"${f.name}" גדול מדי (${fmtSize(f.size)}). המקסימום לקובץ הוא 20MB`); continue; }
    if (files.length >= MAX_FILES) { problems.push(`אפשר לצרף עד ${MAX_FILES} קבצים`); break; }
    if (files.some(x => x.name === f.name && x.size === f.size)) continue;
    files.push(f);
  }
  renderFiles();
  if (problems.length) toast(problems.join(' · '), 'err');
}

// מצב השליחה בתוך אזור הכתיבה: התקדמות, הצלחה או שגיאה עם "נסו שוב"
function renderSendState(p) {
  const el = $('#send-state'); if (!el || !S.detail) return;
  const id = S.detail.id;
  const box = $('#c-box'), btn = $('#send-btn'), ta = $('#reply-body'), fb = $('.file-btn');
  const busy = S.sending === id;
  if (box) box.classList.toggle('busy', busy);
  if (ta) ta.readOnly = busy;
  const ti = $('#reply-to'); if (ti) ti.readOnly = busy;
  const tb = $('#send-track-btn'), trk = busy && S.sendTrack;
  if (btn) { btn.disabled = busy; btn.innerHTML = busy && !trk ? '<span class="spin"></span> שולח…' : 'שליחה'; }
  if (tb) { tb.disabled = busy; tb.hidden = S.detail.status === 'escalated'; tb.innerHTML = trk ? '<span class="spin"></span> שולח…' : `${ic('eye')} שליחה והשארה במעקב`; }
  if (fb) fb.classList.toggle('disabled', busy);
  if (busy) {
    p = p || S.sendProgress || { stage: 'send' };
    const hasFiles = p.total > 0;
    const pct = hasFiles ? Math.round((p.loaded / p.total) * 100) : 0;
    const step = (n, label, state, extra = '') => `<div class="st ${state}"><span class="st-dot">${state === 'done' ? '✓' : n}</span><span>${label}${extra}</span></div>`;
    const same = el.firstElementChild && el.firstElementChild.classList.contains('progress');
    el.innerHTML = `<div class="send-box progress${same ? ' still' : ''}">
      ${hasFiles ? step(1, 'מעלה את הקבצים לשרת', p.stage === 'upload' ? 'now' : 'done', p.stage === 'upload' ? ` · ${pct}% (${fmtSize(p.loaded)} מתוך ${fmtSize(p.total)})` : '') : ''}
      ${step(hasFiles ? 2 : 1, 'שולח את המייל ללקוח', p.stage === 'send' ? 'now' : '', p.stage === 'send' ? ' – זה יכול לקחת כמה שניות' : '')}
      <div class="bar ${p.stage === 'send' ? 'indet' : ''}"><span style="width:${p.stage === 'upload' ? pct : 100}%"></span></div>
    </div>`;
  } else if (S.sendErr[id]) {
    el.innerHTML = `<div class="send-box err" role="alert">
      <div class="se-title">התשובה לא נשלחה</div>
      <div class="se-msg">${esc(S.sendErr[id])}</div>
      <div class="se-foot">הטקסט והקבצים נשמרו – לא צריך לכתוב מחדש.
        <button type="button" class="btn sm red" id="retry-btn">נסו לשלוח שוב</button>
        <button type="button" class="btn ghost sm" id="err-x">סגירה</button></div>
    </div>`;
  } else if (S.sentOk[id]) {
    el.innerHTML = `<div class="send-box ok" role="status">✓ התשובה נשלחה בהצלחה ל-<b>${esc(S.sentOk[id])}</b>.</div>`;
  } else el.innerHTML = '';
}

// שליחה עם מעקב התקדמות (XHR – כדי לראות את העלאת הקבצים)
function postWithProgress(url, fd, onUp) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api' + url);
    x.timeout = 180000;
    x.upload.onprogress = e => e.lengthComputable && onUp(e.loaded, e.total);
    x.upload.onload = () => onUp(-1, -1);
    x.onload = () => {
      let data = null; try { data = JSON.parse(x.responseText); } catch {}
      if (x.status === 401) { showLogin(); return reject(new Error('פג תוקף הכניסה – התחברו שוב ונסו לשלוח.')); }
      if (x.status >= 200 && x.status < 300 && data) resolve(data); else reject(new Error(httpError(x.status, data)));
    };
    x.onerror = () => reject(new Error('אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.'));
    x.ontimeout = () => reject(new Error('השליחה לקחה יותר מדי זמן ונעצרה. ייתכן שהמייל לא נשלח – רעננו את הפניה ובדקו לפני שליחה חוזרת.'));
    x.send(fd);
  });
}

// track = true → "שליחה והשארה במעקב"
async function sendReply(track = false) {
  const d = S.detail; if (!d || S.sending) return;
  const id = d.id;
  const body = ($('#reply-body').value || '').trim();
  if (!body) { $('#reply-body').focus(); $('#c-box').classList.add('shake'); setTimeout(() => $('#c-box')?.classList.remove('shake'), 500); return toast('כתבו תשובה לפני השליחה', 'err', 4000); }
  const tl = toList(d), to = tl.join(', '), badTo = tl.find(a => !validEmail(a));
  if (!tl.length || badTo) { $('#reply-to')?.focus(); return toast(badTo ? `כתובת המייל של הנמען לא תקינה: ${badTo}` : 'חסרה כתובת מייל של הנמען', 'err', 5000); }
  if (tl.length > 10) { $('#reply-to')?.focus(); return toast('אפשר לשלוח לעד 10 נמענים במייל אחד', 'err', 5000); }
  const other = toChanged(d);
  const files = filesOf(id);
  const total = files.reduce((a, f) => a + f.size, 0);
  if (total > MAX_TOTAL) return toast('הקבצים גדולים מדי יחד (מעל 24MB). הסירו חלק מהם ונסו שוב.', 'err');
  const fd = new FormData(); fd.append('body', body); if (other) fd.append('to', to);
  track = track && d.status !== 'escalated'; if (track) fd.append('track', '1');
  if (d.quote && d.quote.mode !== 'none') fd.append('quote', quoteOn(d) ? '1' : '0');
  files.forEach(f => fd.append('files', f));

  S.sending = id; S.sendTrack = track; delete S.sendErr[id]; delete S.sentOk[id];
  S.sendProgress = files.length ? { stage: 'upload', loaded: 0, total } : { stage: 'send' };
  renderFiles(); renderSendState();
  try {
    const res = await postWithProgress(`/inquiries/${encodeURIComponent(id)}/reply`, fd, (loaded, tot) => {
      S.sendProgress = loaded < 0 || loaded >= tot ? { stage: 'send', loaded: total, total } : { stage: 'upload', loaded, total: tot };
      if (S.detail && S.detail.id === id) renderSendState();
    });
    S.sending = null; S.sendProgress = null;
    delete S.drafts[id]; delete S.trOrig[id]; delete S.toBy[id]; delete S.quoteBy[id]; S.filesBy[id] = []; S.sentOk[id] = to;
    toast(`התשובה נשלחה ל-${other ? to : d.fromName}` + (track ? ' · הפניה במעקב' : ''), 'ok');
    if (S.detail && S.detail.id === id) { S.detail = res; renderDetail(); }
    loadList().catch(() => {});
  } catch (err) {
    S.sending = null; S.sendProgress = null; S.sendErr[id] = err.message;
    if (S.detail && S.detail.id === id) { renderFiles(); renderSendState(); $('#send-state')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    else toast(err.message, 'err');
  }
}

// ---------- data ----------
async function loadList() {
  const p = new URLSearchParams({ view: S.view, sub: S.sub });
  if (doneOn()) p.set('done', '1');
  if (S.view === 'member') p.set('member', S.member);
  if (isWorked()) { const r = wrParams(); p.set('from', r.from); p.set('to', r.to); }
  else if (S.range !== '') { p.set('from', daysBack(+S.range)); p.set('to', daysBack(0)); }
  if (S.category) p.set('category', S.category);
  if (S.q) p.set('q', S.q);
  const { items, counts, status, byCategory, subCounts, workedCounts } = await api('/inquiries?' + p);
  if (S.view === 'member' && workedCounts) S.workedCounts = workedCounts;
  S.items = items; S.counts = counts; S.status = status; S.byCategory = byCategory || {}; S.subCounts = subCounts;
  renderTop(); renderStats(); renderTabs(); renderNotice();
  if (S.screen !== 'inbox') return;
  renderChips(); renderListHead(); renderList();
}

// מעבר בין המסכים: פניות / ניהול מענה / ניהול צוות
function showScreen(name) {
  S.screen = name;
  const inbox = name === 'inbox';
  $('#layout').classList.toggle('manage-mode', !inbox);
  $('#manage').hidden = inbox;
  $('#layout').classList.remove('show-detail');
  renderTabs(); renderStats();
  if (inbox) { renderChips(); renderListHead(); renderList(); loadList().catch(() => {}); }
  else window.Manage && Manage.open(name);
}

// מעבר לתצוגת פניות (גם מכרטיס בניהול מענה)
function setView(v, sub, member) {
  S.view = v; S.sub = sub || 'open'; S.member = member || null;
  if (v !== 'handled' && S.sub !== 'done' && !doneOn()) S.range = '';
  S.selId = null; S.detail = null; S._listHtml = null;
  if (S.screen !== 'inbox') showScreen('inbox');
  renderDetail();
  $('#list').scrollTop = 0;
  return loadList();
}

async function openInquiry(id) {
  if (id !== S.selId) { S.catsOpen = false; S.delAsk = null; S.delThreadAsk = null; }
  S.selId = id;
  S.detail = await api('/inquiries/' + encodeURIComponent(id));
  if (S.detail.hidden) return gone();
  const it = S.items.find(x => x.id === id);
  if (it) { S.seen[id] = it.lastIncoming; ls.set('koh.seen', S.seen); }
  renderList(); renderDetail();
  $('#layout').classList.add('show-detail');
}

async function act(action) {
  const d = S.detail;
  if (action === 'back') { $('#layout').classList.remove('show-detail'); return; }
  if (action === 'escalate') { $('#esc-note').value = ''; S.escFiles = []; renderEscFiles(); $('#dlg-escalate').returnValue = ''; $('#dlg-escalate').showModal(); return; }
  if (action === 'assign') return openAssign();
  if (action === 'forward') return openForward();
  const msgs = { take: 'הפניה אצלך – אפשר לענות', release: 'הפניה שוחררה', handled: 'סומן: טופל – הושלם', 'handled-track': 'סומן: טופל – במעקב',
    'track-on': 'הפניה עברה למעקב', 'bounce-seen': 'סומן – ההודעה הוסרה מראש המסך', 'track-off': 'סומן: טופל – הושלם', reopen: 'הפניה חזרה לפניות הכלליות', ignore: 'הוסתר – לא פניה' };
  if (action === 'release' && ($('#reply-body')?.value.trim() || filesOf(d.id).length) && !confirm('יש טיוטה שלא נשלחה. לשחרר את הפניה בכל זאת? (הטיוטה תישמר)')) return;
  const clicked = document.querySelector(`[data-act="${action}"]`);
  document.querySelectorAll('.d-actions [data-act]').forEach(b => (b.disabled = true));
  if (clicked) clicked.innerHTML = '<span class="spin"></span> ' + clicked.textContent.replace(/^\S+\s/, '');
  try {
    const call = { 'handled-track': ['handled', { track: true }], 'track-on': ['tracking', { on: true }], 'track-off': ['tracking', { on: false }] }[action] || [action];
    S.detail = await api(`/inquiries/${encodeURIComponent(d.id)}/${call[0]}`, { method: 'POST', json: call[1] });
    delete S.sentOk[d.id];
    toast(msgs[action] || 'עודכן', 'ok');
    if (S.detail.hidden) { S.detail = null; S.selId = null; $('#layout').classList.remove('show-detail'); }
    await loadList(); renderDetail();
    if (action === 'take') $('#reply-body')?.focus();
  } catch (e) { toast(e.message, 'err'); await refresh().catch(() => {}); }
}

async function refresh() {
  await loadList();
  if (S.selId) { S.detail = await api('/inquiries/' + encodeURIComponent(S.selId)).catch(() => null); if (S.detail && S.detail.hidden) S.detail = null; renderDetail(); }
}

// הפניה כבר לא אצלך (הועברה / נלקחה) – סוגרים אותה בעדינות
function gone() {
  S.detail = null; S.selId = null;
  $('#layout').classList.remove('show-detail');
  renderDetail(); loadList().catch(() => {});
  toast('הפניה הזו כבר לא אצלך', 'info');
}

// העברה לחבר צוות (מנהל)
function openAssign() {
  const d = S.detail;
  const list = (S.cfg.team || []).filter(u => !u.deleted);
  $('#assign-list').innerHTML = list.map(u => `<button class="pick ${u.key === d.assignee ? 'cur' : ''}" value="${esc(u.key)}" style="--c:${teamColor(u.key)}">
    ${avatar(u.name, teamColor(u.key), 'sm team')}<span>${esc(u.name)}${u.key === S.me.key ? ' (אני)' : ''}</span>${u.role === 'manager' ? '<span class="role-b">מנהל</span>' : ''}${u.key === d.assignee ? '<span class="cur-b">אצלו עכשיו</span>' : ''}</button>`).join('');
  $('#dlg-assign').returnValue = '';
  $('#dlg-assign').showModal();
}

// מסמכים שמצרפים בהעברה למנהל
function renderEscFiles() {
  const el = $('#esc-files'), files = S.escFiles || [];
  const total = files.reduce((a, f) => a + f.size, 0);
  $('#esc-pick-ic').innerHTML = ic('clip');
  el.hidden = !files.length;
  el.innerHTML = files.map((f, i) => `<span class="file"><span class="f-ic">${fileIcon(f.name, f.type)}</span>
      <span class="f-name" title="${esc(f.name)}">${esc(f.name)}</span><span class="f-sz">${fmtSize(f.size)}</span>
      <button type="button" data-esc-rm="${i}" title="הסרת הקובץ">✕</button></span>`).join('') +
    (files.length ? `<span class="f-total ${total > MAX_TOTAL ? 'bad' : ''}">${files.length} ${files.length === 1 ? 'מסמך' : 'מסמכים'} · ${fmtSize(total)}${total > MAX_TOTAL ? ' – מעל 24MB, הסירו קבצים' : ''}</span>` : '');
}
function addEscFiles(list) {
  const files = S.escFiles || (S.escFiles = []), problems = [];
  for (const f of list) {
    if (!f.size) { problems.push(`"${f.name}" ריק או שאינו קובץ`); continue; }
    if (f.size > MAX_FILE) { problems.push(`"${f.name}" גדול מדי (${fmtSize(f.size)}). המקסימום לקובץ הוא 20MB`); continue; }
    if (files.length >= MAX_FILES) { problems.push(`אפשר לצרף עד ${MAX_FILES} מסמכים`); break; }
    if (!files.some(x => x.name === f.name && x.size === f.size)) files.push(f);
  }
  if (problems.length) toast(problems.join(' · '), 'err', 6000);
  renderEscFiles();
}

// ---------- מייל חדש לתורם ----------
function openCompose() {
  const dlg = $('#dlg-compose');
  $('#cm-clip').innerHTML = ic('clip'); $('#cm-eye').innerHTML = ic('eye');
  $('#cm-err').textContent = '';
  document.querySelectorAll('#dlg-compose .cm-row').forEach(r => r.classList.remove('bad'));
  renderComposeFiles();
  dlg.showModal();
  (!$('#cm-to').value ? $('#cm-to') : !$('#cm-subject').value ? $('#cm-subject') : $('#cm-body')).focus();
}
function renderComposeFiles() {
  const el = $('#cm-files'), files = S.cmFiles || [];
  const total = files.reduce((a, f) => a + f.size, 0), locked = S.cmSending;
  el.hidden = !files.length;
  el.innerHTML = files.map((f, i) => `<span class="file"><span class="f-ic">${fileIcon(f.name, f.type)}</span>
      <span class="f-name" title="${esc(f.name)}">${esc(f.name)}</span><span class="f-sz">${fmtSize(f.size)}</span>
      ${locked ? '' : `<button type="button" data-cm-rm="${i}" title="הסרת הקובץ">✕</button>`}</span>`).join('') +
    (files.length ? `<span class="f-total ${total > MAX_TOTAL ? 'bad' : ''}">${files.length} ${files.length === 1 ? 'קובץ' : 'קבצים'} · ${fmtSize(total)}${total > MAX_TOTAL ? ' – מעל 24MB, הסירו קבצים' : ''}</span>` : '');
}
function addComposeFiles(list) {
  if (S.cmSending) return;
  const files = S.cmFiles || (S.cmFiles = []), problems = [];
  for (const f of list) {
    if (!f.size) { problems.push(`"${f.name}" ריק או שאינו קובץ`); continue; }
    if (f.size > MAX_FILE) { problems.push(`"${f.name}" גדול מדי (${fmtSize(f.size)}). המקסימום לקובץ הוא 20MB`); continue; }
    if (files.length >= MAX_FILES) { problems.push(`אפשר לצרף עד ${MAX_FILES} קבצים`); break; }
    if (!files.some(x => x.name === f.name && x.size === f.size)) files.push(f);
  }
  if (problems.length) $('#cm-err').textContent = problems.join(' · ');
  renderComposeFiles();
}
function resetCompose() {
  ['#cm-to', '#cm-name', '#cm-subject', '#cm-body'].forEach(x => { $(x).value = ''; });
  S.cmFiles = []; renderComposeFiles();
}
async function sendCompose(track) {
  if (S.cmSending) return;
  const dlg = $('#dlg-compose'), err = $('#cm-err');
  const to = $('#cm-to').value.trim(), subject = $('#cm-subject').value.trim(), body = $('#cm-body').value.trim();
  const tl = to.split(/[,;\s]+/).filter(Boolean), badTo = tl.find(a => !validEmail(a));
  const bad = (sel, msg) => { const r = $(sel).closest('.cm-row'); r && r.classList.add('bad'); $(sel).focus(); err.textContent = msg; };
  document.querySelectorAll('#dlg-compose .cm-row').forEach(r => r.classList.remove('bad'));
  err.textContent = '';
  if (!tl.length) return bad('#cm-to', 'הזינו את כתובת המייל של התורם');
  if (badTo) return bad('#cm-to', `כתובת המייל לא תקינה: ${badTo}`);
  if (tl.length > 10) return bad('#cm-to', 'אפשר לשלוח לעד 10 נמענים במייל אחד');
  if (!subject) return bad('#cm-subject', 'כתבו נושא למייל');
  if (!body) { $('#cm-box').classList.add('shake'); setTimeout(() => $('#cm-box').classList.remove('shake'), 500); $('#cm-body').focus(); err.textContent = 'כתבו את תוכן המייל'; return; }
  const files = S.cmFiles || [];
  if (files.reduce((a, f) => a + f.size, 0) > MAX_TOTAL) { err.textContent = 'הקבצים גדולים מדי יחד (מעל 24MB). הסירו חלק מהם.'; return; }

  const fd = new FormData();
  fd.append('to', to); fd.append('name', $('#cm-name').value.trim()); fd.append('subject', subject); fd.append('body', body);
  if (track) fd.append('track', '1');
  files.forEach(f => fd.append('files', f));
  S.cmSending = true; dlg.classList.add('busy'); renderComposeFiles();
  const btns = ['#cm-send', '#cm-send-track', '#cm-cancel', '#cm-close'].map(x => $(x));
  btns.forEach(b => (b.disabled = true));
  const t = toast('שולח את המייל…', 'wait');
  try {
    const r = await postWithProgress('/compose', fd, (l, tot) => { if (files.length && l >= 0 && tot > 0 && l < tot) t.set(`מעלה קבצים… ${Math.round(l / tot * 100)}%`, 'wait'); });
    const who = $('#cm-name').value.trim() || tl[0];
    S.cmSending = false; dlg.classList.remove('busy'); btns.forEach(b => (b.disabled = false));
    resetCompose(); dlg.close();
    t.set(`המייל נשלח ל${who.includes('@') ? '-' : ''}${who}` + (track ? ' · הפניה במעקב' : ''), 'ok');
    await loadList().catch(() => {});
    if (r.id && !r.hidden && S.screen === 'inbox') {
      S.selId = r.id; S.detail = r; renderDetail(); $('#layout').classList.add('show-detail');
    }
  } catch (e) {
    S.cmSending = false; dlg.classList.remove('busy'); btns.forEach(b => (b.disabled = false)); renderComposeFiles();
    t.close(); err.textContent = 'המייל לא נשלח: ' + e.message;
  }
}
function bindCompose() {
  const dlg = $('#dlg-compose');
  $('#compose-open').addEventListener('click', openCompose);
  $('#cm-close').addEventListener('click', () => dlg.close());
  $('#cm-cancel').addEventListener('click', () => dlg.close());
  dlg.addEventListener('cancel', e => { if (S.cmSending) e.preventDefault(); });
  // לחיצה על הרקע סוגרת (הטיוטה נשמרת)
  dlg.addEventListener('mousedown', e => { if (e.target === dlg && !S.cmSending) dlg.close(); });
  $('#compose-form').addEventListener('submit', e => { e.preventDefault(); sendCompose(false); });
  $('#cm-send-track').addEventListener('click', () => sendCompose(true));
  $('#cm-body').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendCompose(false); } });
  // Enter בשדות העליונים לא שולח – רק עובר לשדה הבא
  const next = { '#cm-to': '#cm-name', '#cm-name': '#cm-subject', '#cm-subject': '#cm-body' };
  Object.keys(next).forEach(x => $(x).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $(next[x]).focus(); } }));
  dlg.addEventListener('input', e => { const r = e.target.closest('.cm-row'); if (r) r.classList.remove('bad'); if ($('#cm-err').textContent && !S.cmSending) $('#cm-err').textContent = ''; });
  $('#cm-file').addEventListener('change', e => { addComposeFiles([...e.target.files]); e.target.value = ''; });
  $('#cm-files').addEventListener('click', e => { const b = e.target.closest('[data-cm-rm]'); if (b) { S.cmFiles.splice(+b.dataset.cmRm, 1); renderComposeFiles(); } });
  const box = $('#cm-box'); let n = 0;
  box.addEventListener('dragenter', e => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); n++; box.classList.add('drag'); });
  box.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  box.addEventListener('dragleave', () => { if (--n <= 0) { n = 0; box.classList.remove('drag'); } });
  box.addEventListener('drop', e => { e.preventDefault(); n = 0; box.classList.remove('drag'); addComposeFiles([...e.dataTransfer.files]); });
  $('#cm-body').addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addComposeFiles(fs); } });
}

// ---------- העברה במייל (לכתובת מחוץ לדשבורד) ----------
const FW_MAX = 18 * 1024 * 1024;   // כמו בשרת (forward.js)
// פס בראש הפניה: תשובות שהתקבלו למייל שהועבר ממנה, או (בתשובה עצמה) קישור לפניה המקורית
function forwardBar(d) {
  const link = (id, txt) => id ? `<button type="button" class="btn ghost sm" data-goto="${esc(id)}">${txt}</button>` : '';
  const f = d.forwardedFrom;
  return (f ? `<div class="fw-bar">${ic('fwd')}<span>השיחה הזו היא על מייל שהועבר מהדשבורד${f.name ? `, מתוך הפניה של <b><bdi>${esc(f.name)}</bdi></b>` : ''}. תשובה מכאן תישלח לנמען, לא לפונה.</span>${link(f.id, 'לפניה המקורית')}</div>` : '')
    + (d.forwardReplies || []).map(r => `<div class="fw-bar ${r.bounced ? 'bad' : ''}">${ic(r.bounced ? 'bounce' : 'fwd')}<span>${r.bounced ? 'המייל שהועבר לא הגיע ליעד' : 'התקבלה תשובה למייל שהועבר'} (<bdi dir="ltr">${esc(r.to)}</bdi>)</span>${link(r.id, 'לצפייה')}</div>`).join('');
}
function openForward() {
  const d = S.detail; if (!d) return;
  const keep = S.fw && S.fw.id === d.id;   // אותה פניה – הנמען וההערה נשמרים אם החלון נסגר
  // עותק של מה שמוצג עכשיו: נשלח בדיוק מה שרואים בחלון, מהישנה לחדשה
  S.fw = { id: d.id, msgs: d.messages, firstQ: (d.messages.find(m => m.quoted) || {}).id, on: new Set(d.messages.map(m => String(m.id))), sending: false };
  if (!keep) { $('#fw-to').value = ''; $('#fw-note').value = ''; }
  $('#fw-badge').innerHTML = ic('fwd'); $('#fw-subject').textContent = d.fwdSubject;
  $('#fw-err').textContent = ''; $('#fw-files').checked = true;
  $('#dlg-forward .cm-row').classList.remove('bad');
  $('#fw-list').innerHTML = S.fw.msgs.map(m => {
    const out = m.direction === 'out', body = bodyText(m) || '(הודעה ללא טקסט)', q = m.id === S.fw.firstQ ? m.quoted : '';
    const files = m.attachments.length;
    return `<div class="fw-msg on" data-fw="${esc(String(m.id))}">
      <label class="fw-m-h"><input type="checkbox" checked><b><bdi>${esc(out ? 'צוות KOH' : m.name || m.email || 'הפונה')}</bdi></b>
        ${m.internal ? '<span class="fw-int">התכתבות פנימית</span>' : ''}${files ? `<span class="fw-att">${ic('clip')} ${files}</span>` : ''}
        <span class="fw-time">${m.dateUnknown ? '' : `${dayLabel(m.date)} · ${hm(m.date)}`}</span></label>
      <details><summary><bdi>${esc(body.replace(/\s+/g, ' ').slice(0, 110))}</bdi></summary><div class="fw-body" dir="auto">${esc(body)}${q ? `\n\nהיסטוריה קודמת:\n${esc(q)}` : ''}</div></details>
    </div>`;
  }).join('');
  paintForward();
  $('#dlg-forward').showModal();
  $('#fw-to').focus();
}
// מעדכן רק את הסיכומים (הרשימה עצמה נשארת, כדי שלא ייסגר טקסט שנפתח לקריאה)
function paintForward() {
  const f = S.fw, all = f.msgs.length, sel = f.msgs.filter(m => f.on.has(String(m.id)));
  document.querySelectorAll('#fw-list [data-fw]').forEach(el => {
    const on = f.on.has(el.dataset.fw); el.classList.toggle('on', on); el.querySelector('input').checked = on;
  });
  $('#fw-count').textContent = sel.length === all ? (all === 1 ? 'תועבר הודעה אחת' : `כל השרשור יועבר – ${all} הודעות`) : `יועברו ${sel.length} מתוך ${all} הודעות`;
  $('#fw-all').hidden = all < 2;
  $('#fw-all').textContent = sel.length === all ? 'ניקוי הבחירה' : 'בחירת הכול';
  const int = sel.filter(m => m.internal).length;
  $('#fw-warn').hidden = !int;
  $('#fw-warn').innerHTML = int ? `<span>${int === 1 ? 'הודעה אחת בשרשור היא' : `${int} הודעות בשרשור הן`} <b>התכתבות פנימית של הצוות</b>, והנמען יראה ${int === 1 ? 'אותה' : 'אותן'}.</span>${sel.length > int ? '<button type="button" class="btn ghost sm" id="fw-noint">להעביר בלעדיהן</button>' : ''}` : '';
  const atts = sel.flatMap(m => m.attachments), size = atts.reduce((a, x) => a + (x.size || 0), 0);
  $('#fw-files-row').hidden = !atts.length;
  $('#fw-files-lbl').textContent = `צירוף ${atts.length === 1 ? 'הקובץ' : `${atts.length} הקבצים`} שבהודעות (${fmtSize(size)})` + (size > FW_MAX ? ' – ייתכן שגדול מדי למייל אחד' : '');
  $('#fw-send').disabled = !sel.length || f.sending;
}
async function sendForward() {
  const f = S.fw, err = $('#fw-err'), dlg = $('#dlg-forward'); if (!f || f.sending) return;
  const list = $('#fw-to').value.split(/[,;\s]+/).filter(Boolean), badTo = list.find(a => !validEmail(a));
  const bad = msg => { $('#fw-to').closest('.cm-row').classList.add('bad'); $('#fw-to').focus(); err.textContent = msg; };
  err.textContent = '';
  if (!list.length) return bad('הזינו את כתובת המייל של הנמען');
  if (badTo) return bad(`כתובת המייל לא תקינה: ${badTo}`);
  if (list.length > 10) return bad('אפשר להעביר לעד 10 נמענים במייל אחד');
  f.sending = true; dlg.classList.add('busy'); paintForward();
  const btns = ['#fw-close', '#fw-cancel'].map(x => $(x)); btns.forEach(b => (b.disabled = true));
  $('#fw-send').innerHTML = '<span class="spin"></span> מעביר…';
  try {
    const r = await api(`/inquiries/${encodeURIComponent(f.id)}/forward`, { method: 'POST', json: {
      to: list.join(','), note: $('#fw-note').value.trim(), include: [...f.on], files: $('#fw-files').checked } });
    S.fw = null; dlg.close();
    toast(`השרשור הועבר אל ${list.join(', ')}`, 'ok');
    if (S.selId === f.id && !r.hidden) { S.detail = r; renderDetail(); }
  } catch (e) { f.sending = false; err.textContent = 'המייל לא הועבר: ' + e.message; }
  finally {
    dlg.classList.remove('busy'); btns.forEach(b => (b.disabled = false)); $('#fw-send').textContent = 'העברה';
    if (S.fw) paintForward();
  }
}
function bindForward() {
  const dlg = $('#dlg-forward'), busy = () => S.fw && S.fw.sending;
  ['#fw-close', '#fw-cancel'].forEach(x => $(x).addEventListener('click', () => dlg.close()));
  dlg.addEventListener('cancel', e => { if (busy()) e.preventDefault(); });
  $('#forward-form').addEventListener('submit', e => { e.preventDefault(); sendForward(); });
  // Enter בשדה הנמען לא שולח – רק עובר להערה
  $('#fw-to').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#fw-note').focus(); } });
  $('#fw-to').addEventListener('input', e => { e.target.closest('.cm-row').classList.remove('bad'); $('#fw-err').textContent = ''; });
  $('#fw-list').addEventListener('change', e => {
    const id = e.target.closest('[data-fw]').dataset.fw;
    e.target.checked ? S.fw.on.add(id) : S.fw.on.delete(id); paintForward();
  });
  $('#fw-all').addEventListener('click', () => { S.fw.on = new Set(S.fw.on.size === S.fw.msgs.length ? [] : S.fw.msgs.map(m => String(m.id))); paintForward(); });
  $('#fw-warn').addEventListener('click', e => { if (e.target.closest('#fw-noint')) { S.fw.msgs.filter(m => m.internal).forEach(m => S.fw.on.delete(String(m.id))); paintForward(); } });
}

async function addNote() {
  const d = S.detail, ta = $('#note-text'); if (!d || !ta) return;
  const text = ta.value.trim();
  if (!text) { ta.focus(); return; }
  const b = $('#note-add'); b.disabled = true;
  try {
    S.detail = await api(`/inquiries/${encodeURIComponent(d.id)}/notes`, { method: 'POST', json: { text } });
    delete S.noteDraft[d.id];
    renderDetail(); toast('ההערה נשמרה (לא נשלחה לתורם)', 'ok');
  } catch (e) { toast(e.message, 'err'); b.disabled = false; }
}

async function sendPush() {
  const d = S.detail, ta = $('#note-text'), b = $('#push-send'); if (!d || !b || b.disabled) return;
  const to = S.pushTo[d.id] ?? pushDefault(d);
  if (!to) { toast('בחרו למי להקפיץ את ההודעה', 'err'); return; }
  b.disabled = true; b.innerHTML = '<span class="spin"></span> מקפיץ…';
  try {
    S.detail = await api(`/inquiries/${encodeURIComponent(d.id)}/push`, { method: 'POST', json: { to, text: ta ? ta.value.trim() : '' } });
    delete S.noteDraft[d.id]; delete S.pushTo[d.id];
    toast(`ההודעה הוקפצה אל ${teamName(to)}`, 'ok');
    if (S.detail.hidden) { S.detail = null; S.selId = null; }
    renderDetail(); loadList().catch(() => {});
  } catch (e) { toast(e.message, 'err'); renderDetail(); }
}

async function ackPush(btn) {
  const d = S.detail; if (!d) return;
  btn.disabled = true;
  try {
    S.detail = await api(`/inquiries/${encodeURIComponent(d.id)}/push/seen`, { method: 'POST' });
    renderDetail(); loadList().catch(() => {});
  } catch (e) { toast(e.message, 'err'); btn.disabled = false; }
}

// ---------- events ----------
function bindApp() {
  const go = b => setView(b.dataset.view, b.dataset.sub || 'open').catch(err => toast(err.message, 'err'));
  $('#tabs').addEventListener('click', e => {
    const sc = e.target.closest('[data-screen]'); if (sc) return showScreen(sc.dataset.screen);
    const wr = e.target.closest('[data-wr]');
    if (wr) { if (wr.dataset.wr !== 'custom') S.wr = { preset: wr.dataset.wr }; return setView('member', 'worked', S.member).catch(err => toast(err.message, 'err')); }
    const ms = e.target.closest('[data-msub]'); if (ms) return setView('member', ms.dataset.msub, S.member).catch(err => toast(err.message, 'err'));
    const b = e.target.closest('[data-view]'); if (b) go(b);
  });
  $('#stats').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) go(b); });
  $('#notice').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) go(b); });
  $('#main-nav').addEventListener('click', e => { const b = e.target.closest('[data-screen]'); if (b && b.dataset.screen !== S.screen) showScreen(b.dataset.screen); });
  $('#list-head').addEventListener('click', e => {
    const sc = e.target.closest('[data-screen]'); if (sc) return showScreen(sc.dataset.screen);
    const sb = e.target.closest('[data-sub]'); if (sb) return setView(S.view, sb.dataset.sub, S.member);
    const rg = e.target.closest('[data-range]'); if (rg) { S.range = rg.dataset.range; loadList(); }
  });
  $('#cats-side-btn').addEventListener('click', () => { S.sideCatsOpen = !S.sideCatsOpen; ls.set('koh.sideCats', S.sideCatsOpen); renderChips(); });
  $('#chips').addEventListener('click', e => {
    if (e.target.closest('[data-done]')) { S.done = true; S.category = null; S._listHtml = null; return loadList().catch(err => toast(err.message, 'err')); }
    const b = e.target.closest('[data-cat]'); if (b) { S.done = false; S.category = b.dataset.cat || null; loadList(); }
  });
  let t; $('#search').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => {
    S.q = e.target.value.trim();
    // חיפוש כללי: מקלידים בחיפוש → עוברים ל"הכל" (כל התצוגות וכל הקטגוריות)
    // במסך מזכירה (מנהל) – החיפוש נשאר בתוך הפניות שלה
    if (S.q && S.view !== 'member' && (S.view !== 'all' || S.category || S.done)) { S.category = null; S.done = false; setView('all').catch(err => toast(err.message, 'err')); }
    else loadList();
  }, 250); });
  $('#list').addEventListener('click', e => { const li = e.target.closest('[data-id]'); if (li) openInquiry(li.dataset.id).catch(err => toast(err.message, 'err')); });

  const det = $('#detail');
  // לחיצה באמצעית (פתיחה בלשונית חדשה) על כפתור של Mimecast – גם היא נרשמת
  det.addEventListener('auxclick', e => { const hb = e.button === 1 && e.target.closest('[data-held]'); if (hb) heldClicked(hb.dataset.held); });
  det.addEventListener('click', async e => {
    const hb = e.target.closest('[data-held]'); if (hb) return heldClicked(hb.dataset.held);   // הקישור עצמו נפתח כרגיל
    const go = e.target.closest('[data-goto]'); if (go) return openInquiry(go.dataset.goto).catch(err => toast(err.message, 'err'));
    const a = e.target.closest('[data-act]'); if (a) return act(a.dataset.act);
    const rw = e.target.closest('[data-raw]');
    if (rw) { const box = $('#raw-' + rw.dataset.raw); box.hidden = !box.hidden; rw.textContent = box.hidden ? 'הצגת המייל המקורי' : 'הסתרת המייל המקורי'; return; }
    const q = e.target.closest('[data-q]');
    if (q) { const box = $('#q-' + q.dataset.q); box.hidden = !box.hidden; q.textContent = box.hidden ? 'הצג היסטוריה קודמת' : 'הסתר היסטוריה'; return; }
    const trb = e.target.closest('[data-tr]'); if (trb) return toggleTranslate(trb.dataset.tr);
    if (e.target.closest('#tr-reply-btn')) return translateReply();
    if (e.target.closest('#tr-reply-undo')) return undoReplyTr();
    const rm = e.target.closest('[data-rm]'); if (rm) { filesOf(S.detail.id).splice(+rm.dataset.rm, 1); renderFiles(); return; }
    if (e.target.closest('#note-add')) return addNote();
    if (e.target.closest('#push-send')) return sendPush();
    if (e.target.closest('[data-push-ack]')) return ackPush(e.target.closest('[data-push-ack]'));
    const pt = e.target.closest('[data-push-to]');
    if (pt) { S.pushTo[S.detail.id] = pt.dataset.pushTo; renderDetail(); return; }
    if (e.target.closest('[data-push-mgr]')) {
      const id = S.detail.id, open = !(S.pushMgrOpen[id] || pushMgrTargets().some(u => u.key === S.pushTo[id]));
      S.pushMgrOpen[id] = open;
      // סגירה כשנבחר מנהל – חוזרים לברירת המחדל (מזכירה)
      if (!open && pushMgrTargets().some(u => u.key === S.pushTo[id])) delete S.pushTo[id];
      renderDetail(); return;
    }
    if (e.target.closest('#wide-btn')) return setWide(!S.wide);
    if (e.target.closest('#pb-toggle')) { S.pushOpen = !S.pushOpen; ls.set('koh.pushOpen', S.pushOpen); renderDetail(); if (S.pushOpen) $('#note-text')?.focus(); return; }
    if (e.target.closest('#cats-btn')) { S.catsOpen = !S.catsOpen; $('#d-cats').classList.toggle('open', S.catsOpen); $('#cats-btn').setAttribute('aria-expanded', S.catsOpen); return; }
    if (e.target.closest('#send-track-btn')) return sendReply(true);
    if (e.target.closest('#t-del-yes')) return deleteThread();
    if (e.target.closest('#t-del-no')) { S.delThreadAsk = null; return threadDelPaint('#t-del-btn'); }
    if (e.target.closest('[data-tdel]')) { S.delThreadAsk = S.delThreadAsk ? null : S.detail.id; return threadDelPaint(S.delThreadAsk ? '#t-del-yes' : null); }
    if (S.delThreadAsk != null && !e.target.closest('.t-del-bar')) { S.delThreadAsk = null; threadDelPaint(); }
    const mdy = e.target.closest('[data-mdel-yes]'); if (mdy) return deleteMsg(+mdy.dataset.mdelYes);
    if (e.target.closest('[data-mdel-no]')) return delCancel();
    const md = e.target.closest('[data-mdel]'); if (md) return delAsk(+md.dataset.mdel);
    if (S.delAsk != null && !e.target.closest('.m-del-ask')) delCancel();
    const nd = e.target.closest('[data-note-del]');
    if (nd) {
      if (!confirm('למחוק את ההערה?')) return;
      try { S.detail = await api(`/inquiries/${encodeURIComponent(S.detail.id)}/notes/${encodeURIComponent(nd.dataset.noteDel)}`, { method: 'DELETE' }); renderDetail(); }
      catch (err) { toast(err.message, 'err'); }
      return;
    }
    if (e.target.closest('#retry-btn')) return sendReply(!!S.sendTrack);
    if (e.target.closest('#reply-to-reset')) { delete S.toBy[S.detail.id]; $('#reply-to').value = defTo(S.detail); $('#reply-to-reset').hidden = true; $('#reply-to-note').hidden = true; return; }
    if (e.target.closest('#err-x')) { delete S.sendErr[S.detail.id]; renderSendState(); return; }
    const c = e.target.closest('.cat-toggle');
    if (c) {
      const d = S.detail, k = c.dataset.cat;
      const cats = d.categories.includes(k) ? d.categories.filter(x => x !== k) : [...d.categories.filter(x => x !== 'general'), k];
      try { S.detail = await api(`/inquiries/${encodeURIComponent(d.id)}/categories`, { method: 'POST', json: { categories: cats } }); renderDetail(); loadList(); }
      catch (err) { toast(err.message, 'err'); }
    }
  });
  det.addEventListener('change', e => {
    if (e.target.id === 'file-input') { addFiles([...e.target.files]); e.target.value = ''; }
    if (e.target.id === 'add-quote') {
      S.quoteBy[S.detail.id] = e.target.checked;
      const el = $('#c-quote'); if (el) el.outerHTML = quoteHtml(S.detail);
    }
  });
  // גרירת קבצים והדבקת תמונות
  let dragN = 0;
  det.addEventListener('dragenter', e => { if (!$('#c-box') || !e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); dragN++; $('#c-box').classList.add('drag'); });
  det.addEventListener('dragover', e => { if ($('#c-box') && e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  det.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#c-box')?.classList.remove('drag'); } });
  det.addEventListener('drop', e => { if (!$('#c-box')) return; e.preventDefault(); dragN = 0; $('#c-box').classList.remove('drag'); addFiles([...e.dataTransfer.files]); });
  det.addEventListener('paste', e => { if (e.target.id !== 'reply-body') return; const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addFiles(fs); } });
  // Enter בשדה הנמען לא שולח את המייל – רק עובר לכתיבת התשובה
  det.addEventListener('keydown', e => { if (e.target.id === 'reply-to' && e.key === 'Enter') { e.preventDefault(); $('#reply-body')?.focus(); } });
  det.addEventListener('keydown', e => { if (e.target.id === 'reply-body' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendReply(); } });
  // Esc – יציאה ממסך מלא (לא כשמקלידים או כשחלון פתוח)
  det.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (S.delAsk != null) { e.stopPropagation(); delCancel(); }
    else if (S.delThreadAsk != null) { e.stopPropagation(); S.delThreadAsk = null; threadDelPaint('#t-del-btn'); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || S.delAsk != null || S.delThreadAsk != null || !$('#layout').classList.contains('wide') || document.querySelector('dialog[open]')) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    setWide(false);
  });
  det.addEventListener('keydown', e => { if (e.target.id === 'note-text' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); isMgr() ? sendPush() : addNote(); } });
  det.addEventListener('input', e => {
    if (e.target.id === 'reply-body') S.drafts[S.detail.id] = e.target.value;
    if (e.target.id === 'note-text') { S.noteDraft[S.detail.id] = e.target.value; e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px'; }
    if (e.target.id === 'reply-to') {
      S.toBy[S.detail.id] = e.target.value;
      const ch = toChanged(S.detail);
      $('#reply-to-reset').hidden = !ch; $('#reply-to-note').hidden = !ch; $('#reply-to-note').textContent = toNote(S.detail);
    }
  });
  det.addEventListener('submit', e => { e.preventDefault(); sendReply(); });

  $('#dlg-escalate').addEventListener('close', async () => {
    if ($('#dlg-escalate').returnValue !== 'ok') return;
    const files = S.escFiles || [];
    const t = toast(files.length ? 'מעלה את המסמכים ומעביר למנהל…' : 'מעביר לתיקיית המנהל…', 'wait');
    document.querySelectorAll('.d-actions [data-act]').forEach(b => (b.disabled = true));
    try {
      const fd = new FormData(); fd.append('note', $('#esc-note').value); files.forEach(f => fd.append('files', f));
      S.detail = await postWithProgress(`/inquiries/${encodeURIComponent(S.detail.id)}/escalate`, fd, (l, tot) => {
        if (files.length && l >= 0 && tot > 0 && l < tot) t.set(`מעלה את המסמכים… ${Math.round(l / tot * 100)}%`, 'wait');
      });
      S.escFiles = [];
      t.set(files.length ? `הפניה הועברה למנהל עם ${files.length === 1 ? 'מסמך אחד' : files.length + ' מסמכים'}` : 'הפניה הועברה למנהל', 'ok');
      if (S.detail.hidden) { S.detail = null; S.selId = null; $('#layout').classList.remove('show-detail'); }
      await loadList(); renderDetail();
    } catch (e) { t.set('ההעברה למנהל נכשלה: ' + e.message, 'err'); document.querySelectorAll('.d-actions [data-act]').forEach(b => (b.disabled = false)); }
  });

  // צירוף מסמכים בדיאלוג ההעברה למנהל
  $('#esc-file').addEventListener('change', e => { addEscFiles([...e.target.files]); e.target.value = ''; });
  $('#esc-files').addEventListener('click', e => { const b = e.target.closest('[data-esc-rm]'); if (b) { S.escFiles.splice(+b.dataset.escRm, 1); renderEscFiles(); } });
  const drop = $('#esc-drop');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); addEscFiles([...e.dataTransfer.files]); });
  $('#dlg-escalate').querySelector('button[value="ok"]').addEventListener('click', e => {
    if ((S.escFiles || []).reduce((a, f) => a + f.size, 0) > MAX_TOTAL) { e.preventDefault(); toast('המסמכים גדולים מדי יחד (מעל 24MB). הסירו חלק מהם.', 'err', 5000); }
  });

  $('#dlg-assign').addEventListener('close', async () => {
    const to = $('#dlg-assign').returnValue;
    if (!to || to === 'cancel' || !S.detail) return;
    const t = toast(`מעביר ל${teamName(to)}…`, 'wait');
    try {
      S.detail = await api(`/inquiries/${encodeURIComponent(S.detail.id)}/assign`, { method: 'POST', json: { to } });
      t.set(`הפניה הועברה ל${teamName(to)}`, 'ok'); await loadList(); renderDetail();
    } catch (e) { t.set(e.message, 'err'); }
  });

  // החלפת הסיסמה שלי
  $('#my-pass').addEventListener('click', () => { $('#p-old').value = ''; $('#p-new').value = ''; $('#p-err').textContent = ''; $('#dlg-pass').showModal(); $('#p-old').focus(); });
  $('#pass-form').addEventListener('submit', async e => {
    if (e.submitter && e.submitter.value === 'cancel') return;
    e.preventDefault();
    try {
      await api('/me/password', { method: 'POST', json: { old: $('#p-old').value, password: $('#p-new').value } });
      $('#dlg-pass').close(); toast('הסיסמה הוחלפה', 'ok');
    } catch (err) { $('#p-err').textContent = err.message; }
  });

  bindCompose();
  bindForward();
  $('#logout').addEventListener('click', async () => { await api('/logout', { method: 'POST' }).catch(() => {}); location.reload(); });
}

let started = false;
async function startApp() {
  S.cfg = await api('/config');
  S.me = S.cfg.me;
  $('#login').hidden = true; $('#app').hidden = false;
  $('#me-name').textContent = S.me.name;
  $('#me-role').textContent = S.me.manager ? 'מנהל' : '';
  document.body.classList.toggle('is-mgr', !!S.me.manager);
  $('#me-avatar').outerHTML = avatar(S.me.name, teamColor(S.me.key), 'sm team').replace('<span', '<span id="me-avatar"');
  if (!started) { bindApp(); started = true; }
  renderDetail();
  if (isMgr() && S.screen === 'inbox') showScreen('stats');   // הדף הראשי של המנהל: ניהול מענה
  loadList().catch(err => toast(err.message, 'err'));
  setInterval(async () => {
    if (document.hidden || document.querySelector('dialog[open]') || $('#app').hidden) return;
    await loadList().catch(() => {});
    if (S.screen !== 'inbox') { window.Manage && Manage.tick(); return; }
    const busy = S.sending || ['reply-body', 'reply-to', 'note-text'].includes(document.activeElement?.id) || (S.selId && filesOf(S.selId).length);
    if (S.selId && !busy) {
      const fresh = await api('/inquiries/' + encodeURIComponent(S.selId)).catch(e => /לא נמצאת אצלך/.test(e.message) ? { hidden: true } : null);
      if (fresh && fresh.hidden) gone();
      else if (fresh && JSON.stringify(fresh) !== JSON.stringify(S.detail)) { S.detail = fresh; renderDetail(); }
    }
  }, 20000);
}

window.addEventListener('beforeunload', e => { if (S.sending || S.cmSending || (S.fw && S.fw.sending)) { e.preventDefault(); e.returnValue = ''; } });

(async function boot() {
  bindLogin();
  const pub = await fetch('/api/public').then(r => r.json()).catch(() => ({}));
  if (pub.me) startApp(); else showLogin();
})();
