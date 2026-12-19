import fs from 'node:fs';
import {initializeBiasRenderer,renderBiasSvgPng} from '../lib/telegram-bias-wasm.mjs';
import {reportSvg} from '../lib/hyblock-image.mjs';

await initializeBiasRenderer(fs.readFileSync(new URL(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm'))));
fs.mkdirSync('.qa-reports',{recursive:true});
for (const clock of ['09:00','15:30']) {
  const end=Date.parse(`2026-12-19T${clock}:00+03:00`)/1000;
  const rows=Array.from({length:97},(_,i)=>{
    const k=i+(clock==='09:00'?0:26),wave=Math.sin(k/6),noise=Math.sin(k*13.81);
    return {time:end-(97-i)*900,price:91000+450*wave+110*noise+11*k,
      oi:1000+20*wave+4*noise+k,cvd:200*wave-6*i+20*noise,
      whale:9*wave+2*noise,book:wave+noise,funding:wave/2+.25,
      long:(noise+1)**4,short:(1-noise)**3,retail:43+wave,top:61-wave};
  });
  const png=renderBiasSvgPng(reportSvg(rows,{clock,demo:true}));
  fs.writeFileSync(`.qa-reports/hyblock-${clock.replace(':','')}.png`,png);
  console.log(clock,png.length,png.readUInt32BE(16),png.readUInt32BE(20));
}
