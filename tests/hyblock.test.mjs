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
    if(u.hostname==='api.bybit.com'||u.hostname==='api.bytick.com')return Response.json({result:{list:sample.map(r=>({timestamp:(r.openDate+900)*1000,singleOpenInterest:'20',openInterest:'40'}))}});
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

// Upstream mock where Bybit responses are supplied per attempt.
function marketRequest(bybitReply, baseEnd=end) {
  const bybitCalls=[];
  const bars=Array.from({length:98},(_,i)=>({openDate:baseEnd-i*900,close:100+i,volumeDelta:2,whaleRetailDelta:i,longPct:60,fundingRate:0}));
  const request=async (url,opts)=>{
    const u=new URL(url);
    assert.equal(opts.redirect,'manual');
    if(u.hostname==='api.bybit.com'||u.hostname==='api.bytick.com'){
      bybitCalls.push(u.hostname);
      return bybitReply(bybitCalls.length,u.hostname);
    }
    if(u.hostname==='www.okx.com'){
      if(u.pathname.includes('open-interest-history'))return Response.json({data:bars.map(r=>[(r.openDate+900)*1000,'500','30'])});
      if(u.pathname.includes('long-short-'))return Response.json({data:bars.map(r=>[(r.openDate+900)*1000,'3'])});
    }
    if(u.hostname==='fapi.binance.com'){
      return Response.json(bars.map(r=>({timestamp:(r.openDate+900)*1000,sumOpenInterest:'100',longAccount:'0.6'})));
    }
    if(u.hostname==='api.hyblockcapital.com'){
      return Response.json({metadata:{exchanges:u.searchParams.get('exchange').split(',')},data:bars});
    }
    throw Error('unexpected url '+url);
  };
  return {request,bybitCalls,bars};
}
const bybitOk=bars=>Response.json({result:{list:bars.map(r=>({timestamp:(r.openDate+900)*1000,singleOpenInterest:'20',openInterest:'40'}))}});

test('Bybit OI retries api.bybit.com and falls back to api.bytick.com without changing OI math',async()=>{
  // Attempt 1 fails with 403, attempt 2 succeeds on api.bybit.com.
  const a=marketRequest((n,host)=>n===1?new Response('forbidden',{status:403}):bybitOk(a.bars));
  const waits=[];
  const rowsA=await collect(end,'mock',a.request,async ms=>{waits.push(ms);});
  assert.deepEqual(a.bybitCalls,['api.bybit.com','api.bybit.com']);
  assert.deepEqual(waits,[2150,300]);
  assert.equal(rowsA.at(-1).oi,150);
  assert.equal(rowsA.at(-1).positionsVenue,'Binance');

  // Both api.bybit.com attempts fail -> official mirror api.bytick.com succeeds.
  const b=marketRequest((n,host)=>host==='api.bybit.com'?new Response('blocked',{status:403}):bybitOk(b.bars));
  const waitsB=[];
  const rowsB=await collect(end,'mock',b.request,async ms=>{waitsB.push(ms);});
  assert.deepEqual(b.bybitCalls,['api.bybit.com','api.bybit.com','api.bytick.com']);
  assert.deepEqual(waitsB,[2150,300,300]);
  assert.deepEqual(rowsB.map(r=>r.oi),rowsA.map(r=>r.oi));

  // Block/challenge HTML 200 with invalid shape also retries instead of crashing alignment.
  const c=marketRequest((n,host)=>n<3?new Response('<html>challenge</html>',{status:200}):bybitOk(c.bars));
  const rowsC=await collect(end,'mock',c.request,async()=>{});
  assert.equal(rowsC.at(-1).oi,150);
});

test('Bybit failure surfaces status detail and writes no archive/claim before retry slots recover',async t=>{
  const config={HYBLOCK_CRON_SECRET:'abc',HYBLOCK_API_KEY:'mock',SUPABASE_SERVICE_ROLE:'mock',HYBLOCK_PUBLISH:'1'};
  for(const k of Object.keys(config)){
    const old=process.env[k];
    t.after(()=>{if(old===undefined) delete process.env[k];else process.env[k]=old;});
  }
  Object.assign(process.env,config);
  let at=Date.parse('2026-12-20T06:02:00Z'); // 09:02 TSİ publish tick
  let bybitDown=true,sends=0;
  const ids=new Set(),saves=[];
  const m=marketRequest(()=>bybitDown?new Response('forbidden',{status:403}):bybitOk(m.bars),slot(at).end);
  const origWarn=console.warn;
  console.warn=()=>{};t.after(()=>{console.warn=origWarn;});
  const handler=makeHandler({
    load:(e,key)=>collect(e,key,m.request,async()=>{}),
    now:()=>at,render:()=>Buffer.from('mock'),
    chat:async target=>({username:target.slice(1),is_forum:true,id:-100}),
    request:async(url,opts)=>{
      if(opts.method!=='POST')return {ok:true,json:async()=>[]};
      const {id}=JSON.parse(opts.body);
      saves.push(id);
      if(ids.has(id))return {status:409,ok:false};
      ids.add(id);
      return {ok:true,status:200};
    },
    send:async(_,caption,chat,thread)=>{
      sends++;
      return {ok:true,result:{message_id:100+sends,photo:[{}],chat:{id:-100},message_thread_id:thread}};
    }});

  const call=()=>handler({method:'POST',headers:{'x-hyblock-secret':'abc'},query:{}},
    {setHeader(){},status(code){this.code=code;return this;},json(data){return {...data,code:this.code};}});

  // 06:02 primary attempt fails in market stage -> nothing claimed, nothing sent.
  const first=await call();
  assert.equal(first.code,503);
  assert.equal(first.ok,false);
  assert.equal(first.stage,'market');
  assert.equal(first.metric,'bybit');
  assert.equal(first.detail,'bybit:403');
  assert.equal(sends,0);
  assert.ok(!saves.some(id=>id.startsWith('hyblock_report_')));
  assert.ok(!saves.some(id=>id.startsWith('hyblock_btc_')));

  // 06:05 retry lands in the same 15m bucket (same end, clock, publish) and delivers both threads once.
  bybitDown=false;
  at=Date.parse('2026-12-20T06:05:00Z');
  assert.equal(slot(at).end,slot(Date.parse('2026-12-20T06:02:00Z')).end);
  assert.equal(slot(at).publish,true);
  const retry=await call();
  assert.equal(retry.code,200);
  assert.deepEqual(retry.deliveries.map(d=>[d.thread,d.messageId]),[[2594,101],[2322,102]]);
  assert.equal(sends,2);

  // 06:10 third chance is a no-op for channels already claimed (no duplicate Telegram posts).
  at=Date.parse('2026-12-20T06:10:00Z');
  const again=await call();
  assert.equal(again.code,200);
  assert.ok(again.deliveries.every(d=>d.skipped==='already_claimed'));
  assert.equal(sends,2);
});
