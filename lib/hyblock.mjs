import { timingSafeEqual } from 'node:crypto';
import { sendTelegramPhoto, telegramChat } from './telegram.mjs';
import { WEBSITE_NOTIFY_THREAD } from './website-notify.mjs';
import { renderBiasSvgPng } from './telegram-bias-wasm.mjs';
import { reportSvg } from './hyblock-image.mjs';

const sources = {
  klines:{price:'close'}, openInterest:{oi:'close'}, volumeDelta:{delta:'volumeDelta'},
  whaleRetailDelta:{whale:'whaleRetailDelta'}, trueRetailLongShort:{retail:'longPct'},
  topTraderPositions:{top:'longPct'}, fundingRate:{funding:'fundingRate'},
  bidAskDelta:{book:'bidAskDelta'}, liquidation:{long:'longLiquidation',short:'shortLiquidation'}
};

export function align(payloads, end) {
  const rows = Array.from({length:97}, (_,i)=>({time:end-(97-i)*900}));
  for (const [name, fields] of Object.entries(sources)) {
    const data = payloads[name]?.data;
    if (!Array.isArray(data)) throw Error(name);
    const index = new Map(data.map(r=>[r.openDate,r]));
    for (const row of rows) {
      for (const [key, field] of Object.entries(fields)) {
        const v = index.get(row.time)?.[field];
        if (!Number.isFinite(v) || (['price','oi'].includes(key) && v<=0) ||
            (['retail','top'].includes(key) && (v<0 || v>100)) ||
            (['long','short'].includes(key) && v<0)) throw Error(name);
        row[key]=v;
      }
    }
  }
  let cvd=0;
  rows.forEach((r,i)=>{ r.cvd=cvd+=i?r.delta:0; });
  return rows;
}

export async function collect(end, key, request=fetch, wait=ms=>new Promise(r=>setTimeout(r,ms))) {
  const payloads={};
  for (const name of Object.keys(sources)) {
    if (Object.keys(payloads).length) await wait(2150);
    const params=new URLSearchParams({coin:'BTC',exchange:'binance_perp_stable',timeframe:'15m',
      startTime:end-97*900,endTime:end-1,limit:100,sort:'asc'});
    if (name==='bidAskDelta') params.set('depth','0,5');
    const response=await request(`https://api.hyblockcapital.com/v2/${name}?${params}`,{
      headers:{'x-api-key':key},redirect:'error',signal:AbortSignal.timeout(6000)
    });
    if (!response.ok) throw Error(`${name}:${response.status}`);
    payloads[name]=await response.json();
  }
  return align(payloads,end);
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
    const expected=Buffer.from(env.HYBLOCK_CRON_SECRET||'');
    const provided=Buffer.from(req.headers?.['x-hyblock-secret']||'');
    if (req.method!=='POST'||!expected.length||expected.length!==provided.length||
        !timingSafeEqual(expected,provided)) return reply(403,{ok:false});
    const key=env.SUPABASE_SERVICE_ROLE;
    if (!key||!env.HYBLOCK_API_KEY) return reply(503,{ok:false,error:'configuration'});
    const {end,day,clock,publish}=slot(now());
    const url=(env.SUPABASE_URL||'https://fssrtlpjqbavzomynwmg.supabase.co')+'/rest/v1/edu_shared';
    const save=(id,data)=>request(url,{method:'POST',headers:{apikey:key,'Content-Type':'application/json',
      ...(!key.startsWith('sb_secret_')?{Authorization:`Bearer ${key}`}:{})},
      body:JSON.stringify({id,data,updated_at:new Date(now()).toISOString()}),signal:AbortSignal.timeout(8000)});
    let stage='market';
    try {
      const rows=await load(end,env.HYBLOCK_API_KEY);
      stage='archive';
      const stored=await save(`hyblock_btc_${end}`,rows.at(-1));
      if (!stored.ok && stored.status!==409) throw Error();
      if (!publish || env.HYBLOCK_PUBLISH!=='1') return reply(200,{ok:true,archived:true});
      stage='render';
      const image=render(reportSvg(rows,{day,clock}));
      const target='@alfatraderspublic', thread=WEBSITE_NOTIFY_THREAD;
      stage='forum';
      const forum=await chat(target);
      if (!forum.is_forum || '@'+forum.username!==target || slot(now()).end!==end) throw Error();
      stage='claim';
      const claim=await save(`hyblock_report_${end}`,{day,clock,thread});
      if (claim.status===409) return reply(200,{ok:true,skipped:'already_claimed'});
      if (!claim.ok) throw Error();
      stage='delivery';
      const caption=`BTC • ${clock==='09:00'?'Sabah':'ABD öncesi'} | ${clock} TSİ\nHyblock · Binance perpetual · Son 24 saat`;
      const result=await send(image,caption,target,thread,{filename:'btc-hyblock.png'});
      const m=result.result;
      if (!result.ok||!m?.message_id||!m.photo?.length||m.chat?.id!==forum.id||m.message_thread_id!==thread) throw Error();
      const recorded=await save(`hyblock_receipt_${end}`,{messageId:m.message_id,thread}).catch(()=>null);
      return reply(200,{ok:true,messageId:m.message_id,thread,recorded:!!recorded?.ok});
    } catch(e) {
      const metric=stage==='market' && Object.hasOwn(sources,e.message?.split(':')[0])?e.message.split(':')[0]:undefined;
      return reply(503,{ok:false,stage,metric});
    }
  };
}
export default makeHandler();
