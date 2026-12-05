const TARGET = 'https://alfa-trader.com/api/ai?biasDaily=1';

export default {
  async scheduled(_controller, env, ctx) {
    if (!env.BIAS_CRON_SECRET) { console.error('bias cron secret missing'); return; }
    ctx.waitUntil(fetch(TARGET, {
      method: 'POST', headers: { 'x-bias-cron-secret': env.BIAS_CRON_SECRET },
      signal: AbortSignal.timeout(90000),
    }).then(async response => {
      const result = await response.json().catch(() => ({}));
      console.log('bias cron', JSON.stringify({ status: response.status, ok: result.ok,
        skipped: result.skipped, sent: result.sent?.length || 0 }));
    }).catch(() => console.error('bias cron request failed')));
  },
  fetch() { return new Response('Scheduled service', { status: 404 }); },
};
