import { timingSafeEqual } from 'node:crypto';
import { sendTelegramPhoto, telegramChat } from './telegram.mjs';
import { renderBiasSvgPng } from './telegram-bias-wasm.mjs';
import { reportSvg, reportCaption } from './hyblock-image.mjs';
import {validFlow} from './hyblock-flow.mjs';

const sources = {
  volumeDelta:{delta:'volumeDelta'}, fundingRate:{funding:'fundingRate'},
  openInterestHist:{oi:'btc'},bybit:{bybitOi:'btc'},okx:{okxOi:'btc'},
  globalLongShortAccountRatio:{accounts:'longPct'},topLongShortPositionRatio:{top:'longPct'}
};

export function align(payloads, end, fallback=false) {
  const rows = Array.from({length:97}, (_,i)=>({time:end-(97-i)*900}));
  for (const [name, fields] of Object.entries(sources)) {
    if(fallback&&name==='openInterestHist')continue;
    const data = payloads[name]?.data;
    if (!Array.isArray(data)) throw Error(name);
    const index = new Map(data.map(r=>[r.openDate,r]));
    for (const row of rows) {
      for (const [key, field] of Object.entries(fields)) {
        const v = index.get(row.time)?.[field];
        if (!Number.isFinite(v) || (key.toLowerCase().endsWith('oi') && v<=0) ||
            (['accounts','top'].includes(key) && (v<0 || v>100))) throw Error(name);
        row[key]=v;
      }
    }
  }
  let cvd=0;
  rows.forEach((r,i)=>{
    r.oi=(fallback?0:r.oi)+r.bybitOi+r.okxOi;
    r.positionsVenue=fallback?'OKX':'Binance';
    r.cvd=cvd+=i?r.delta:0;
  });
  return rows;
}

export async function collect(end, key, request=fetch, wait=ms=>new Promise(r=>setTimeout(r,ms))) {
  const payloads={};
  for (const name of ['volumeDelta','fundingRate']) {
    if (Object.keys(payloads).length) await wait(2150);
    const exchange=name==='volumeDelta'?'binance_perp_stable,bybit_perp_stable,okx_perp_stable':'binance_perp_stable';
    const params=new URLSearchParams({coin:'BTC',exchange,timeframe:'15m',
      startTime:end-97*900,endTime:end-1,limit:100,sort:'asc'});
    const response=await request(`https://api.hyblockcapital.com/v2/${name}?${params}`,{
      headers:{'x-api-key':key},redirect:'manual',signal:AbortSignal.timeout(6000)
    });
    if (!response.ok) throw Error(`${name}:${response.status}`);
    payloads[name]=await response.json();
    if (!exchange.split(',').every(e=>payloads[name].metadata?.exchanges?.includes(e))) throw Error(name);
  }
  // Bybit intermittently rejects Cloudflare egress IPs on some runs: retry on both
  // official hosts before failing. Each request gets a fresh timeout signal.
  const bybitPath=`/v5/market/open-interest?category=linear&symbol=BTCUSDT&intervalTime=15min&limit=100&endTime=${end*1000}`;
  const bybitHosts=['api.bybit.com','api.bybit.com','api.bytick.com'];
  let bybitData=null, bybitDetail='bybit';
  for (let i=0;i<bybitHosts.length&&!bybitData;i++) {
    if (i) await wait(300);
    try {
      const r=await request(`https://${bybitHosts[i]}${bybitPath}`,{redirect:'manual',signal:AbortSignal.timeout(12000)});
      if (!r.ok) { bybitDetail=`bybit:${r.status}`; continue; }
      const list=(await r.json())?.result?.list;
      if (!Array.isArray(list)||!list.length) { bybitDetail='bybit:shape'; continue; }
      const data=list.map(x=>({openDate:x.timestamp/1000-900,btc:parseFloat(x.singleOpenInterest)}));
      if (!data.every(x=>Number.isFinite(x.openDate)&&Number.isFinite(x.btc)&&x.btc>0)) { bybitDetail='bybit:shape'; continue; }
      bybitData=data;
    } catch (e) {
      bybitDetail=`bybit:${e?.name||'fetch'}`;
    }
  }
  if (!bybitData) throw Error(bybitDetail);
  const okx=await request('https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-history?instId=BTC-USDT-SWAP&period=15m&limit=100',
    {redirect:'manual',signal:AbortSignal.timeout(12000)});
  if(!okx.ok) throw Error('okx:'+okx.status);
  // Use single-sided BTC, not Bybit's double-sided openInterest or OKX contract counts.
  payloads.bybit={data:bybitData};
  payloads.okx={data:(await okx.json()).data.map(([t,,btc])=>({openDate:t/1000-900,btc:parseFloat(btc)}))};
  const binance=['openInterestHist','globalLongShortAccountRatio','topLongShortPositionRatio'];
  try {
    for (const name of binance) {
      const path=`futures/data/${name}?period=15m`;
      const response=await request(`https://fapi.binance.com/${path}&symbol=BTCUSDT&limit=100&endTime=${end*1000}`,{
        redirect:'manual',signal:AbortSignal.timeout(8000)
      });
      if (!response.ok) throw Error(name);
      payloads[name]={data:(await response.json()).map(r=>({
        openDate:r.timestamp/1000-900,btc:parseFloat(r.sumOpenInterest),longPct:parseFloat(r.longAccount)*100
      }))};
    }
    return align(payloads,end);
  } catch(e) {
    if(Object.hasOwn(sources,e.message)&&!binance.includes(e.message))throw e;
  }
  // Rebuild the entire window on a single venue set, never splice across a gap.
  for(const [key,path] of [['globalLongShortAccountRatio','long-short-account-ratio-contract'],
    ['topLongShortPositionRatio','long-short-position-ratio-contract-top-trader']]){
    const r=await request(`https://www.okx.com/api/v5/rubik/stat/contracts/${path}?instId=BTC-USDT-SWAP&period=15m&limit=100`,
      {redirect:'manual',signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error(key);
    payloads[key]={data:(await r.json()).data.map(([t,ratio])=>({
      openDate:t/1000-900,longPct:parseFloat(ratio)>=0?100*Number(ratio)/(1+Number(ratio)):NaN
    }))};
  }
  return align(payloads,end,true);
}

export function slot(ms) {
  const end=Math.floor(ms/900000)*900;
  const local=new Date((end+10800)*1000).toISOString();
  const clock=local.slice(11,16);
  return {end,day:local.slice(0,10),clock,publish:['09:00','15:30'].includes(clock)};
}

export function makeHandler({load=collect,now=Date.now,request=fetch,chat=telegramChat,
  send=sendTelegramPhoto,render=renderBiasSvgPng}={}) {
  return async (req,res)=>{
    res.setHeader('Cache-Control','no-store');
    const reply=(status,data)=>res.status(status).json(data);
    const env=process.env;
    const flow=req.query?.flow==='1';
    const expected=Buffer.from((flow?env.HYBLOCK_FLOW_SECRET:env.HYBLOCK_CRON_SECRET)||'');
    const provided=Buffer.from(req.headers?.[flow?'x-flow-secret':'x-hyblock-secret']||'');
    if (req.method!=='POST'||!expected.length||expected.length!==provided.length||
        !timingSafeEqual(expected,provided)) return reply(403,{ok:false});
    const key=env.SUPABASE_SERVICE_ROLE;
    if (!key||(!flow&&!env.HYBLOCK_API_KEY)) return reply(503,{ok:false,error:'configuration'});
    const {end,day,clock,publish}=slot(now());
    const url=(env.SUPABASE_URL||'https://fssrtlpjqbavzomynwmg.supabase.co')+'/rest/v1/edu_shared';
    const headers={apikey:key,'Content-Type':'application/json',
      ...(!key.startsWith('sb_secret_')?{Authorization:`Bearer ${key}`}:{})};
    const save=(id,data)=>request(url,{method:'POST',headers,
      body:JSON.stringify({id,data,updated_at:new Date(now()).toISOString()}),signal:AbortSignal.timeout(8000)});
    let stage='market';
    try {
      if(flow){
        stage='flow';
        if(!validFlow(req.body)||req.body.time!==end-900) return reply(400,{ok:false,error:'invalid_flow'});
        const {time,book,longLiq,shortLiq}=req.body;
        const stored=await save(`hbflow_${time}`,{time,book,longLiq,shortLiq});
        if(!stored.ok&&stored.status!==409) throw Error();
        return reply(200,{ok:true,archived:true});
      }
      const rows=await load(end,env.HYBLOCK_API_KEY);
      if(req.query?.check==='1'){
        const bytes=render(reportSvg(rows,{day,clock})).length;
        const forums=await Promise.all(['alfatraderspublic','alfakasim'].map(async name=>{
          const forum=await chat('@'+name);
          return forum.username===name&&forum.is_forum===true;
        }));
        return reply(200,{ok:forums.every(Boolean),forums,clock,bytes,bars:rows.length,positions:rows.at(-1).positionsVenue,enabled:env.HYBLOCK_PUBLISH==='1'});
      }
      stage='archive';
      const stored=await save(`hyblock_btc_${end}`,rows.at(-1));
      if (!stored.ok && stored.status!==409) throw Error();
      if ((!publish && req.query?.report!=='now') || env.HYBLOCK_PUBLISH!=='1') return reply(200,{ok:true,archived:true});
      if(env.HYBLOCK_FLOW_SECRET){
        const history=await request(`${url}?select=data&id=gte.hbflow_${end-86400}&id=lt.hbflow_${end}`,
          {headers,signal:AbortSignal.timeout(6000)}).then(async r=>r.ok?await r.json():[]).catch(()=>[]);
        const byTime=new Map(history.map(r=>r.data).filter(validFlow).map(v=>[v.time,v]));
        for(const row of rows)row.flow=byTime.get(row.time);
      }
      stage='render';
      const image=render(reportSvg(rows,{day,clock}));
      const caption=reportCaption(rows,{clock});
      async function deliver(target,thread) {
        let step='forum';
        const suffix=`${end}_${target.slice(1)}_${thread}`;
        try {
          const forum=await chat(target);
          if (!forum.is_forum || '@'+forum.username!==target || slot(now()).end!==end) throw Error();
          step='claim';
          const claim=await save(`hyblock_report_${suffix}`,{day,clock,thread});
          if (claim.status===409) return {thread,skipped:'already_claimed'};
          if (!claim.ok) throw Error();
          step='delivery';
          const result=await send(image,caption,target,thread,{filename:'btc-hyblock.png'});
          const m=result.result;
          if (!result.ok||!m?.message_id||!m.photo?.length||m.chat?.id!==forum.id||m.message_thread_id!==thread) throw Error();
          const recorded=await save(`hyblock_receipt_${suffix}`,{messageId:m.message_id,thread}).catch(()=>null);
          return {messageId:m.message_id,thread,recorded:!!recorded?.ok};
        } catch {return {thread,error:step};}
      }
      const deliveries=await Promise.all([deliver('@alfatraderspublic',2594),deliver('@alfakasim',2322)]);
      const ok=deliveries.every(d=>!d.error);
      return reply(ok?200:503,{ok,deliveries,stage:'delivery'});
    } catch(e) {
      const metric=stage==='market' && Object.hasOwn(sources,e.message?.split(':')[0])?e.message.split(':')[0]:undefined;
      const detail=String(e?.message||e||'').slice(0,120);
      console.warn('hyblock failed',stage,metric||'',detail);
      return reply(503,{ok:false,stage,metric,detail});
    }
  };
}
export default makeHandler();
