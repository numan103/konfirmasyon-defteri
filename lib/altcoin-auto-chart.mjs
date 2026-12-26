const rect=(x,y,w,h,fill,opacity=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" opacity="${opacity}"/>`;
const text=(x,y,s,color='#ccc',size=18,align='start')=>`<text x="${x}" y="${y}" text-anchor="${align}" fill="${color}" font-size="${size}" font-family="Inter">${s}</text>`;
export function altcoinChartSvg(plan, candles, {result=null,hitAt=null}={}) {
  if(!/^[A-Z0-9]{2,15}USDT$/.test(plan?.symbol)||!['long','short'].includes(plan.dir)||
     ![plan.entry,plan.stop,plan.tp].every(Number.isFinite)||!Array.isArray(candles)||candles.length<64)
    throw new Error('invalid_chart_input');
  const digits=plan.entry>=10?2:plan.entry>=1?4:plan.entry>=.01?5:6;
  const fmt=p=>p.toFixed(digits).replace('.',',');
  const start=Math.max(0,hitAt!=null?candles.findIndex(b=>b.t>=hitAt)-124:candles.length-136);
  const data=candles.slice(start,start+136), n=data.length;
  if(n<64)throw new Error('chart_window_missing');
  const values=[...data.flatMap(b=>[b.h,b.l]),plan.entry,plan.stop,plan.tp];
  const extent=Math.max(...values)-Math.min(...values),pad=Math.max(extent*.05,Math.abs(plan.entry-plan.stop)*.4);
  const hi=Math.max(...values)+pad,lo=Math.min(...values)-pad,y=p=>914-(p-lo)*818/(hi-lo),x=i=>18+i*(result?10:8);
  if(Math.abs(y(plan.entry)-y(plan.stop))<39 || Math.abs(y(plan.entry)-y(plan.tp))<39)
    throw new Error('chart_levels_too_close');
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000">${rect(0,0,1600,1000,'#0e0e0e')}`;
  svg+=text(18,34,`${plan.symbol} Perpetual · 15M · OKX`,'#eee',25);
  svg+=text(18,65,`${plan.dir==='long'?'Long':'Short'} · ${result?result.toUpperCase():'0,382 giriş / 0,805 stop · Takip senaryosu'} · 2,5R`,'#ccc',18);
  svg+=rect(1380,0,1,945,'#333')+rect(0,944,1381,1,'#333');
  for(const [i,b] of data.entries()){
    const c=b.c>=b.o?'#d0d0d0':'#797979';
    svg+=rect(x(i),y(b.h),1,Math.max(1,y(b.l)-y(b.h)),c);
    svg+=rect(x(i)-3.4,y(Math.max(b.o,b.c)),6.8,Math.max(1,Math.abs(y(b.c)-y(b.o))),c);
  }
  const entryIndex=data.findIndex(b=>b.t>=plan.signalAt), left=result?x(Math.max(0,entryIndex)):1090;
  const end=result?1380:1305;
  svg+=rect(left,Math.min(y(plan.entry),y(plan.stop)),end-left,Math.abs(y(plan.entry)-y(plan.stop)),'#c32a40',.26);
  svg+=rect(left,Math.min(y(plan.entry),y(plan.tp)),end-left,Math.abs(y(plan.entry)-y(plan.tp)),'#338572',.19);
  for(const [v,label,c] of [[plan.tp,'TP','#338572'],[plan.entry,'ENTRY','#6f737b'],[plan.stop,'STOP','#d8394b']]){
    svg+=rect(left,y(v),1380-left,1.5,c)+rect(1381,y(v)-18,219,36,c);
    svg+=text(1391,y(v)+6,label,'white',16)+text(1588,y(v)+7,fmt(v),'white',21,'end');
  }
  // Hand-drawn scenario stays in the future. Outcome arrow ends at the hit bar.
  if(result){
    const idx=data.findIndex(b=>b.t>=hitAt);
    if(idx<0)throw new Error('result_candle_missing');
    const endY=y(result==='tp'?plan.tp:plan.stop);
    const coords=[[x(Math.max(0,entryIndex)),y(plan.entry)]];
    for(let i=Math.max(0,entryIndex)+1;i<idx;i++)coords.push([x(i),y(data[i].c)]);
    coords.push([x(idx),endY]);
    svg+=`<path d="${coords.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ')}" fill="none" stroke="white" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    svg+=`<path d="M${x(idx)-10} ${endY+(plan.dir==='long'?-13:13)} L${x(idx)} ${endY} L${x(idx)+10} ${endY+(plan.dir==='long'?-13:13)}" fill="none" stroke="white" stroke-width="3.2"/>`;
  }else{
    const sx=x(n-1), sy=y(data.at(-1).c), ey=y(plan.entry), ty=y(plan.tp);
    svg+=`<path d="M${sx} ${sy} C${sx+60} ${sy+20} ${sx+90} ${ey-40} ${sx+130} ${ey} S${sx+210} ${ty-70} ${sx+240} ${ty}" fill="none" stroke="white" stroke-width="3.2" stroke-linecap="round"/>`;
    svg+=`<path d="M${sx+230} ${ty+(plan.dir==='long'?14:-14)} L${sx+240} ${ty} L${sx+250} ${ty+(plan.dir==='long'?14:-14)}" fill="none" stroke="white" stroke-width="3.2"/>`;
  }
  return svg+'</svg>';
}
