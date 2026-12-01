/* ══════════════════════════════════════════════
   NeolithAI Agency — scheduled cleanup (runs once a day)
   1. Deletes Neo conversations whose last message is older than 6 months
      (retention period stated in the Privacy Policy).
   2. Deletes per-hour rate-limit counters older than 2 days.
   Runs only on the published site, not in deploy previews.
══════════════════════════════════════════════ */

import { getStore } from '@netlify/blobs';

const SIX_MONTHS_MS = 183 * 24 * 60 * 60 * 1000;

export default async () => {
  const now = Date.now();

  // 1. Old conversations
  const chats = getStore('chat-logs');
  const { blobs: chatKeys } = await chats.list();
  let deletedChats = 0;
  for (const { key } of chatKeys) {
    try {
      const convo = await chats.get(key, { type: 'json' });
      const last = convo && Date.parse(convo.updatedAt);
      // Only delete when the date is known and older than 6 months; never guess
      if (last && now - last > SIX_MONTHS_MS) {
        await chats.delete(key);
        deletedChats++;
      }
    } catch (e) {
      console.error('cleanup: could not check', key, e);
    }
  }

  // 2. Old rate-limit counters (key format: "<hour number>/<ip>")
  const rate = getStore('chat-rate');
  const { blobs: rateKeys } = await rate.list();
  const currentHour = Math.floor(now / 3600000);
  let deletedCounters = 0;
  for (const { key } of rateKeys) {
    const hour = parseInt(key.split('/')[0], 10);
    if (Number.isFinite(hour) && currentHour - hour > 48) {
      await rate.delete(key);
      deletedCounters++;
    }
  }

  console.log(`cleanup: ${deletedChats} conversation(s) and ${deletedCounters} rate counter(s) deleted`);
};

export const config = { schedule: '@daily' };
