import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const ctx={};
// Güncelleme kaydı dergi haftasını normalize eder; yardımcıyı da bağlama al.
const weekKeyHelper=html.slice(html.indexOf('function magNormalizeWeekKey('),html.indexOf('function magWeekBoundsForKey('));
vm.runInNewContext(weekKeyHelper+'\n'+html.slice(html.indexOf('function magAppendSectionUpdate('),html.indexOf('function magSectionImageEditor(')),ctx);
test('a dated update appends without rewriting the original article, note or images',()=>{
  const original={title:'Bitcoin',note:'Original scenario',images:['old.png'],updates:[]};
  const next=ctx.magAppendSectionUpdate(original,{id:'u1',title:'Level update',body:'What changed',images:['new.png']},'2026-12-03T12:00:00Z');
  assert.equal(next.note,'Original scenario');assert.deepEqual(next.images,['old.png']);
  assert.equal(next.updates[0].publishedAt,'2026-12-03T12:00:00.000Z');
  assert.equal(next.updates[0].body,'What changed');assert.equal(original.updates.length,0);
  const retry=ctx.magAppendSectionUpdate(next,{...next.updates[0],body:'Retry'},'2026-12-03T12:01:00Z');
  assert.equal(retry.updates.length,1,'retry cannot duplicate the same draft');
  assert.equal(retry.updates[0].publishedAt,next.updates[0].publishedAt,'retry preserves initial timestamp');
});
test('a dated update stores its assigned magazine week independently of the publish date',()=>{
  const original={title:'Bitcoin',note:'',images:[],updates:[]};
  const next=ctx.magAppendSectionUpdate(original,{id:'u1',body:'Yeni bilgi',images:[],weekKey:'2026-w50'},'2026-12-06T12:00:00Z');
  assert.equal(next.updates[0].weekKey,'2026-W50','açık hafta ataması normalize edilir');
  const retry=ctx.magAppendSectionUpdate(next,{...next.updates[0],body:'Düzeltme'},'2026-12-06T12:01:00Z');
  assert.equal(retry.updates[0].weekKey,'2026-W50','yeniden kayıt haftayı korur');
  assert.equal(retry.updates[0].publishedAt,next.updates[0].publishedAt);
});
test('empty updates and silent history truncation are forbidden',()=>{
  assert.throws(()=>ctx.magAppendSectionUpdate({}, {id:'x',body:'   ',images:[]}),/metin veya görsel/);
  assert.throws(()=>ctx.magAppendSectionUpdate({updates:Array.from({length:50},(_,i)=>({id:String(i)}))},{id:'new',body:'text'}),/50/);
});
test('image editor has an explicit focusable paste target and publication is acknowledged before rerender',()=>{
  assert.match(html,/className = 'mag-paste-target'/);
  assert.match(html,/Buraya tıkla, ardından Ctrl\+V/);
  assert.match(html,/Güncellemeyi yayınla/);
  assert.match(html,/Yayınlanmadı/);
});
