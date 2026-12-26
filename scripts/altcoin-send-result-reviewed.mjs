// Reply once to a verified new-system idea. An ambiguous delivery consumes the reply.
// Run via altcoin-send-result-reviewed.ps1; never switch IDs to work around a 409.
import fs from 'node:fs';
import path from 'node:path';
import {altcOutcome} from '../lib/altcoin-outcome.mjs';
const root=path.resolve(import.meta.dirname,'..'), reports=path.join(root,'.qa-reports');
const [receiptArg,captionArg,imageArg]=process.argv.slice(2).map(p=>path.resolve(root,p||''));
if(![receiptArg,captionArg,imageArg].every(p=>p.startsWith(reports+path.sep)&&fs.existsSync(p)))
  throw new Error('receipt/caption/image must be in .qa-reports');
const receipt=JSON.parse(fs.readFileSync(receiptArg,'utf8'));
const caption=fs.readFileSync(captionArg,'utf8').trim();
const png=fs.readFileSync(imageArg);
const {symbol,dir,entry,stop,tp,signalAt,messageId}=receipt;
if(receipt.state!=='sent'||!Number.isSafeInteger(messageId)||!['long','short'].includes(dir) ||
   ![entry,stop,tp,signalAt].every(Number.isFinite) || !caption.includes(symbol) ||
   !caption.includes(`/4/${messageId}`) || caption.length>950 ||
   png.length<30000 || png.length>740000 || png.subarray(0,8).toString('base64')!=='iVBORw0KGgo=')
  throw new Error('invalid original receipt/result artifacts');
const resultFile=path.join(reports,'altcoin-reservations',`result-${messageId}.json`);
if(fs.existsSync(resultFile)) throw new Error('result already attempted; do not retry');
const market=`https://www.okx.com/api/v5/market/`;
const inst=`instId=${symbol.slice(0,-4)}-USDT-SWAP&bar=15m&limit=300`;
const load=async(url)=>{
  const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
  const body=await response.json();
  if(!response.ok || body.code!=='0'||!body.data?.length) throw new Error('OKX history unavailable');
  return body.data;
};
const map=new Map();
const add=rows=>rows.filter(r=>r[8]==='1').forEach(r=>map.set(Number(r[0]),{
  at:Number(r[0]),o:Number(r[1]),h:Number(r[2]),l:Number(r[3]),c:Number(r[4]),closed:true}));
let rows=await load(`${market}candles?${inst}`);
add(rows);
let oldest=Number(rows.at(-1)[0]);
for(let page=0;oldest>signalAt&&page<16;page++){
  rows=await load(`${market}history-candles?${inst}&after=${oldest}`);
  const next=Number(rows.at(-1)[0]);
  if(next>=oldest) throw new Error('OKX history did not advance');
  add(rows);oldest=next;
}
const bars=[...map.values()].filter(b=>b.at>=signalAt).sort((a,b)=>a.at-b.at);
if(!bars.length||bars[0].at!==signalAt||bars.some((b,i)=>i&&b.at-bars[i-1].at!==900000))
  throw new Error('incomplete 15M history since publication');
const lastClose=bars.at(-1).at+900000;
if(Date.now()-lastClose>20*60000) throw new Error('stale 15M market data');
let outcome=altcOutcome(receipt,bars);
if(outcome.state==='ambiguous'){
  const one=await load(`${market}history-candles?instId=${symbol.slice(0,-4)}-USDT-SWAP&bar=1m&limit=100&after=${outcome.at+900000}`);
  const minutes=one.filter(r=>r[8]==='1'&&Number(r[0])>=outcome.at&&Number(r[0])<outcome.at+900000)
    .map(r=>({at:Number(r[0]),h:Number(r[2]),l:Number(r[3]),closed:true})).sort((a,b)=>a.at-b.at);
  if(minutes.length!==15||minutes.some((b,i)=>b.at!==outcome.at+i*60000))
    throw new Error('same-bar sequence unresolved: missing 1M candles');
  if(outcome.reason==='same_entry_bar') outcome=altcOutcome({...receipt,signalAt:outcome.at},minutes);
  else {
    const first=minutes.find(b=>(dir==='long'? b.h>=tp||b.l<=stop : b.l<=tp||b.h>=stop));
    if(!first) throw new Error('1M result level not found');
    const both=dir==='long'?first.h>=tp&&first.l<=stop:first.l<=tp&&first.h>=stop;
    outcome=both?{state:'ambiguous'}:{state:(dir==='long'?first.h>=tp:first.l<=tp)?'tp':'stop',
      entryAt:outcome.entryAt,at:first.at};
  }
}
if(!['tp','stop'].includes(outcome.state)) throw new Error(`no confirmed outcome: ${outcome.state}`);
const expected=outcome.state==='tp'?'TP':'STOP';
if(!caption.includes(`${expected} oldu`) || !caption.includes('Takip senaryosu sonucu'))
  throw new Error('caption contradicts market result');
const secret=process.env.BIAS_CRON_SECRET;
if(!secret) throw new Error('authorized secret missing');
const headers={'x-bias-cron-secret':secret};
const base='https://alfa-trader.com/api/ai?biasDaily=1';
const status=await (await fetch(base+'&status=1',{headers,signal:AbortSignal.timeout(10000)})).json();
if(!status.ready||!status.chartResult||status.target?.chat!=='@alfatraderspublic'||status.target?.thread!==4)
  throw new Error('authorized result target not ready');
const record={state:'attempting',symbol,replyTo:messageId,entryAt:outcome.entryAt,hitAt:outcome.at,result:outcome.state};
const fd=fs.openSync(resultFile,'wx');
try{fs.writeFileSync(fd,JSON.stringify(record));}finally{fs.closeSync(fd);}
try{
  const response=await fetch(base+'&chartPhoto=result',{method:'POST',
    headers:{...headers,'Content-Type':'application/json; charset=utf-8'},
    body:JSON.stringify({symbol,replyTo:messageId,chartAt:lastClose,caption,png:png.toString('base64')}),
    signal:AbortSignal.timeout(45000)});
  const body=await response.json();
  if(!response.ok||!body.ok||body.state!=='sent'||body.replyTo!==messageId||
    body.thread!==4||!Number.isSafeInteger(body.messageId))
    throw new Error(`result reply unconfirmed (${response.status})`);
  fs.writeFileSync(resultFile,JSON.stringify({...record,state:'sent',messageId:body.messageId,recorded:body.recorded}));
  console.log(JSON.stringify({state:'sent',symbol,replyTo:messageId,messageId:body.messageId,result:outcome.state}));
}catch(error){
  console.error('Result delivery uncertain; reservation retained. Do not retry:',error.message);
  process.exitCode=1;
}
