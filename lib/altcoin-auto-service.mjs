import {ALTCOIN_SYMBOLS,closedOkx,reviewAltcoin} from './altcoin-auto-scan.mjs';
import {altcOutcome} from './altcoin-outcome.mjs';
import {altcoinChartSvg} from './altcoin-auto-chart.mjs';
import {altcDay,ALTC_MIN_GAP_MS} from './altcoin-delivery-policy.mjs';

const TF={ '15m':900000,'1H':3600000,'4H':14400000 };
const safe = v => encodeURIComponent(v);
const timeout = () => AbortSignal.timeout(10000);
const symbolOf = s => s.replace(/USDT$/,'');
export async function makeAltcoinService(env,{request=fetch,render,send}={}) {
  if(!env?.SUPABASE_SERVICE_ROLE || !env?.TG_BOT_TOKEN || !render || !send)
    throw new Error('altcoin_service_not_configured');
  const base=env.SUPABASE_URL || 'https://fssrtlpjqbavzomynwmg.supabase.co';
  const key=env.SUPABASE_SERVICE_ROLE;
  const headers={apikey:key,'Content-Type':'application/json',
    ...(!key.startsWith('sb_secret_')?{Authorization:`Bearer ${key}`}:{})};
  const db=async (url,options={})=>{
    const r=await request(`${base}/rest/v1/edu_shared${url}`,{...options,headers:{...headers,...options.headers},signal:timeout()});
    if(!r.ok && r.status!==409) throw new Error(`altcoin_db_${r.status}`);
    return r;
  };
  const list=async filter=>(await (await db(`?${filter}&select=id,data,updated_at&limit=150`,{method:'GET'})).json());
  const claim=async(id,data)=>{
    const r=await db('',{method:'POST',body:JSON.stringify({id,data:{state:'claimed',...data},updated_at:new Date().toISOString()})});
    return r.status!==409;
  };
  const update=async(id,data)=>{
    const r=await db(`?id=eq.${safe(id)}`,{method:'PATCH',
      body:JSON.stringify({data,updated_at:new Date().toISOString()})});
    if(!r.ok) throw new Error('altcoin_receipt_not_saved');
  };
  const fetchOkx=async(url)=>{
    const r=await request(url,{signal:timeout()});
    const j=await r.json();
    if(!r.ok || j.code!=='0'||!j.data?.length)throw new Error('okx_unavailable');
    return j.data;
  };
  const candles=async(symbol,tf,now)=>{
    const rows=await fetchOkx(`https://www.okx.com/api/v5/market/candles?instId=${symbol}-USDT-SWAP&bar=${tf}&limit=180`);
    return closedOkx(rows,tf,now);
  };
  const market=async(symbol,now)=>{
    const [m15,h1,h4]=await Promise.all(['15m','1H','4H'].map(tf=>candles(symbol,tf,now)));
    if(!m15||!h1||!h4)return null;
    const tick=await request(`https://www.okx.com/api/v5/market/ticker?instId=${symbol}-USDT-SWAP`,{signal:timeout()});
    const q=await tick.json(), price=Number(q.data?.[0]?.last), at=Number(q.data?.[0]?.ts);
    if(!tick.ok || q.code!=='0'||!Number.isFinite(price)||!Number.isSafeInteger(at) ||
       Math.abs(now-at)>90*1000)return null;
    return {symbol,m15,h1,h4,quote:{price,at}};
  };
  const history=async(symbol,signalAt,now)=>{
    const inst=`instId=${symbolOf(symbol)}-USDT-SWAP&bar=15m&limit=300`;
    const map=new Map(),add=rs=>rs.filter(r=>r[8]==='1').forEach(r=>map.set(Number(r[0]),
      {at:Number(r[0]),t:Number(r[0]),o:Number(r[1]),h:Number(r[2]),l:Number(r[3]),c:Number(r[4]),closed:true}));
    let rows=await fetchOkx(`https://www.okx.com/api/v5/market/candles?${inst}`);
    add(rows);
    let oldest=Number(rows.at(-1)[0]);
    const contextStart=signalAt-136*TF['15m'];
    for(let i=0;oldest>contextStart&&i<20;i++){
      rows=await fetchOkx(`https://www.okx.com/api/v5/market/history-candles?${inst}&after=${oldest}`);
      const next=Number(rows.at(-1)[0]);
      if(next>=oldest)throw new Error('history_stalled');
      add(rows);oldest=next;
    }
    const bars=[...map.values()].filter(b=>b.at+TF['15m']<=now).sort((a,b)=>a.at-b.at);
    if(!bars.some(b=>b.at===signalAt) || bars.some((b,i)=>i&&b.at-bars[i-1].at!==TF['15m']) ||
       now-(bars.at(-1)?.at+TF['15m'])>TF['15m'])throw new Error('history_gap_or_stale');
    return bars;
  };
  const refine=async(plan,outcome)=>{
    const rs=await fetchOkx(`https://www.okx.com/api/v5/market/history-candles?instId=${symbolOf(plan.symbol)}-USDT-SWAP&bar=1m&limit=100&after=${outcome.at+TF['15m']}`);
    const minutes=rs.filter(r=>r[8]==='1'&&Number(r[0])>=outcome.at&&Number(r[0])<outcome.at+TF['15m'])
      .map(r=>({at:Number(r[0]),t:Number(r[0]),l:Number(r[3]),h:Number(r[2]),closed:true}))
      .sort((a,b)=>a.at-b.at);
    if(minutes.length!==15||minutes.some((m,i)=>m.at!==outcome.at+i*60000))return {state:'ambiguous'};
    if(outcome.reason==='same_entry_bar')return altcOutcome({...plan,signalAt:outcome.at},minutes);
    const first=minutes.find(b=>plan.dir==='long'?b.l<=plan.stop||b.h>=plan.tp:b.h>=plan.stop||b.l<=plan.tp);
    if(!first)return {state:'ambiguous'};
    const loss=plan.dir==='long'?first.l<=plan.stop:first.h>=plan.stop;
    const win=plan.dir==='long'?first.h>=plan.tp:first.l<=plan.tp;
    return win&&loss?{state:'ambiguous'}:{state:win?'tp':'stop',entryAt:outcome.entryAt,at:first.at};
  };
  return {list,claim,update,market,history,refine,render,send};
}

export async function runAltcoinAuto(env,{now=Date.now(),service}={}) {
  const out={ok:true,enabled:env?.ALTCOIN_AUTO_ENABLED==='1',results:[],posted:[],skipped:[]};
  if(!out.enabled)return {...out,skipped:['disabled']};
  if(!service)throw new Error('altcoin_service_missing');
  const day=altcDay(now),ideas=await service.list('id=like.bias_alt_idea_*&order=updated_at.desc');
  for(const row of ideas.filter(r=>r.data?.state==='sent'&&!r.data.resultMessageId).slice(0,8)){
    const plan=row.data;
    try{
      const bars=await service.history(plan.symbol,plan.signalAt,now);
      let outcome=altcOutcome(plan,bars);
      if(outcome.state==='ambiguous')outcome=await service.refine(plan,outcome);
      if(!['tp','stop'].includes(outcome.state))continue;
      const replyId=`bias_alt_result_${plan.messageId}`;
      if(!await service.claim(replyId,{idea:row.id,symbol:plan.symbol}))continue;
      const caption=`${plan.symbol} | ${outcome.state==='tp'?'TP oldu +2,50R':'STOP oldu −1,00R'}\nİlk paylaşım: https://t.me/alfatraderspublic/4/${plan.messageId}\nTakip senaryosu sonucu · yatırım tavsiyesi değildir.`;
      const png=service.render(altcoinChartSvg(plan,bars,{result:outcome.state,hitAt:outcome.at}));
      if(!png || png.length>740000)throw new Error('result_chart_invalid');
      const sent=await service.send({png,caption,replyTo:plan.messageId,token:env.TG_BOT_TOKEN});
      if(sent?.ok!==true || sent.result?.message_thread_id!==4 ||
         sent.result.reply_to_message?.message_id!==plan.messageId ||
         sent.result.chat?.username!=='alfatraderspublic' || !sent.result.photo?.length)
        throw new Error('result_delivery_uncertain');
      await service.update(replyId,{state:'sent',idea:row.id,symbol:plan.symbol,replyTo:plan.messageId,
        messageId:sent.result.message_id,result:outcome.state});
      await service.update(row.id,{...plan,result:outcome.state,resultMessageId:sent.result.message_id,
        resultAt:outcome.at});
      out.results.push({symbol:plan.symbol,messageId:sent.result.message_id,replyTo:plan.messageId,result:outcome.state});
    }catch(e){out.skipped.push({symbol:plan.symbol,stage:'result',reason:e.message});}
  }
  const slotRows=await service.list(`id=like.bias_alt_slot_${day}_*&order=updated_at.desc`);
  const legacy=await service.list(`id=like.bias_chart_${new Date(now+3*3600000).toISOString().slice(0,10)}_*&order=updated_at.desc`);
  const manual=legacy.filter(r=>r.data?.symbol && r.data.symbol!=='BTCUSDT' &&
    ['claimed','sent'].includes(r.data.state));
  const prior=[...slotRows,...manual];
  if(prior.length>=2)return {...out,skipped:[...out.skipped,'daily_limit']};
  if(prior.some(r=>now-Date.parse(r.updated_at)<ALTC_MIN_GAP_MS))
    return {...out,skipped:[...out.skipped,'spacing']};
  let best=null;
  for(const symbol of ALTCOIN_SYMBOLS) {
    try {
      const data=await service.market(symbol,now);
      if(!data)continue;
      const plan=reviewAltcoin({...data,now});
      if(plan && (!best||plan.score>best.plan.score))best={plan,data};
    }catch{ /* A failed market is not a signal. */ }
  }
  if(!best)return {...out,skipped:[...out.skipped,'no_reviewed_candidate']};
  const {plan,data}=best;
  // The full-universe scan may take time. Never publish an expired chart or
  // an entry already reached while another symbol was being checked.
  const refreshed=await service.market(symbolOf(plan.symbol),Date.now()).catch(()=>null);
  if(!refreshed || refreshed.m15.at(-1).t!==plan.lastCandle ||
     !reviewAltcoin({...refreshed,now:Date.now()}) ||
     Math.abs(refreshed.quote.price-data.quote.price)/refreshed.quote.price>.008)
    return {...out,skipped:[...out.skipped,'candidate_expired']};
  const recent=ideas.filter(r=>r.data?.symbol===plan.symbol &&
    now-Date.parse(r.updated_at)<48*3600000);
  if(recent.length)return {...out,skipped:[...out.skipped,'same_symbol_cooldown']};
  const ideaId=`bias_alt_idea_${plan.setupKey}`;
  const slot=prior.length+1,slotId=`bias_alt_slot_${day}_${slot}`;
  if(!await service.claim(slotId,{symbol:plan.symbol,setupKey:plan.setupKey,at:now}))
    return {...out,skipped:[...out.skipped,'slot_claimed']};
  if(!await service.claim(ideaId,{symbol:plan.symbol,setupKey:plan.setupKey}))
    return {...out,skipped:[...out.skipped,'idea_claimed']};
  // No retry from here. A timeout consumes both claims.
  try{
    const png=service.render(altcoinChartSvg(plan,data.m15));
    if(!png||png.length>740000)throw new Error('chart_invalid');
    const fmt=p=>p.toPrecision(6).replace('.',',');
    const caption=`${plan.symbol} | ${plan.dir.toUpperCase()} · OKX 15M\nENTRY ${fmt(plan.entry)}\nSTOP ${fmt(plan.stop)}\nTP ${fmt(plan.tp)} (2,5R)\nFiyat girişe çekilirse takip ederim; stop görülürse çıkarım, hedefe ulaşırsa TP alırım.\nTakip senaryosu · yatırım tavsiyesi değildir.`;
    const sent=await service.send({png,caption,token:env.TG_BOT_TOKEN});
    if(sent?.ok!==true || sent.result?.message_thread_id!==4 ||
       sent.result.chat?.username!=='alfatraderspublic' || !sent.result.photo?.length)
      throw new Error('idea_delivery_uncertain');
    const record={...plan,state:'sent',messageId:sent.result.message_id,thread:4};
    await service.update(ideaId,record);
    await service.update(slotId,{state:'sent',symbol:plan.symbol,setupKey:plan.setupKey,
      at:now,messageId:sent.result.message_id});
    out.posted.push({symbol:plan.symbol,messageId:sent.result.message_id});
  }catch(e){out.skipped.push({symbol:plan.symbol,stage:'send',reason:e.message});}
  return out;
}
