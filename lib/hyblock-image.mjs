const green='#40deb1',red='#ff7388',blue='#78afff',gray='#a9bbce',white='#f3f7ff';
const num=n=>Number(n.toFixed(2)).toLocaleString('tr-TR');
const signed=n=>(n>0?'+':'')+num(n);
const change=(a,b)=>signed((a/b-1)*100)+'%';
const clock=t=>new Date(t*1000+10800000).toISOString().slice(11,16);

export function reportSvg(rows,{day,clock:time,demo=false}) {
  const last=rows.at(-1),pm=time==='15:30',base=rows.at(pm?-27:-17);
  const x=i=>60+10*i;
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1550" font-family="Inter">';
  const box=(a,b,w,h,c,r=0)=>svg+=`<rect x="${a}" y="${b}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
  const text=(a,b,t,c=white,z=25,anchor='start')=>svg+=`<text x="${a}" y="${b}" fill="${c}" font-size="${z}" text-anchor="${anchor}">${t}</text>`;
  const right=(b,t,c=white,z=25)=>text(1020,b,t,c,z,'end');
  box(0,0,1080,1550,'#080f19');
  text(48,54,'ALFA   /   HYBLOCK',blue,25);
  right(54,demo?'ÖRNEK  •  SENTETİK VERİ':`${day}  •  ${time} TSİ`,demo?red:gray);
  text(48,119,`BTC   /   ${pm?'ABD öncesi':'Sabah görünümü'}`,white,45);
  text(48,164,`Binance perpetual   ·   15 dk   ·   Son 24 saat`,gray);
  right(164,pm?'Kesikli çizgi: 09:00':'Kesikli çizgi: 05:00',blue,22);
  const since=pm?'09:00’dan beri':'Son 4 saatte';
  const plots=[
    ['price','BTC / USDT',`${num(last.price)}   ·   ${change(last.price,base.price)}`,blue],
    ['cvd','CVD  /  Agresif işlem akışı',last.cvd>base.cvd?'Alım ağırlıklı':last.cvd<base.cvd?'Satış ağırlıklı':'Dengeli','#b398ff'],
    ['oi','Açık pozisyon',change(last.oi,base.oi),'#f6c56d'],
    ['whale','Balina − bireysel farkı',signed(last.whale)+' puan'],
    ['book','Emir defteri  /  %0–5',last.book>0?'Alış ağırlıklı':last.book<0?'Satış ağırlıklı':'Dengeli'],
    ['funding','Fonlama',last.funding>0?'Pozitif':last.funding<0?'Negatif':'Nötr'],
    ['long','Likidasyonlar','Long aşağı  /  Short yukarı']
  ];
  plots.forEach(([key,title,label,color],j)=>{
    const y=190+j*144;
    box(30,y,1020,136,'#121e2e',16);
    text(60,y+34,title);
    right(y+34,label,color||gray,23);
    const values=rows.map(r=>r[key]);
    const max=Math.max(...values),min=Math.min(...values);
    const range=Math.max(...values.map(Math.abs),...rows.map(r=>key==='long'?r.short:0))||1;
    if (color) {
      const points=values.map((v,i)=>`${x(i)},${y+119-(max===min?35:70*(v-min)/(max-min))}`).join(' ');
      svg+=`<polygon points="60,${y+125} ${points} 1020,${y+125}" fill="${color}" opacity=".09"/><polyline points="${points}" stroke="${color}" stroke-width="4" stroke-linejoin="round" fill="none"/>`;
    } else {
      box(56,y+84,968,1,'#52657d');
      rows.forEach((r,i)=>{
        const bar=v=>{const h=37*Math.abs(v)/range;
          if(h) box(x(i)-3.5,y+84-(v>0?h:0),7,h,v>0?green:red,1);
        };
        if(key==='long'){if(i){bar(-r.long);bar(r.short);}} else bar(r[key]);
      });
    }
    svg+=`<path d="M${x(pm?70:80)} ${y+45}v80" stroke="${blue}" stroke-width="2" stroke-dasharray="5 5"/>`;
  });
  for(let i=0;i<=96;i+=24) text(x(i),1225,clock(rows[i].time+900),gray,22,i===0?'start':i===96?'end':'middle');
  for(const [i,key] of ['retail','top'].entries()){
    const a=60+i*510,v=last[key];
    text(a,1278,i?'Büyük yatırımcı pozisyonları':'Bireysel hesaplar');
    box(a,1300,450,18,red,6);
    box(a,1300,4.5*v,18,green,6);
    text(a,1356,`Long %${num(v)}`,green,23);
    text(a+450,1356,`Short %${num(100-v)}`,red,23,'end');
  }
  box(30,1384,1020,135,'#17283d',18);
  const trend=k=>last[k]>base[k]?'yükseldi':last[k]<base[k]?'düştü':'yatay kaldı';
  text(60,1424,`${since} fiyat ${trend('price')}, CVD ${trend('cvd')}.`,white,26);
  text(60,1466,`Açık pozisyon ${trend('oi')}. Balina farkı: ${signed(last.whale-base.whale)} puan değişim.`,gray,23);
  text(60,1500,`Çizgiler ayrı ölçekli   ·   Fiyat ve OI değişimi: ${pm?'09:00 → 15:30':'05:00 → 09:00'} TSİ`,gray,19);
  return svg+'</svg>';
}
