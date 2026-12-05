import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMentorResults,hasPairPrefix,mentorCoin} from '../assets/mentor-feed-model.mjs';
import {saveMentorResult,sealTrade,openTrade,importMentorHistory,resultRecords} from '../lib/mentorship-trades.mjs';
test('GBPAUD explicit loss with the confirmed loss phrase is ingested from a photo reply',()=>{
  const text='gbpaud üzdü üzdü -1r';
  assert.deepEqual(parseMentorResults(text),[{coin:'GBPAUD',r:-1}]);
  assert.equal(hasPairPrefix(text),true);
  assert.equal(mentorCoin('GBPAUD short'),'GBPAUD');
  const from={id:process.env.TG_MENTOR_TRADE_AUTHOR_ID || 'synthetic-author',username:'traderahmetd'};
  const records=resultRecords({message_id:102,text,date:1795176000,message_thread_id:6,
    chat:{id:'synthetic-chat',username:'alfakasim',type:'supergroup'},from,
    reply_to_message:{message_id:101,caption:'GBPAUD',from,photo:[{file_id:'synthetic-before'}]}});
  assert.equal(records.length,1);
  assert.equal(records[0].r,-1);
  assert.equal(records[0].needsReview,false);
  assert.equal(records[0].photoId,'synthetic-before');
  for(const value of ['GBPAUD üzdü üzdü','GBPAUD üzdü üzdü +1R','GBPAUD belki -1R','GBPAUD hedef -1R']){
    assert.deepEqual(parseMentorResults(value),[],value);
  }
});
test('explicit negative R remains a stop result with a decoration or exact stop annotation',()=>{
  for(const text of ['❌ BTC -1R','🛑 GOLD -1R STOP','BTC -1R stop olduk','BTC -1R SL']){
    assert.equal(parseMentorResults(text).length,1,text);
    assert.equal(parseMentorResults(text)[0].r,-1);
  }
  for(const text of ['BTC stop','BTC -1R hedef','BTC -1R stop bölgesi','BTC +2R STOP','BTC -1R stop olmadık']){
    assert.deepEqual(parseMentorResults(text),[],text+' must not invent a realised loss');
  }
});
for(const ownPhoto of [true,false])test('verified history preserves '+(ownPhoto?'before/after bytes':'text results replying to a photo'),async t=>{
  const previous=process.env.SUPABASE_SERVICE_ROLE;process.env.SUPABASE_SERVICE_ROLE='unit-only-secret';
  t.after(()=>{if(previous===undefined)delete process.env.SUPABASE_SERVICE_ROLE;else process.env.SUPABASE_SERVICE_ROLE=previous;});
  const rows=new Map();
  const widget=(id,text,reply,name)=>`<div data-post="alfakasim/${id}"><a class="tgme_widget_message_author_name" href="https://t.me/traderahmetd">Author</a><div class="tgme_widget_message_text js-message_text">${text}</div><a class="tgme_widget_message_reply x" href="https://t.me/alfakasim/${reply}"></a><a class="tgme_widget_message_photo_wrap x" style="background-image:url('https://cdn4.telesco.pe/file/${name}.jpg')"></a><time datetime="2026-11-20T12:00:00Z"></time></div>`;
  t.mock.method(globalThis,'fetch',async(url,init={})=>{
    const u=new URL(url);
    if(u.hostname==='t.me'){
      let html=u.pathname.endsWith('/102')?widget(102,'BTC -1R',101,'fixture_after'):widget(101,'BTC short',6,'fixture_before');
      if(!ownPhoto && u.pathname.endsWith('/102'))html=html.replace(/<a class="tgme_widget_message_photo_wrap[^>]*><\/a>/,'');
      return new Response(html);
    }
    if(u.hostname==='cdn4.telesco.pe')return new Response(new Uint8Array([255,216,255,224,1,2]),{headers:{'Content-Type':'image/jpeg'}});
    assert.equal(u.pathname,'/rest/v1/edu_shared');
    const filter=u.searchParams.get('id'),id=filter?.replace(/^eq\./,'');
    if(!init.method||init.method==='GET')return Response.json(filter?.startsWith('like.')?[...rows.values()].filter(r=>r.id.startsWith(filter.slice(5).replace('*',''))):rows.has(id)?[rows.get(id)]:[]);
    const payload=JSON.parse(init.body),next={...(rows.get(id)||{}),...payload};rows.set(id||payload.id,next);return Response.json([next]);
  });
  const imported=await importMentorHistory(102);
  assert.equal(imported.count,1);assert.equal(imported.images,ownPhoto?2:1);
  const raw=[...rows.values()].find(r=>r.id.startsWith('mentortrade_'));
  const record=openTrade(raw.id,raw.data);
  assert.equal(record.images.length,ownPhoto?2:1);assert.equal(record.needsReview,false);
  assert.equal(record.r,-1);assert.equal(record.photoId,'','archive bytes must not manufacture a Telegram file id');
});
test('a media/pairing correction with identical text and version is not discarded as duplicate',async t=>{
  const previous=process.env.SUPABASE_SERVICE_ROLE;process.env.SUPABASE_SERVICE_ROLE='unit-only-secret';
  t.after(()=>{if(previous===undefined)delete process.env.SUPABASE_SERVICE_ROLE;else process.env.SUPABASE_SERVICE_ROLE=previous;});
  const id='mentortrade_'+'a'.repeat(64),meta=id.replace('mentortrade_','mentormeta_');
  const record={id,coin:'BTC',r:-1,category:'result',rootId:10,messageId:12,date:100,version:100,text:'BTC -1R',photoId:'old-after',originalPhotoId:'',needsReview:true,singleResult:true};
  const rows=new Map([[id,{id,data:sealTrade(id,record),updated_at:'2026-12-01T00:00:00Z'}],
    [meta,{id:meta,data:sealTrade(meta,{...record,photoId:undefined,imageCount:1,hasImage:true}),updated_at:'2026-12-01T00:00:00Z'}]]);
  t.mock.method(globalThis,'fetch',async(url,init={})=>{
    const u=new URL(url),key=u.searchParams.get('id')?.replace(/^eq\./,'');
    if(!init.method||init.method==='GET')return Response.json(rows.has(key)?[rows.get(key)]:[]);
    const payload=JSON.parse(init.body),next={...(rows.get(key)||{}),...payload};rows.set(key||payload.id,next);return Response.json([next]);
  });
  const changed={...record,photoId:'fixed-after',originalPhotoId:'before',needsReview:false};
  assert.equal(await saveMentorResult(changed),'saved');
  assert.equal(openTrade(id,rows.get(id).data).photoId,'fixed-after');
  assert.equal(openTrade(meta,rows.get(meta).data).imageCount,2);
  assert.equal(await saveMentorResult(changed),'duplicate','unchanged deliveries remain idempotent');
});
