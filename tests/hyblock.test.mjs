import test from 'node:test';
import assert from 'node:assert/strict';
import {collect,makeHandler,slot} from '../lib/hyblock.mjs';
import {reportSvg,reportCaption} from '../lib/hyblock-image.mjs';
import {flowSession,interval} from '../lib/hyblock-flow.mjs';

test('Bybit only closes uninterrupted quarters and keeps liquidated position sides separate',async()=>{
  const session=flowSession();
  session.receive({op:'subscribe',success:true},0);
  const closed=[];
  for(let t=interval-2000;t<=2*interval+11000;t+=1000){
    session.receive({topic:'orderbook.50.BTCUSDT',ts:t,type:'snapshot',
      data:{b:[['10','4']],a:[['11','1']]}},t);
    if(t===2*interval+1000)session.receive({topic:'allLiquidation.BTCUSDT',data:[
      {T:t-1200,S:'Buy',v:'2'},{T:t-1100,S:'Sell',v:'0.5'},{T:t,S:'Sell',v:'10'}
    ]},t);
    const row=session.sample(t);
    if(row)closed.push(row);
  }
  assert.deepEqual(closed,[{time:900,book:3,longLiq:2,shortLiq:0.5}]);
  assert.throws(()=>session.sample(3*interval),/stale book/);
  const rows=await load();
  for(const r of rows.slice(-16))r.flow=closed[0];
  assert.match(reportCaption(rows,slot(now)),/32 BTC long, 8 BTC short/);
  delete rows.at(-3).flow;
  assert.match(reportCaption(rows,slot(now)),/eksik aralıklar/);
  assert.doesNotMatch(reportSvg(rows,slot(now)),/NaN|Infinity|undefined/);
});

const now=Date.parse('2026-12-19T12:32:00Z');
const {end}=slot(now);
const sample=Array.from({length:98},(_,i)=>({
  openDate:end-i*900,close:100+i,volumeDelta:2,whaleRetailDelta:i,longPct:60,
  fundingRate:0,bidAskDelta:-1,longLiquidation:4,shortLiquidation:1
}));
const load=(skip=false,offline=false)=>collect(end,'mock',async (url,opts)=>{
  const u=new URL(url);
  assert.equal(opts.redirect,'manual');
  if(u.hostname!=='api.hyblockcapital.com'){
    assert.equal(opts.headers,undefined);
    if(offline&&u.hostname==='fapi.binance.com')return new Response(null,{status:503});
    if(u.pathname.includes('long-short-'))return Response.json({data:sample.map(r=>[(r.openDate+900)*1000,'3'])});
    if(u.hostname==='www.okx.com')return Response.json({data:sample.map(r=>[(r.openDate+900)*1000,'500','30'])});
    if(u.hostname==='api.bybit.com')return Response.json({result:{list:sample.map(r=>({timestamp:(r.openDate+900)*1000,singleOpenInterest:'20',openInterest:'40'}))}});
    return Response.json(sample.map(r=>({timestamp:(r.openDate+900)*1000,sumOpenInterest:'100',longAccount:'0.6'})));
  }
  assert.equal(u.searchParams.get('timeframe'),'15m');
  return Response.json({metadata:{exchanges:u.searchParams.get('exchange').split(',')},data:skip && u.pathname.endsWith('/volumeDelta')?sample.slice(2):sample});
},async()=>{});

test('missing Binance switches all positioning history to OKX and labels two-venue OI',async()=>{
  const rows=await load(false,true);
  assert.ok(rows.every(r=>r.oi===50&&r.top===75&&r.accounts===75));
  assert.match(reportCaption(rows,slot(now)),/OI: Bybit \+ OKX • Pozisyonlar: OKX/);
  assert.match(reportSvg(rows,slot(now)),/OKX  \/  Büyük yatırımcı/);
});

test('Hyblock aligns by closed candle, excludes open bar and requires continuous volume',async()=>{
  const rows=await load();
  assert.equal(rows.at(-1).time,end-900);
  assert.equal(rows.at(-1).cvd,192);
  assert.equal(rows.at(-27).time+900,Date.parse('2026-12-19T06:00Z')/1000);
  const svg=reportSvg(rows,slot(now));
  assert.equal(rows.at(-1).oi,150);
  assert.doesNotMatch(svg,/NaN|Infinity|undefined|fiyat|USDT/);
  rows.at(-27).cvd=300;
  rows.at(-5).cvd=200;
  const caption=reportCaption(rows,slot(now));
  assert.match(caption,/Agresif alımlar baskındı/);
  assert.match(caption,/Yön eğilimi: [^\n]*(bullish|bearish|nötr)/);
  assert.match(caption,/Son 1 saatte ise satış/);
  assert.match(caption,/09:00’dan beri: net akış satış/);
  assert.doesNotMatch(reportCaption(rows,{clock:'09:00'}),/09:00’dan beri/);
  await assert.rejects(load(true),/volumeDelta/);
});

test('Hyblock gates delivery, keeps the claim after an ambiguous Telegram timeout',async t=>{
  const config={HYBLOCK_CRON_SECRET:'abc',HYBLOCK_API_KEY:'mock',SUPABASE_SERVICE_ROLE:'mock',HYBLOCK_PUBLISH:'0'};
  for(const k of Object.keys(config)){
    const old=process.env[k];
    t.after(()=>{if(old===undefined) delete process.env[k];else process.env[k]=old;});
  }
  Object.assign(process.env,config);
  let at=now,sends=0;
  const ids=new Set();
  const handler=makeHandler({load:()=>load(),now:()=>at,render:()=>Buffer.from('mock'),
    chat:async target=>({username:target.slice(1),is_forum:true,id:-100}),
    request:async(_,opts)=>{
      const {id}=JSON.parse(opts.body);
      if(ids.has(id))return {status:409};
      ids.add(id);
      return {ok:true};
    },
    send:async(_,caption,chat,thread)=>{
      assert.equal(chat,thread===2594?'@alfatraderspublic':'@alfakasim');
      if(++sends===1)throw Error('timeout');
      return {ok:true,result:{message_id:22,photo:[{}],chat:{id:-100},message_thread_id:thread}};
    }});
  const call=(secret='abc')=>handler({method:'POST',headers:{'x-hyblock-secret':secret}},
    {setHeader(){},status(code){this.code=code;return this;},json(data){return {...data,code:this.code};}});
  assert.equal((await call('xyz')).code,403);
  assert.equal((await call()).archived,true);
  process.env.HYBLOCK_PUBLISH='1';
  const partial=await call();
  assert.equal(partial.code,503);
  assert.equal(partial.deliveries[0].error,'delivery');
  assert.equal(partial.deliveries[1].messageId,22);
  assert.ok((await call()).deliveries.every(d=>d.skipped==='already_claimed'));
  at+=900000;
  assert.equal((await call()).archived,true);
  at=Date.parse('2026-12-20T06:02Z');
  assert.deepEqual((await call()).deliveries.map(d=>[d.thread,d.messageId]),[[2594,22],[2322,22]]);
  assert.equal(sends,4);
});
