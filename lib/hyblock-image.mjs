const green='#40deb1',red='#ff7388',blue='#78afff',gray='#a9bbce',white='#f3f7ff';
const num=n=>Number(n.toFixed(2)).toLocaleString('tr-TR');
const signed=n=>(n>0?'+':'')+num(n);
const change=(a,b)=>signed((a/b-1)*100)+'%';
const clock=t=>new Date(t*1000+10800000).toISOString().slice(11,16);
const flow=n=>n>0?'alım':n<0?'satış':'denge';

export function reportCaption(rows,{clock:time}) {
  const last=rows.at(-1),base=rows.at(-17);
  const net=last.cvd-base.cvd, recent=last.cvd-rows.at(-5).cvd;
  const trend=last.oi>base.oi?'arttı':last.oi<base.oi?'azaldı':'değişmedi';
  const lines=[`BTC • ${time} TSİ | Son 4 saat`,
    `${net?`Agresif ${flow(net)}lar baskındı`:'Agresif alım ve satışlar dengedeydi'}. Toplam açık pozisyon ${trend} (${change(last.oi,base.oi)}).`];
  if(net && last.oi!==base.oi) lines.push(last.oi<base.oi?
    `Bu tablo ${net<0?'long':'short'} kapatmalarıyla uyumlu. Yeni ${net<0?'short':'long'} birikimi olduğu sonucuna varmak için yeterli değil.`:
    `Açık pozisyon artışıyla birlikte ${flow(net)} baskısı, yeni ${net>0?'long':'short'} pozisyonlar açılmış olabileceğine işaret ediyor. Bu akış tek başına yönü doğrulamıyor.`);
  if(recent && net && Math.sign(recent)!==Math.sign(net)) lines.push(`Son 1 saatte ise ${flow(recent)} tarafı öne çıktı.`);
  const diff=last.top-base.top;
  // Directional lean for people who ask "alıyor muyuz satıyor muyuz?". It is
  // derived from the same flow data and is never presented as a confirmation.
  const oiUp=last.oi>base.oi;
  const lean = net>0 ? ((oiUp||diff>0) ? 'bullish' : 'zayıf bullish')
    : net<0 ? ((oiUp||diff<0) ? 'bearish' : 'zayıf bearish') : 'nötr';
  const squeeze = last.funding>0 && lean.includes('bullish') ? ' · funding pozitif, long squeeze riski'
    : last.funding<0 && lean.includes('bearish') ? ' · funding negatif, short squeeze riski' : '';
  lines.push(`\nYön eğilimi: ${lean}${squeeze} · akıştan çıkarım, işlem teyidi değil.`);
  const venue=last.positionsVenue||'Binance';
  lines.push(`\n${venue} büyük yatırımcılarının long payı ${diff?`${num(Math.abs(diff))} puan ${diff>0?'arttı':'azaldı'}`:'değişmedi'}. ${last.funding===0?'Binance fonlaması nötr.':`Binance fonlaması ${last.funding>0?'pozitif; long':'negatif; short'} tarafı ödeme yapıyor.`}`);
  if(time==='15:30') {
    const morning=rows.at(-27);
    lines.push(`\n09:00’dan beri: net akış ${flow(last.cvd-morning.cvd)}, açık pozisyon ${change(last.oi,morning.oi)}.`);
  }
  const samples=rows.slice(-16).map(r=>r.flow);
  if(samples.every(Boolean)){
    const sum=k=>samples.reduce((s,v)=>s+v[k],0);
    const side=sum('book')>0?'alış':sum('book')<0?'satış':'iki';
    lines.push(`\nBybit • Son 4 saatte ilk 50 kademede ${side==='iki'?'iki taraf dengeliydi':side+' emirleri daha yoğundu'}. Tasfiye edilen pozisyonlar: ${num(sum('longLiq'))} BTC long, ${num(sum('shortLiq'))} BTC short.`);
  }else if(samples.some(Boolean)) lines.push('\nBybit akışında eksik aralıklar var. Dört saatlik toplam hesaplanmadı.');
  lines.push(`\nCVD: Binance + Bybit + OKX • OI: ${venue==='OKX'?'':'Binance + '}Bybit + OKX • Pozisyonlar: ${venue}`);
  return lines.join('\n');
}

export function reportSvg(rows,{day,clock:time,demo=false}) {
  const last=rows.at(-1),pm=time==='15:30',base=rows.at(-17);
  const start=clock(base.time+900);
  const venue=last.positionsVenue||'Binance';
  const x=i=>60+10*i;
  const extra=rows.slice(1).some(r=>r.flow)?288:0;
  let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${1406+extra}" font-family="Inter">`;
  const box=(a,b,w,h,c,r=0)=>svg+=`<rect x="${a}" y="${b}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const text=(a,b,t,c=white,z=25,anchor='start')=>svg+=`<text x="${a}" y="${b}" fill="${c}" font-size="${z}" text-anchor="${anchor}">${t}</text>`;
  const right=(b,t,c=white,z=25)=>text(1020,b,t,c,z,'end');
  box(0,0,1080,1406+extra,'#080f19');
  text(48,54,'ALFA   /   HYBLOCK',blue,25);
  right(54,demo?'ÖRNEK  •  SENTETİK VERİ':`${day}  •  ${time} TSİ`,demo?red:gray);
  text(48,119,`BTC   /   ${pm?'ABD öncesi':time==='09:00'?'Sabah görünümü':'Piyasa görünümü'}`,white,45);
  text(48,164,`Binance + Bybit + OKX   ·   15 dk   ·   Son 24 saat`,gray);
  right(164,`Son 4 saat: ${start} → ${time}`,blue,22);
  const plots=[
    ['cvd','Toplam CVD  /  Agresif işlem akışı',last.cvd>base.cvd?'Alım ağırlıklı':last.cvd<base.cvd?'Satış ağırlıklı':'Dengeli','#b398ff'],
    ['oi',venue==='OKX'?'Açık pozisyon (BTC)  /  Bybit + OKX':'Toplam açık pozisyon (BTC)',change(last.oi,base.oi),'#f6c56d'],
    ['delta','Hacim deltası  /  15 dk',last.delta>0?'Net alım':last.delta<0?'Net satış':'Dengeli'],
    ['funding','Binance  /  Fonlama',last.funding>0?'Pozitif':last.funding<0?'Negatif':'Nötr'],
    ['top',`${venue}  /  Büyük yatırımcı long payı`,signed(last.top-base.top)+' puan','#56d7cd']
  ];
  if(extra)plots.push(['book','Bybit  /  İlk 50 kademe farkı','Alış (+)   Satış (−)'],
    ['liq','Bybit  /  Tasfiye (BTC)','Short (+)   Long (−)']);
  plots.forEach(([key,title,label,color],j)=>{
    const y=190+j*144;
    box(30,y,1020,136,'#121e2e',16);
    text(60,y+34,title);
    right(y+34,label,color||gray,23);
    const values=key==='liq'?rows.flatMap(r=>r.flow?[r.flow.longLiq,r.flow.shortLiq]:[]):
      rows.map(r=>key==='book'?r.flow?.book:r[key]).filter(Number.isFinite);
    const max=Math.max(...values),min=Math.min(...values);
    const range=Math.max(...values.map(Math.abs))||1;
    if (color) {
      const points=values.map((v,i)=>`${x(i)},${y+119-(max===min?35:70*(v-min)/(max-min))}`).join(' ');
      svg+=`<polygon points="60,${y+125} ${points} 1020,${y+125}" fill="${color}" opacity=".09"/><polyline points="${points}" stroke="${color}" stroke-width="4" stroke-linejoin="round" fill="none"/>`;
    } else {
      box(56,y+84,968,1,'#52657d');
      rows.forEach((r,i)=>{
        const bar=v=>{const h=37*Math.abs(v)/range;
          if(h) box(x(i)-3.5,y+84-(v>0?h:0),7,h,v>0?green:red,1);
        };
        if(!i)return;
        if(key==='book'||key==='liq'){
          if(!r.flow)box(x(i)-2,y+81,4,6,gray);
          else if(key==='book')bar(r.flow.book);
          else {bar(-r.flow.longLiq);bar(r.flow.shortLiq);}
        }else bar(r[key]);
      });
    }
    svg+=`<path d="M${x(80)} ${y+45}v80" stroke="${blue}" stroke-width="2" stroke-dasharray="5 5"/>`;
  });
  svg+=`<g transform="translate(0,${extra-288})">`;
  for(let i=0;i<=96;i+=24) text(x(i),1225,clock(rows[i].time+900),gray,22,i===0?'start':i===96?'end':'middle');
  for(const [i,key] of ['accounts','top'].entries()){
    const a=60+i*510,v=last[key];
    text(a,1278,venue+(i?' / Büyük yatırımcılar':' / Tüm hesaplar'));
    box(a,1300,450,18,red,6);
    box(a,1300,4.5*v,18,green,6);
    text(a,1356,`Long %${num(v)}`,green,23);
    text(a+450,1356,`Short %${num(100-v)}`,red,23,'end');
  }
  box(30,1384,1020,275,'#17283d',18);
  text(60,1433,'Değişim',gray);
  text(60,1492,'Agresif akış');
  text(60,1554,'Açık pozisyon');
  text(60,1616,'Büyük long payı');
  [1,4,12,24].forEach((h,i)=>{
    const prev=rows.at(-1-4*h),a=390+178*i;
    text(a,1433,`${h} saat`,h===4?blue:gray,25,'middle');
    const cell=(y,n,label)=>text(a,y,label,n>0?green:n<0?red:gray,24,'middle');
    cell(1492,last.cvd-prev.cvd,flow(last.cvd-prev.cvd));
    cell(1554,last.oi-prev.oi,change(last.oi,prev.oi));
    cell(1616,last.top-prev.top,signed(last.top-prev.top)+' puan');
  });
  if(extra)text(60,1685,'Bybit: gri noktalar eksik veri aralıklarını gösterir.',gray,19);
  return svg+'</g></svg>';
}
