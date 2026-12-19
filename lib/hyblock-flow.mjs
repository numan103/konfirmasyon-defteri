export const interval=900000;
export const topics=['orderbook.50.BTCUSDT','allLiquidation.BTCUSDT'];

export function validFlow(v) {
  return Number.isSafeInteger(v?.time) && v.time%900===0 &&
    Number.isFinite(v.book) && ['longLiq','shortLiq'].every(k=>Number.isFinite(v[k]) && v[k]>=0);
}

// A session starts fresh on every reconnect. Only uninterrupted, closed quarters count.
export function flowSession() {
  let book,latest=0,subscribed=false,first=Infinity;
  const buckets=new Map();
  const start=t=>Math.floor(t/interval)*interval;
  function bucket(t) {
    const key=start(t);
    if (!buckets.has(key)) buckets.set(key,{time:key/1000,longLiq:0,shortLiq:0,sum:0,count:0});
    return buckets.get(key);
  }
  return {
    receive(msg,now) {
      if(msg.op==='subscribe'){
        if(!msg.success) throw Error('subscription rejected');
        subscribed=true;
      }
      if(msg.topic===topics[0]){
        if(msg.type==='snapshot') book={b:new Map(),a:new Map()};
        if(!book) return;
        if(Math.abs(now-msg.ts)>5000) throw Error('late book');
        latest=msg.ts;
        for(const side of ['a','b']) for(const [p,q] of msg.data[side]){
          if(+q===0) book[side].delete(p);
          else book[side].set(p,+q);
        }
      }
      if(msg.topic===topics[1]) for(const event of msg.data){
        if(!['Buy','Sell'].includes(event.S)||!(+event.v>0)||Math.abs(now-event.T)>8000||!Number.isFinite(+event.T))
          throw Error('invalid liquidation');
        // Bybit S is the liquidated position side, v is BTC for BTCUSDT.
        bucket(+event.T)[event.S==='Buy'?'longLiq':'shortLiq']+=+event.v;
      }
    },
    sample(now) {
      if(!book||!subscribed) return;
      if(now-latest>5000||!book.b.size||!book.a.size) throw Error('stale book');
      if(first===Infinity) first=start(now)+interval;
      const b=bucket(now);
      b.sum+=[...book.b.values()].reduce((s,v)=>s+v,0)-[...book.a.values()].reduce((s,v)=>s+v,0);
      b.count++;
      for(const [t,v] of buckets) if(now>=t+interval+10000){
        buckets.delete(t);
        if(t>=first && v.count>=895){
          const {time,longLiq,shortLiq}=v;
          const row={time,longLiq,shortLiq,book:v.sum/v.count};
          if(validFlow(row)) return row;
        }
      }
    }
  };
}
