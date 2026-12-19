export default {
  async scheduled(event, env) {
    if (!env.HYBLOCK_CRON_SECRET || Date.now()-event.scheduledTime>600000) return;
    const response=await fetch('https://alfa-trader.com/api/ai?hyblock=1',{
      method:'POST',redirect:'error',headers:{'x-hyblock-secret':env.HYBLOCK_CRON_SECRET},
      signal:AbortSignal.timeout(100000)
    });
    const result=await response.json().catch(()=>({}));
    if (!response.ok || !result.ok) throw Error(`Hyblock ${response.status} ${result.stage||''} ${result.metric||''}`);
    if (result.deliveries) console.log('Hyblock reports',result.deliveries);
  }
};
