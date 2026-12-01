/* ══════════════════════════════════════════════
   NeolithAI Agency — Netlify event function: submission-created
   Netlify runs this automatically after every verified (non-spam) form submission.
   Sends the submission to Telegram, so a lead is seen even if email is down.
   Uses the same env vars as the Neo chat: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
   chat-booking is skipped: Neo already sends its own "📅" alert for it.
══════════════════════════════════════════════ */

const TITLES = {
  contact: '📩 ЗАЯВКА С САЙТА — форма Contact',
  'guide-download': '📘 Скачали гайд «What to Automate First»',
  newsletter: '📰 Новый подписчик рассылки',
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

function cut(text, max) {
  const s = String(text == null ? '' : text);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

exports.handler = async function (event) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return { statusCode: 200, body: 'Telegram not configured' };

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
  } catch (e) {
    // Never fail the submission because of Telegram; the lead is already stored in Netlify Forms
    console.error('submission-created: Telegram notify failed (non-fatal):', e);
  } finally {
    clearTimeout(timer);
  }

  return { statusCode: 200, body: 'OK' };
};
