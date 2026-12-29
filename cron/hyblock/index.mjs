import { DurableObject } from 'cloudflare:workers';
import { flowSession,topics } from '../../lib/hyblock-flow.mjs';
import { hyblockArchiveSlot, hyblockFlowWindow, hyblockReportRetrySlot } from '../../lib/hyblock-flow-window.mjs';

const url='https://alfa-trader.com/api/ai?hyblock=1';

export class BybitStream extends DurableObject {
  async alarm() { await this.ensure(); }

  async health() {
    await this.ensure();
    return {connected:!!this.socket,subscribed:!!this.ready,lastBook:this.lastBook,
      archived:await this.ctx.storage.get('archived')};
  }
  async ensure() {
    if (!hyblockFlowWindow(Date.now())) {
      if (this.socket) {
        const socket = this.socket;
        this.socket = null;
        this.ready = false;
        clearInterval(this.timer);
        try { socket.close(); } catch {}
      }
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(Date.now()+60000);
    if(this.socket || this.opening) return;
    this.opening=true;
    try {
      const response=await fetch('https://stream.bybit.com/v5/public/linear',{
        headers:{Upgrade:'websocket'},redirect:'manual'
      });
      const ws=response.webSocket;
      if(!ws)throw Error(`Bybit ${response.status}`);
      this.socket=ws;
      const session=flowSession();
      let ack=false,book=false,ticks=0;
      const close=()=>{
        if(this.socket!==ws)return;
        this.socket=null;
        this.ready=false;
        clearInterval(timer);
        try {ws.close();} catch {}
        this.ctx.waitUntil(hyblockFlowWindow(Date.now())
          ? this.ctx.storage.setAlarm(Date.now()+5000)
          : this.ctx.storage.deleteAlarm());
      };
      const timer=setInterval(()=>{
        try {
          if (!hyblockFlowWindow(Date.now())) return close();
          if(++ticks>15 && !(book&&ack))return close();
          if(ticks%18===0)ws.send('{"op":"ping"}');
          const row=session.sample(Date.now());
          if(row)this.ctx.waitUntil(this.archive(row));
        } catch {close();}
      },1000);
      this.timer=timer;
      ws.addEventListener('close',close);
      ws.addEventListener('error',close);
      ws.addEventListener('message',event=>{
        try {
          const msg=JSON.parse(event.data);
          session.receive(msg,Date.now());
          if(msg.op==='subscribe')ack=true;
          if(msg.topic===topics[0]){
            this.lastBook=msg.ts;
            if(msg.type==='snapshot')book=true;
          }
          this.ready=ack&&book;
        } catch {close();}
      });
      ws.accept();
      ws.send(JSON.stringify({op:'subscribe',args:topics}));
    } finally {this.opening=false;}
  }

  async archive(row) {
    const response=await fetch(url+'&flow=1',{method:'POST',redirect:'manual',
      headers:{'Content-Type':'application/json','x-flow-secret':this.env.HYBLOCK_FLOW_SECRET},
      body:JSON.stringify(row),signal:AbortSignal.timeout(12000)});
    if(!response.ok||!(await response.json()).archived)throw Error(`Flow archive ${response.status}`);
    await this.ctx.storage.put('archived',row.time);
    console.log('Bybit quarter archived',row.time);
  }
}

export default {
  async fetch(request,env) {
    if(request.method!=='POST'||!env.HYBLOCK_FLOW_SECRET||
      request.headers.get('x-flow-secret')!==env.HYBLOCK_FLOW_SECRET)return new Response(null,{status:403});
    return Response.json(await env.FLOW.getByName('BTCUSDT').health());
  },
  async scheduled(event, env, ctx) {
    if (!env.HYBLOCK_CRON_SECRET || Date.now()-event.scheduledTime>600000) return;
    if (hyblockFlowWindow(event.scheduledTime))
      ctx.waitUntil(env.FLOW.getByName('BTCUSDT').ensure());
    if (!hyblockArchiveSlot(event.scheduledTime) && !hyblockReportRetrySlot(event.scheduledTime)) return;
    const response=await fetch(url,{
      method:'POST',redirect:'manual',headers:{'x-hyblock-secret':env.HYBLOCK_CRON_SECRET},
      signal:AbortSignal.timeout(100000)
    });
    const result=await response.json().catch(()=>({}));
    if (!response.ok || !result.ok) {
      const delErr=Array.isArray(result.deliveries)?result.deliveries.filter(d=>d.error).map(d=>`${d.thread}:${d.error}`).join(','):'';
      throw Error(`Hyblock ${response.status} ${result.stage||''} ${result.metric||''}${result.detail?` (${result.detail})`:''}${delErr?` [${delErr}]`:''}`.trim());
    }
    if (result.deliveries) console.log('Hyblock reports',result.deliveries);
  }
};
