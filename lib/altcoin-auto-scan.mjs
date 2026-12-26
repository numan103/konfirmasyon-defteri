import {scanReversal} from './telegram-bias-scan.mjs';

export const ALTCOIN_SYMBOLS = Object.freeze(
  'SOL PEPE BNB DOGE AVAX LTC XRP SUI LINK NEAR INJ AAVE PYTH HYPE ZEC W'.split(' '));
const MINUTE = 60000;
const TF = { '15m':15*MINUTE, '1H':60*MINUTE, '4H':240*MINUTE };

export function closedOkx(rows, timeframe, now) {
  const ms=TF[timeframe];
  if(!ms || !Array.isArray(rows)) throw new Error('invalid_market_frame');
  const limit=Math.floor(now/ms)*ms;
  const bars=rows.filter(r=>Array.isArray(r)&&r[8]==='1')
    .map(r=>({t:Number(r[0]),o:Number(r[1]),h:Number(r[2]),l:Number(r[3]),c:Number(r[4]),
      closeTime:Number(r[0])+ms}))
    .filter(b=>[b.t,b.o,b.h,b.l,b.c].every(Number.isFinite)&&b.l>0&&b.h>=Math.max(b.o,b.c,b.l) &&
      b.l<=Math.min(b.o,b.c)&&b.closeTime<=limit)
    .sort((a,b)=>a.t-b.t);
  if(bars.length<64 || bars.at(-1).closeTime!==limit ||
     bars.slice(-64).some((b,i,a)=>i&&b.t-a[i-1].t!==ms)) return null;
  return bars;
}

function reclaimedSweep(bars, direction, now) {
  // A confirmed 1H wick through a prior 2/2 pivot, rejected within three closes.
  for(let i=bars.length-2;i>=Math.max(26,bars.length-13);i--) {
    const prior=bars.slice(Math.max(2,i-30),i-2);
    const pivot=prior.filter((b,j)=>j>=2&&j<prior.length-2 &&
      (direction==='short' ?
        b.h>Math.max(prior[j-2].h,prior[j-1].h,prior[j+1].h,prior[j+2].h) :
        b.l<Math.min(prior[j-2].l,prior[j-1].l,prior[j+1].l,prior[j+2].l))).at(-1);
    if(!pivot || pivot.closeTime>=bars[i].t || now-bars[i].closeTime>12*TF['1H'])continue;
    const price=direction==='short'?pivot.h:pivot.l;
    const swept=direction==='short'?bars[i].h>price:bars[i].l<price;
    const back=bars.slice(i,Math.min(i+4,bars.length)).some(b=>direction==='short'?b.c<price:b.c>price);
    if(swept && back) return {at:bars[i].t,level:price};
  }
  return null;
}

export function reviewAltcoin({symbol, m15, h1, h4, quote, now, reversal=scanReversal}) {
  if(!ALTCOIN_SYMBOLS.includes(symbol)||![m15,h1,h4].every(a=>Array.isArray(a)&&a.length>=64))
    return null;
  const candidate=reversal(m15,now);
  if(!candidate || candidate.candidateOnly!==true || candidate.touched || candidate.retestWatch ||
     now-candidate.knownAt>2*TF['15m']) return null;
  const {direction,entry,stop,tp,risk,rr}=candidate.levels;
  if(!['long','short'].includes(direction) || ![entry,stop,tp,risk].every(Number.isFinite) ||
     risk<=0 || rr<2 || rr>3) return null;
  if(!Number.isFinite(quote?.price)||!Number.isFinite(quote?.at)||
     Math.abs(now-quote.at)>90*1000 || Math.abs(quote.price-m15.at(-1).c)/quote.price>.008 ||
     Math.abs(quote.price-entry)/quote.price>.02 ||
     (direction==='short'?quote.price>=entry:quote.price<=entry)) return null;
  const sense=direction==='long'?1:-1;
  if(sense*(h4.at(-1).c-h4.at(-4).c)<=0 ||
     sense*(h1.at(-1).c-h1.at(-5).c)<=0) return null;
  const sweep=reclaimedSweep(h1,direction,now);
  if(!sweep) return null;
  const start=candidate.evidence?.start, end=candidate.evidence?.end, msb=candidate.msb;
  if(!start || !end || !msb || sweep.at>end.t ||
     now-start.t>24*TF['1H'] || end.t<=start.t) return null;
  // Consolidation precedes the 15M break: at least six bars with a
  // contracted box and a genuine body close through its boundary.
  const breakIndex=m15.findIndex(b=>b.t===msb.t);
  if(breakIndex<10) return null;
  const box=m15.slice(breakIndex-8,breakIndex);
  const boxHigh=Math.max(...box.map(b=>b.h)),boxLow=Math.min(...box.map(b=>b.l));
  const swing=Math.abs(end.price-start.price);
  const breakout=m15[breakIndex];
  if(!(swing>0) || (boxHigh-boxLow)>swing*.8 ||
     sense*(breakout.c-(direction==='long'?boxHigh:boxLow))<=0 ||
     sense*(breakout.c-breakout.o)<=0) return null;
  // Do not print a theoretical 2.5R beyond all recently traded 4H prices.
  const recent=h4.slice(-24),lowest=Math.min(...recent.map(b=>b.l)),highest=Math.max(...recent.map(b=>b.h));
  if(tp<lowest*.995 || tp>highest*1.005) return null;
  const after=m15.filter(b=>b.t>=candidate.knownAt);
  if(after.some(b=>direction==='short'?b.h>=entry:b.l<=entry)) return null;
  return {symbol:symbol+'USDT',dir:direction,entry,stop,tp,swingHigh:Math.max(start.price,end.price),
    swingLow:Math.min(start.price,end.price),signalAt:candidate.knownAt,
    lastCandle:m15.at(-1).t,chartAt:m15.at(-1).closeTime,renderedAt:now,
    setupKey:`${symbol}_${direction}_${start.t}_${end.t}`,sweep,box:{high:boxHigh,low:boxLow},
    score:(swing/(boxHigh-boxLow+1e-12))+(12*TF['1H']-(now-sweep.at))/(12*TF['1H'])};
}
