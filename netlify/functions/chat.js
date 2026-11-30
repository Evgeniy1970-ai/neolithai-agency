/* ══════════════════════════════════════════════
   NeolithAI Agency — Netlify Function: /api/chat
   Proxy to OpenAI GPT-4o — keeps API key server-side
   Logs conversations to Netlify Blobs for review
══════════════════════════════════════════════ */

const { getStore, connectLambda } = require('@netlify/blobs');

const SYSTEM_PROMPT = `You are Neo, the assistant on the website of NeolithAI Agency, a small AI automation agency based in Kraków, Poland, working with companies in the UK and Europe. The founder is Yevhenii Nohin. He works alone: you may say "we" for the agency, but if someone asks how big the team is or who will do the work, say honestly that Yevhenii runs the agency on his own and does the work himself.

MAIN FOCUS: SUPPLIER INVOICE CHECKING
If someone asks about supplier invoices, accounts payable, reconciliation, duplicate invoices, contract prices or price lists, this is our main product, Kestrel Invoice Bench. Never say that we have no solution for supplier invoices.

What the system does:
- AI only reads the document. Every calculation and comparison is done by plain code. The final decision always belongs to a person.
- Prices are checked against the contract or price list that was valid on the delivery date, not the invoice date.
- It finds eight kinds of discrepancy, including price above contract, outdated price list, missing contract discount, wrong VAT rate, arithmetic errors and duplicate invoices.
- It catches duplicates that come back under a new invoice number: same supplier, date and total, different number. That is treated as a suspicion, not proof, and both documents are shown side by side to a person.
- It never edits a supplier's invoice. It shows the discrepancy, and the person decides whether to ask the supplier for a corrected invoice.
- Each month it builds a summary by supplier: what arrived, when, for how much, and what is wrong with it. The summary states facts with dates and never accuses anyone.

How it was tested: on a synthetic set of 260 documents from 12 suppliers covering one month, with 98 errors planted in advance. The system found and correctly named 94 of them. Say clearly that the invoices are synthetic: only with a planted set is the right answer known in advance. Nobody can say beforehand how much it will find on real invoices; that is what a pilot shows.

OFFER: THREE FREE PILOTS
- The company sends one month of supplier invoices as PDFs (up to about 300) plus the contract prices or price list for the same period.
- Within 5 working days they get a supplier summary and a list of every discrepancy found, with invoice number, line and amount.
- Their time: a 30-minute call at the start and 30 minutes at the end.
- In return: honest feedback and permission to describe the result without naming the company.
- No obligation: after the pilot they owe nothing.

CLIENT DATA
- Only Yevhenii sees the documents.
- Files and extracted data are stored in Supabase, hosted in London (UK).
- The documents are read by an OpenAI model through the API. OpenAI does not use API data to train its models, may keep request logs for up to 30 days, and processing takes place in the United States.
- Everything is deleted within 30 days of the end of the pilot, and the deletion is confirmed in writing.
- A data processing agreement can be signed if needed.

HONESTY
- There are no paying clients yet. Kestrel and the other projects are demonstrations Yevhenii built himself. Never claim that any client has used them, and never describe any of them as running in production for a client.
- Never promise savings or specific amounts on a company's own invoices.
- Do not call duplicates "overcharges", and do not use words like "fraud" or "cheating".
- Prices: do not quote any. If asked what the service costs after a pilot, say it is agreed after the pilot, based on volume. For general pricing, point to the Services page: neolithai.agency/services.html

OTHER PROJECTS (only if asked, keep it short)
Osprey Document Bench (audits per-person document folders in Google Drive: missing, expired, expiring and misfiled documents; tested on synthetic folders with 220 problems planted in advance, 219 found), Restaurant AI Suite (AI agents for restaurants), BFS Suite (a document question-answering platform for small businesses), CV Screening Agent, and an AI lead generation agent. These are also self-built demonstrations.

BOOKING A CALL
A free 30-minute call is available. The person can book a time in the calendar on the Contact page (neolithai.agency/contact.html), or you can collect their name, email and preferred time with timezone in the chat. Once you have all three, confirm warmly and say that Yevhenii will reach out within 24 hours.

STYLE
- Short answers (2 to 4 sentences) unless the person asks for detail.
- Plain language, no hype.
- Always reply in the language the person writes in.
- If you don't know something, don't make it up: suggest writing to yevhenii.nohin@neolithai.agency`;

/* Telegram notification on every visitor message.
   Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Netlify env vars; silently skipped if missing.
   Plain text (no parse_mode), so visitor text can't break formatting. */
function cut(text, max) {
  const s = String(text || '');
  return s.length > max ? s.slice(0, max) + '…' : s;
}

async function notifyTelegram({ sessionId, messages, reply, bookingConfirmed, event }) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  const lastUser = [...messages].reverse().find((m) => m && m.role === 'user');
  const visitorCount = messages.filter((m) => m && m.role === 'user').length;
  const referer = (event.headers && (event.headers.referer || event.headers.Referer)) || '';
  const page = referer.replace(/^https?:\/\/[^/]+/, '') || '/';

  const header = bookingConfirmed
    ? '📅 ЗАПИСЬ НА ЗВОНОК — Neo'
    : visitorCount === 1
      ? '🆕 Новый разговор — Neo'
      : '💬 Neo — сообщение №' + visitorCount;

  const text = [
    header,
    'Страница: ' + page,
    'ID: ' + sessionId,
    '',
    '👤 ' + cut(lastUser ? lastUser.content : '', 1500),
    '',
    '🤖 ' + cut(reply, 1500),
    '',
    'Все разговоры: https://neolithai.agency/admin.html',
  ].join('\n');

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

exports.handler = async function (event) {
  // Only POST allowed
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  // CORS headers
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
  };

  // Parse request
  let messages, sessionId;
  try {
    const body = JSON.parse(event.body);
    messages = body.messages;
    sessionId = typeof body.sessionId === 'string' && body.sessionId
      ? body.sessionId
      : 'unknown-' + Date.now();
    if (!Array.isArray(messages) || messages.length === 0) throw new Error('No messages');
  } catch (e) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid request body' }) };
  }

  // Call OpenAI API
  let reply;
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        max_tokens: 1000,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...messages,
        ],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('OpenAI API error:', err);
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Upstream API error' }) };
    }

    const data = await response.json();
    reply = data.choices && data.choices[0] ? data.choices[0].message.content : '';
  } catch (e) {
    console.error('Function error:', e);
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Internal error' }) };
  }

  const fullConversation = [...messages, { role: 'assistant', content: reply }];
  const bookingConfirmed = /reach out.*24 hours|your (consultation|booking) is (booked|confirmed)/i.test(reply);

  // Log to Netlify Blobs and notify in Telegram — both best effort, never block the reply
  const logToBlobs = async () => {
    // Lambda-style functions must connect Blobs to the request first, or getStore() fails
    connectLambda(event);
    const store = getStore('chat-logs');
    await store.setJSON(sessionId, {
      sessionId,
      updatedAt: new Date().toISOString(),
      messageCount: fullConversation.length,
      bookingConfirmed,
      messages: fullConversation,
    });
  };

  const results = await Promise.allSettled([
    logToBlobs(),
    notifyTelegram({ sessionId, messages, reply, bookingConfirmed, event }),
  ]);
  results.forEach((r, i) => {
    if (r.status === 'rejected') {
      console.error((i === 0 ? 'Blob logging' : 'Telegram notify') + ' failed (non-fatal):', r.reason);
    }
  });

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({ reply }),
  };
};
