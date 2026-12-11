// Check closed hourly Coinalyze data; the endpoint decides whether to publish.
const TARGET = 'https://alfa-trader.com/api/ai?coinalyze=1';

export default {
  async scheduled(_controller, env, ctx) {
    const secret = env.COINALYZE_CRON_SECRET;
    if (!secret) { console.error('coinalyze cron secret missing'); return; }
    ctx.waitUntil(
      fetch(TARGET, {
        method: 'GET',
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(60000),
      })
        .then(async (res) => {
          const result = await res.json().catch(() => ({}));
          console.log('coinalyze cron', JSON.stringify({ status: res.status,
            ok: res.ok && result.ok === true,
            skipped: result.skipped === 'same_pressure' || result.skipped === 'pressure_not_confirmed' || result.skipped === 'already_claimed' ? result.skipped : undefined,
            messageId: Number.isSafeInteger(result.messageId) ? result.messageId : undefined }));
        })
        .catch((e) => console.error('coinalyze cron error', e && e.message ? e.message : e)),
    );
  },
};
