import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {flowSession,topics} from '../lib/hyblock-flow.mjs';

const dir=path.join(os.homedir(),'.alfa-hyblock');
fs.mkdirSync(dir,{recursive:true});
const probe=process.argv.includes('--probe');
const secret=process.env.HYBLOCK_FLOW_SECRET;
async function save(row) {
  const file=path.join(dir,`${row.time}.json`);
  fs.writeFileSync(file,JSON.stringify(row));
  if(!secret) return;
  const r=await fetch('https://alfa-trader.com/api/ai?hyblock=1&flow=1',{
    method:'POST',headers:{'Content-Type':'application/json','x-flow-secret':secret},
    body:JSON.stringify(row),redirect:'error',signal:AbortSignal.timeout(12000)
  });
  if(!r.ok||!(await r.json()).archived) throw Error('flow upload');
}
function connect() {
  const socket=new WebSocket('wss://stream.bybit.com/v5/public/linear');
  const session=flowSession();
  let ack=false,book=false,started=Date.now();
  socket.onopen=()=>socket.send(JSON.stringify({op:'subscribe',args:topics}));
  socket.onmessage=({data})=>{
    try {
      const msg=JSON.parse(data);
      session.receive(msg,Date.now());
      if(msg.op==='subscribe') ack=true;
      if(msg.topic===topics[0] && msg.type==='snapshot') book=true;
    } catch {socket.close();}
  };
  const tick=setInterval(()=>{
    if(Date.now()-started>15000 && (!ack||!book)) return socket.close();
    try {
      const row=session.sample(Date.now());
      if(row) save(row).catch(()=>console.error('Flow archive failed',row.time));
      if(ack&&book&&probe){
        console.log('Bybit subscription acknowledged, BTC book snapshot sampled',topics);
        process.exit(0);
      }
    } catch {socket.close();}
  },1000);
  const ping=setInterval(()=>{if(socket.readyState===1)socket.send('{"op":"ping"}');},18000);
  socket.onerror=()=>socket.close();
  socket.onclose=()=>{
    clearInterval(tick);
    clearInterval(ping);
    if(probe) process.exit(1);
    setTimeout(connect,5000);
  };
}
connect();
