// "העברה במייל": שליחת כל השרשור של פניה לכתובת מחוץ לדשבורד.
// ההודעה המועברת נשמרת ב"נשלח" עם הכותרת X-KOH-Forward: <מזהה הפניה>, ולא נחשבת תשובה ללקוח:
// היא לא נכנסת לפניה המקורית ולא משנה את הסטטוס שלה. אם הנמען משיב – נפתחת פניה נפרדת
// (ראו engine.forwardGroups), כדי שתשובה אליו לעולם לא תתערבב עם ההתכתבות עם הלקוח.

// Gmail מגביל מייל ל-25MB אחרי קידוד (הקבצים גדלים בכשליש) – לכן 18MB לפני קידוד
const MAX_FILES_TOTAL = 18 * 1024 * 1024;

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtDate = iso => new Date(iso).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
// "[image: ...]" של החתימה שלנו, כשהלקוח מצטט אותה
const SIG_IMG = /^[ \t]*\[image:[ \t]*(קרן עולם התורה|koh-signature\.png)[ \t]*\][ \t]*\n?/gim;
const clean = s => String(s || '').replace(SIG_IMG, '').trim();

// msgs – ההודעות שנבחרו (כמו במסך), מהישנה לחדשה. firstQuoted – מזהה ההודעה שהציטוט שלה מוצג כ"היסטוריה קודמת"
function buildContent({ note, subject, msgs, firstQuoted, signatureHtml = '' }) {
  const P = 'font-family:Arial,sans-serif;text-align:right';
  const items = msgs.map(m => ({
    who: m.name && m.email && m.name !== m.email ? `${m.name} <${m.email}>` : (m.name || m.email || ''),
    to: m.direction === 'out' && m.to ? m.to : '',
    date: m.dateUnknown ? '' : fmtDate(m.date),
    body: clean(m.body) || '(הודעה ללא טקסט)',
    quoted: m.id === firstQuoted ? clean(m.quoted) : '',
    files: (m.attachments || []).map(a => a.name),
  }));
  const text = (note ? note + '\n\n' : '')
    + `---------- הודעה שהועברה ----------\nנושא: ${subject}\n`
    + items.map(x => `\nמאת: ${x.who}\n` + (x.date ? `תאריך: ${x.date}\n` : '') + (x.to ? `אל: ${x.to}\n` : '')
      + (x.files.length ? `קבצים: ${x.files.join(', ')}\n` : '') + `\n${x.body}\n` + (x.quoted ? `\nהיסטוריה קודמת:\n${x.quoted}\n` : '')).join('\n');
  const line = (k, v) => v ? `<div><b>${k}:</b> <span dir="auto">${esc(v)}</span></div>` : '';
  const br = s => esc(s).replace(/\n/g, '<br>');
  const html = `<div dir="rtl" style="${P};font-size:14px;line-height:1.6">${br(note)}</div>${signatureHtml}
<div dir="rtl" style="${P};font-size:13px;color:#555;margin:18px 0 10px;border-top:1px solid #ccc;padding-top:10px">---------- הודעה שהועברה ----------${line('נושא', subject)}</div>`
    + items.map(x => `
<div dir="rtl" style="${P};font-size:14px;line-height:1.6;margin:0 0 14px;border:1px solid #ddd;border-radius:6px">
<div style="background:#f4f4f4;padding:8px 12px;font-size:13px;color:#444">${line('מאת', x.who)}${line('תאריך', x.date)}${line('אל', x.to)}${line('קבצים', x.files.join(', '))}</div>
<div dir="auto" style="padding:10px 12px">${br(x.body)}</div>${x.quoted ? `
<div style="padding:0 12px 10px;font-size:13px;color:#666"><b>היסטוריה קודמת:</b><div dir="auto">${br(x.quoted)}</div></div>` : ''}
</div>`).join('');
  return { text, html };
}

module.exports = { buildContent, MAX_FILES_TOTAL };
