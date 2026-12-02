import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync('index.html','utf8');
function fixture(siteFetch) {
  const timers=[], notices=[], blocks=[];
  const data={positions:[],sells:[{id:'sale-test'}]};
  const ctx=vm.createContext({ap2Data:data,ap2CanEdit:()=>true,confirm:()=>true,
    ap2PreserveRecovery:()=>true,ap2Restoring:false,ap2Revision:'rev',
    ap2CloudReady:true,ap2SyncBlocked:false,ap2Dirty:false,
    AbortController,setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout(){},
    siteFetch,ap2Status(){},ap2BlockSync(message){blocks.push(message);ctx.ap2SyncBlocked=true;},
    ap2SafetyControls(){},ap2ReloadServerSafely:async()=>{},stratToast(){},
    renderAlfaPortfoy2(){}});
  vm.runInContext(html.slice(html.indexOf('async function ap2ReopenSale('),html.indexOf('function ap2OpenSell(')),ctx);
  ctx.ap2ReopenNotice=(id,text,busy)=>notices.push({id,text,busy});
  return {ctx,timers,notices,blocks,data};
}
test('stalled reopen/auth lookup is bounded, visibly reported and never removes a local sale',async()=>{
  let signal;
  const f=fixture((url,opts)=>{signal=opts.signal;return new Promise(()=>{});});
  const pending=f.ctx.ap2ReopenSale('sale-test');
  await Promise.resolve();
  assert.equal(f.notices[0]?.busy,true,'confirmation must immediately show progress');
  assert.equal(f.timers.length,1,'reopen must have an operation deadline');
  f.timers[0](); await pending;
  assert.equal(signal.aborted,true); assert.equal(f.ctx.ap2Restoring,false);
  assert.equal(f.data.sells.length,1); assert.equal(f.blocks.length,1);
  assert.match(f.notices.at(-1).text,/doğrulanamadı/);
  assert.equal(f.notices.at(-1).busy,false);
});
test('reopen shows a useful server rejection instead of an indefinite silent wait',async()=>{
  const f=fixture(async()=>({ok:false,status:422,json:async()=>({error:'portfolio_safety_blocked',reason:'portfolio_reopen_side_ambiguous'})}));
  await f.ctx.ap2ReopenSale('sale-test');
  assert.equal(f.data.sells.length,1);
  assert.match(f.notices.at(-1)?.text||'',/yönü.*doğrulanamadı/);
  assert.equal(f.ctx.ap2Restoring,false);
});
test('a committed write followed by failed reload cannot leave a permanent busy indicator',async()=>{
  const f=fixture(async()=>({ok:true,json:async()=>({revision:'new',backedUp:true,versionId:3})}));
  f.ctx.ap2ReloadServerSafely=async()=>{f.ctx.ap2CloudReady=false;};
  await f.ctx.ap2ReopenSale('sale-test');
  assert.equal(f.notices.at(-1).busy,false);
  assert.match(f.notices.at(-1).text,/onayladı.*yüklenemedi/);
});
