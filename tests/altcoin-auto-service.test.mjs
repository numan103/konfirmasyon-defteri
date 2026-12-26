import test from 'node:test';
import assert from 'node:assert/strict';
import {closedOkx,reviewAltcoin} from '../lib/altcoin-auto-scan.mjs';
import {makeAltcoinService,runAltcoinAuto} from '../lib/altcoin-auto-service.mjs';

test('market parser refuses incomplete candles and gaps rather than filling history',()=>{
  const now=Date.parse('2026-12-28T12:15:00Z'), start=now-70*900000;
  const rows=Array.from({length:70},(_,i)=>{
    const at=start+i*900000;
    return [String(at),'10','11','9','10','0','0','0','1'];
  });
  assert.equal(closedOkx(rows,'15m',now)?.length,70);
  assert.equal(closedOkx(rows.filter((_,i)=>i!==25),'15m',now),null);
  assert.equal(closedOkx(rows.map((r,i)=>i===69?[...r.slice(0,8),'0']:r),'15m',now),null);
  assert.equal(reviewAltcoin({symbol:'BTC',m15:rows,h1:rows,h4:rows,quote:{price:10,at:now},now}),null);
});
test('disabled or full-day server cycle never scans or sends',async()=>{
  let market=0,sent=0;
  const service={list:async filter=>filter.includes('slot')?[{id:'s1',data:{state:'claimed'},updated_at:new Date().toISOString()},
    {id:'s2',data:{state:'sent'},updated_at:new Date().toISOString()}]:[],
    market:async()=>{market++;},send:async()=>{sent++;}};
  assert.deepEqual((await runAltcoinAuto({ALTCOIN_AUTO_ENABLED:'0'},{service})).skipped,['disabled']);
  const out=await runAltcoinAuto({ALTCOIN_AUTO_ENABLED:'1'},{service});
  assert.deepEqual(out.skipped,['daily_limit']);
  assert.equal(market,0);assert.equal(sent,0);
});
test('server adapter needs existing bot and service credentials',async()=>{
  await assert.rejects(makeAltcoinService({},{render:()=>{},send:async()=>{}}),
    /altcoin_service_not_configured/);
});
test('missing market data never reserves a slot or sends',async()=>{
  const at=Date.parse('2026-12-28T12:15:00Z');
  let claims=0,sends=0;
  const service={
    list:async()=>[],
    market:async()=>null,
    claim:async()=>{claims++;return claims===1;},
    send:async()=>{sends++;},
  };
  const outcome=await runAltcoinAuto({ALTCOIN_AUTO_ENABLED:'1'},{now:at,service});
  assert.deepEqual(outcome.skipped,['no_reviewed_candidate']);
  assert.equal(claims,0);assert.equal(sends,0);
});
test('confirmed outcome replies once to original message; existing claim blocks replay',async()=>{
  const at=Date.parse('2026-12-28T00:00:00Z'), plan={symbol:'LINKUSDT',dir:'long',entry:10,stop:9,tp:12,
    signalAt:at,messageId:42,state:'sent'};
  const bars=Array.from({length:70},(_,i)=>({
    at:at+i*900000,t:at+i*900000,o:10.4,h:i===65?12.2:10.8,l:i===1?9.9:10.1,c:10.5,closed:true}));
  let count=0,claimed=false;
  const service={
    list:async filter=>filter.includes('idea')?[{id:'bias_alt_idea_foo',data:plan}]:
      [{id:'slot1',data:{state:'sent'}},{id:'slot2',data:{state:'sent'}}],
    history:async()=>bars,claim:async()=>{if(claimed)return false;claimed=true;return true;},
    render:()=>Buffer.from([1]),send:async params=>{
      count++;assert.equal(params.replyTo,42);
      return {ok:true,result:{message_id:45,message_thread_id:4,reply_to_message:{message_id:42},
        chat:{username:'alfatraderspublic'},photo:[{}]}};},
    update:async()=>{}
  };
  const env={ALTCOIN_AUTO_ENABLED:'1',TG_BOT_TOKEN:'synthetic'};
  const first=await runAltcoinAuto(env,{now:at+70*900000,service});
  assert.equal(first.results[0]?.replyTo,42);
  await runAltcoinAuto(env,{now:at+70*900000,service});
  assert.equal(count,1);
});
