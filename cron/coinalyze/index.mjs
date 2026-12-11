// Check closed hourly Coinalyze data; the endpoint decides whether to publish.
const TARGET = 'https://alfa-trader.com/api/ai?coinalyze=1';

export default {
  async scheduled(_controller, env, ctx) {
    const secret = env.CRON_SECRET || env.MACRO_CRON_SECRET;
    if (!secret) { console.error('coinalyze cron secret missing'); return; }
    ctx.waitUntil(
      fetch(TARGET, {
        method: 'GET',
        headers: { Authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(60000),
      })
        .then(async (res) => {
          const body = await res.text();
          if (!res.ok) console.error('coinalyze cron failed', res.status, body.slice(0, 300));
          else console.log('coinalyze cron ok', res.status, body.slice(0, 200));
        })
        .catch((e) => console.error('coinalyze cron error', e && e.message ? e.message : e)),
    );
  },
};
