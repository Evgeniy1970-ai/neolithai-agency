/* ══════════════════════════════════════════════
   NeolithAI Agency — Netlify event function: submission-created
   Netlify runs this automatically after every verified (non-spam) form submission.
   Sends the submission to Telegram and adds a row to the Google Sheet «NeolithAI — Leads» (sheet «Заявки»),
   so a lead is seen even if email is down.
   Uses the same env vars as the Neo chat: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
   chat-booking is skipped: Neo already sends its own "📅" alert for it.
══════════════════════════════════════════════ */

const TITLES = {
  contact: '📩 ЗАЯВКА С САЙТА — форма Contact',
  'guide-download': '📘 Скачали гайд «What to Automate First»',
  newsletter: '📰 Новый подписчик рассылки',
};

const SHEET_FORM_NAMES = {
  contact: 'Контакты',
  'guide-download': 'Гайд',
  newsletter: 'Рассылка',
};

const LABELS = {
  name: 'Имя',
  email: 'Email',
  company: 'Компания',
  interest: 'Интерес',
  message: 'Сообщение',
};

// Technical fields Netlify adds; not useful in the alert
const SKIP_FIELDS = new Set(['ip', 'user_agent', 'referrer', 'form-name', 'bot-field', 'g-recaptcha-response']);

/* Google Sheet «NeolithAI — Leads»: appends one row via the Apps Script web app.
   The URL alone can't write anything: the script checks SHEETS_SECRET (Netlify env var).
   Silently skipped if SHEETS_SECRET is missing. */
const SHEETS_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbzAo3_3tUb-Mn7zmE7yuawvjtXVXdjK1ZU--T_hDdmA1PtwOZKSYrSTMZ8V_nSrY7oYjQ/exec';

function warsawTime() {
  // "2026-12-01 15:20:05" in Warsaw time — Google Sheets reads it as a date
  return new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' });
}

async function appendToSheet(sheet, row) {
  const secret = process.env.SHEETS_SECRET;
  if (!secret) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(SHEETS_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret, sheet, row }),
      redirect: 'follow',
      signal: controller.signal,
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* not JSON */ }
    if (!data || data.ok !== true) throw new Error('Sheets webhook: ' + res.status + ' ' + text.slice(0, 200));
  } finally {
    clearTimeout(timer);
  }
}

function cut(text, max) {
  const s = String(text == null ? '' : text);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

exports.handler = async function (event) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  let payload;
  try {
    payload = JSON.parse(event.body).payload || {};
  } catch (e) {
    console.error('submission-created: bad event body', e);
    return { statusCode: 200, body: 'Bad body' };
  }

  const formName = payload.form_name || 'unknown';
  if (formName === 'chat-booking') return { statusCode: 200, body: 'Skipped (Neo alerts it)' };

  const data = payload.data || {};
  const lines = Object.keys(data)
    .filter((k) => !SKIP_FIELDS.has(k) && String(data[k] || '').trim())
    .map((k) => (LABELS[k] || k) + ': ' + cut(data[k], 1500));

  const referrer = data.referrer ? String(data.referrer).replace(/^https?:\/\/[^/]+/, '') || '/' : '';

  const text = [
    TITLES[formName] || '📝 Новая отправка формы «' + formName + '»',
    referrer ? 'Страница: ' + referrer : null,
    '',
    ...(lines.length ? lines : ['(поля пустые)']),
    '',
    'Все заявки: Netlify → Forms',
  ].filter((l) => l !== null).join('\n');

  const sendTelegram = async () => {
    if (!token || !chatId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error('Telegram API ' + res.status + ': ' + (await res.text()));
    } finally {
      clearTimeout(timer);
    }
  };

  // One row per submission in the «Заявки» sheet; status starts as «новый»
  const sheetRow = [
    warsawTime(),
    SHEET_FORM_NAMES[formName] || formName,
    data.name || '',
    data.email || '',
    data.company || '',
    data.interest || '',
    data.message || '',
    referrer,
    'новый',
    '',
  ];

  // Never fail the submission because of Telegram or Sheets; the lead is already stored in Netlify Forms
  const tasks = ['Telegram notify', 'Sheets append'];
  const results = await Promise.allSettled([sendTelegram(), appendToSheet('forms', sheetRow)]);
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.error('submission-created: ' + tasks[i] + ' failed (non-fatal):', r.reason);
  });

  return { statusCode: 200, body: 'OK' };
};
