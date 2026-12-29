// Fail-closed sender for a human-reviewed 0.382 setup. No orders, no retry.
// Invoke through altcoin-send-reviewed.ps1 (DPAPI secret stays out of argv/logs).
import fs from 'node:fs';
import path from 'node:path';
import { altcAdmission, altcDay, isReservationFile, reservationRowOrNull } from '../lib/altcoin-delivery-policy.mjs';

const root = path.resolve(import.meta.dirname, '..');
const reports = path.join(root, '.qa-reports');
const [scenarioFile, captionFile, imageFile] = process.argv.slice(2).map(p => path.resolve(root, p || ''));
const inside = p => p.startsWith(reports + path.sep) && fs.existsSync(p);
if (![scenarioFile,captionFile,imageFile].every(inside)) throw new Error('files must be existing .qa-reports artifacts');
const scenario = JSON.parse(fs.readFileSync(scenarioFile,'utf8'));
const caption = fs.readFileSync(captionFile,'utf8').trim();
const png = fs.readFileSync(imageFile);
const now = Date.now();
const {symbol,dir,entry,stop,tp,swingHigh,swingLow,signalAt,chartAt,renderedAt} = scenario;
if (!/^[A-Z0-9]{2,15}USDT$/.test(symbol) || symbol === 'BTCUSDT' ||
    !['long','short'].includes(dir) || ![entry,stop,tp,swingHigh,swingLow,signalAt,chartAt,renderedAt].every(Number.isFinite) ||
    swingLow <= 0 || swingHigh <= swingLow || !Number.isSafeInteger(signalAt) ||
    !Number.isSafeInteger(chartAt) || now - renderedAt > 30*60000 ||
    now - signalAt > 24*3600000 || chartAt > now || now-chartAt > 30*60000 ||
    png.subarray(0,8).toString('base64') !== 'iVBORw0KGgo=' || png.length > 740000 ||
    !caption.includes(symbol) || !caption.includes('Takip senaryosu') || caption.length > 950)
  throw new Error('invalid or stale reviewed scenario');
const span=swingHigh-swingLow;
const expected=dir==='short' ?
  [swingLow+.382*span,swingLow+.805*span] :
  [swingHigh-.382*span,swingHigh-.805*span];
const risk=Math.abs(entry-stop);
if (Math.abs(entry-expected[0])>risk*.01 || Math.abs(stop-expected[1])>risk*.01 ||
    risk<=0 || (dir==='short' ? !(tp<entry && entry<stop) : !(stop<entry && entry<tp)) ||
    Math.abs(tp-entry)/risk < 2 || Math.abs(tp-entry)/risk > 3)
  throw new Error('0.382/0.805 geometry or RR invalid');

const reservations=path.join(reports,'altcoin-reservations');
fs.mkdirSync(reservations,{recursive:true});
// One process at a time across symbols. A killed process leaves the lock and
// fails closed until a human investigates the delivery state.
const lock=path.join(reservations,'.send.lock');
const lockFd=fs.openSync(lock,'wx');
fs.writeFileSync(lockFd,JSON.stringify({pid:process.pid,at:now,symbol}));
fs.closeSync(lockFd);
process.on('exit',()=>{ try { fs.unlinkSync(lock); } catch {} });
const previous=[];
for (const name of fs.readdirSync(reports)) {
  const m=/^(\d{8})-([A-Z0-9]+)\.claim$/.exec(name);
  if (!m) continue;
  const at=fs.statSync(path.join(reports,name)).mtimeMs;
  previous.push({at,symbol:m[2]+'USDT'});
}
for(const name of fs.readdirSync(reservations)) {
  if(!isReservationFile(name)) continue;
  const row=reservationRowOrNull(JSON.parse(fs.readFileSync(path.join(reservations,name),'utf8')));
  if(row) previous.push(row);
}
const deduped=[...new Map(previous.map(p=>[`${altcDay(p.at)}:${p.symbol}`,p])).values()];
const admission=altcAdmission(now,symbol,deduped);
if(!admission.ok) throw new Error(`send blocked: ${admission.reason}`);
const secret=process.env.BIAS_CRON_SECRET;
if(!secret) throw new Error('authorized secret missing');
const headers={'x-bias-cron-secret':secret};
const base='https://alfa-trader.com/api/ai?biasDaily=1';
const status=await (await fetch(base+'&status=1',{headers,signal:AbortSignal.timeout(10000)})).json();
if(!status.ready || !status.chartPhoto || status.target?.chat!=='@alfatraderspublic' || status.target?.thread!==4)
  throw new Error('authorized target not ready');
const market=await (await fetch(`https://www.okx.com/api/v5/market/candles?instId=${symbol.slice(0,-4)}-USDT-SWAP&bar=15m&limit=180`,
  {signal:AbortSignal.timeout(10000)})).json();
if(market.code!=='0' || !market.data?.length) throw new Error('OKX candles unavailable');
const closed=market.data.filter(r=>r[8]==='1').sort((a,b)=>Number(a[0])-Number(b[0]));
const last=closed.at(-1), latestClose=Number(last?.[0])+900000;
if(latestClose!==chartAt || now-latestClose>20*60000 || Number(last[0])<signalAt)
  throw new Error('image does not match latest closed OKX candle');
const since=closed.filter(r=>Number(r[0])>=signalAt);
if(!since.length || Number(since[0][0])>signalAt ||
    since.some(r=>dir==='short' ? Number(r[2])>=entry : Number(r[3])<=entry))
  throw new Error('entry already touched or signal outside candle window');
const quote=await (await fetch(`https://www.okx.com/api/v5/market/ticker?instId=${symbol.slice(0,-4)}-USDT-SWAP`,
  {signal:AbortSignal.timeout(10000)})).json();
const live=Number(quote.data?.[0]?.last);
if(!Number.isFinite(live) || Math.abs(live-Number(last[4]))/live>.008 ||
    (dir==='short' ? live>=entry : live<=entry)) throw new Error('price not fresh / entry reached');

const file=path.join(reservations,`${admission.day}-${symbol}.json`);
const record={at:Date.now(),symbol,slot:admission.slot,state:'attempting',
  signalAt,chartAt,dir,entry,stop,tp,swingHigh,swingLow,scenarioFile:path.relative(root,scenarioFile)};
const fd=fs.openSync(file,'wx');
try { fs.writeFileSync(fd,JSON.stringify(record)); } finally { fs.closeSync(fd); }
// From this point a timeout/error is ambiguous: reservation is never removed.
try {
  const response=await fetch(base+'&chartPhoto=1',{method:'POST',headers:{...headers,'Content-Type':'application/json; charset=utf-8'},
    body:JSON.stringify({symbol,chartAt,caption,png:png.toString('base64')}),signal:AbortSignal.timeout(45000)});
  const body=await response.json();
  if(!response.ok || !body.ok || body.state!=='sent' || body.symbol!==symbol || body.thread!==4 || !Number.isSafeInteger(body.messageId))
    throw new Error(`delivery not confirmed (${response.status})`);
  fs.writeFileSync(file,JSON.stringify({...record,state:body.recorded?'sent':'sent_unrecorded',
    messageId:body.messageId,recorded:body.recorded}));
  console.log(JSON.stringify({state:'sent',symbol,messageId:body.messageId,thread:4,day:admission.day,slot:admission.slot}));
} catch(error) {
  console.error('Delivery uncertain; reservation retained. Do not retry:',error.message);
  process.exitCode=1;
}
