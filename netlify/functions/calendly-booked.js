/* ══════════════════════════════════════════════
   NeolithAI Agency — Netlify Function: calendly-booked
   Called by the site when the Calendly widget on /contact reports a booking.
   Reads the booking details from the Calendly API (CALENDLY_TOKEN, read-only scope),
   then sends a Telegram alert and adds a row to the Google Sheet (sheet «Заявки»).
   Only bookings made on the site are seen here; Calendly also emails every booking itself.
══════════════════════════════════════════════ */

const { getStore, connectLambda } = require('@netlify/blobs');

const SITE_ORIGIN = 'https://neolithai.agency';
// Only real Calendly API URLs are accepted, so this function can't be used to call anything else
const INVITEE_RE = /^https:\/\/api\.calendly\.com\/scheduled_events\/[A-Za-z0-9-]+\/invitees\/[A-Za-z0-9-]+$/;
const EVENT_RE = /^https:\/\/api\.calendly\.com\/scheduled_events\/[A-Za-z0-9-]+$/;

/* Google Sheet «NeolithAI — Leads»: appends one row via the Apps Script web app.
   The URL alone can't write anything: the script checks SHEETS_SECRET (Netlify env var). */
const SHEETS_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbzAo3_3tUb-Mn7zmE7yuawvjtXVXdjK1ZU--T_hDdmA1PtwOZKSYrSTMZ8V_nSrY7oYjQ/exec';

function warsawTime(date) {
  return (date || new Date()).toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' });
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

async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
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
}

async function calendlyGet(url) {
  const token = process.env.CALENDLY_TOKEN;
  if (!token) throw new Error('CALENDLY_TOKEN not set');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error('Calendly API ' + res.status + ': ' + (await res.text()).slice(0, 200));
    const data = await res.json();
    return data.resource || {};
  } finally {
    clearTimeout(timer);
  }
}

function cut(text, max) {
  const s = String(text == null ? '' : text);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

exports.handler = async function (event) {
  const headers = {
    'Access-Control-Allow-Origin': SITE_ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  let inviteeUri, page;
  try {
    const body = JSON.parse(event.body || '{}');
    inviteeUri = String(body.inviteeUri || '');
    page = String(body.page || '/contact').slice(0, 200);
    if (!INVITEE_RE.test(inviteeUri)) throw new Error('bad invitee uri');
  } catch (e) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid request' }) };
  }

  // Notify only once per booking, even if the page reports it twice
  const inviteeId = inviteeUri.split('/').pop();
  try {
    connectLambda(event);
    const seen = getStore('calendly-seen');
    if (await seen.get(inviteeId)) return { statusCode: 200, headers, body: JSON.stringify({ ok: true, duplicate: true }) };
    await seen.set(inviteeId, new Date().toISOString());
  } catch (e) {
    console.error('calendly-booked: dedup check failed (ignored):', e);
  }

  // Booking details from Calendly; if that fails, still send a short alert
  let invitee = {};
  let meeting = {};
  let detailsError = null;
  try {
    invitee = await calendlyGet(inviteeUri);
    if (invitee.event && EVENT_RE.test(invitee.event)) meeting = await calendlyGet(invitee.event);
  } catch (e) {
    detailsError = e;
    console.error('calendly-booked: could not read booking details:', e);
  }

  const start = meeting.start_time ? new Date(meeting.start_time) : null;
  const startText = start
    ? start.toLocaleString('ru-RU', { timeZone: 'Europe/Warsaw', dateStyle: 'medium', timeStyle: 'short' }) + ' (Варшава)'
    : '';
  const answers = (invitee.questions_and_answers || [])
    .filter((qa) => qa && qa.answer)
    .map((qa) => qa.question + ': ' + qa.answer)
    .join('\n');

  const text = [
    '📅 ЗАПИСЬ ЧЕРЕЗ CALENDLY',
    'Страница: ' + page,
    '',
    invitee.name ? 'Имя: ' + invitee.name : null,
    invitee.email ? 'Email: ' + invitee.email : null,
    startText ? 'Когда: ' + startText : null,
    invitee.timezone ? 'Часовой пояс клиента: ' + invitee.timezone : null,
    answers ? '\n' + cut(answers, 1500) : null,
    detailsError ? 'Детали получить не удалось — смотри в Calendly или в почте.' : null,
    '',
    'Все встречи: calendly.com/app/scheduled_events',
  ].filter((l) => l !== null).join('\n');

  const sheetRow = [
    warsawTime(),
    'Calendly',
    invitee.name || '',
    invitee.email || '',
    '',
    '',
    [startText ? 'Встреча: ' + startText : 'Встреча (детали в Calendly)', answers].filter(Boolean).join('\n'),
    page,
    'новый',
    '',
  ];

  const tasks = ['Telegram notify', 'Sheets append'];
  const results = await Promise.allSettled([sendTelegram(text), appendToSheet('forms', sheetRow)]);
  results.forEach((r, i) => {
    if (r.status === 'rejected') console.error('calendly-booked: ' + tasks[i] + ' failed (non-fatal):', r.reason);
  });

  return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
};
