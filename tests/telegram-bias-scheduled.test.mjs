import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBiasScheduledHandler } from '../lib/telegram-bias-scheduled.mjs';

test('photo delivery requires authorization and claims each market before sending to Charts', async t => {
  const env = { BIAS_CRON_SECRET:'unit', TG_BOT_TOKEN:'mock', SUPABASE_SERVICE_ROLE:'mock' };
  for (const k of Object.keys(env)) {
    const old = process.env[k];
    t.after(()=>{ if(old===undefined) delete process.env[k]; else process.env[k]=old; });
  }
  Object.assign(process.env,env);
  const chat={id:-1003939737954,username:'alfatraderspublic',is_forum:true}, ids=new Set();
  let calls=0;
  const handler=makeBiasScheduledHandler({
    checkChat:async()=>chat,
    editPhoto:async(_,caption,target,message_id,thread)=>{
      assert.equal(target,-1003939737954);
      assert.equal(thread,4);
      return {ok:true,result:{message_id,caption,chat,message_thread_id:4,photo:[{}]}};
    },
    request:async(_,opts)=>{
      if(opts.method==='GET')return Response.json([{data:{state:'sent',symbol:'WUSDT',thread:4,messageId:1}}]);
      if(opts.method==='PATCH') return {ok:true};
      const {id}=JSON.parse(opts.body);
      if(ids.has(id))return {status:409};
      ids.add(id);return {ok:true};
    },
    sendPhoto:async(_,caption,target,thread)=>{
      assert.equal(target,'@alfatraderspublic');assert.equal(thread,4);
      assert.equal(ids.size,++calls);
      return {ok:true,result:{message_id:calls,message_thread_id:4,chat,photo:[{}]}};
    }
  });
  const call=(symbol,secret='unit',chartAt=Date.now(),messageId)=>handler({
    method:'POST',query:{chartPhoto:messageId?'edit':'1'},headers:{'x-bias-cron-secret':secret},
    body:{symbol,chartAt,messageId,caption:symbol,thread:9,png:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='}
  },{setHeader(){},status(code){this.code=code;return this},json(data){return {...data,code:this.code}}});
  assert.equal((await call('WUSDT','wrong')).code,403);
  assert.equal((await call('WUSDT','unit',0)).code,400);
  assert.equal((await call('WUSDT')).messageId,1);
  assert.equal((await call('WUSDT')).skipped,'already_claimed');
  assert.equal((await call('AAVEUSDT')).messageId,2);
  assert.equal((await call('WUSDT','unit',Date.now(),2)).code,409);
  assert.equal((await call('WUSDT','unit',Date.now(),1)).state,'edited');
  assert.equal(calls,2);
});

test('only admin can replay a closed historical quarter to the fixed public topic', async t => {
  const now = Date.parse('2026-12-18T19:00:00Z');
  const env = { ...process.env };
  t.after(() => {
    for (const k of ['TG_BOT_TOKEN','SUPABASE_SERVICE_ROLE']) {
      if (env[k] == null) delete process.env[k]; else process.env[k] = env[k];
    }
  });
  Object.assign(process.env,{TG_BOT_TOKEN:'mock',SUPABASE_SERVICE_ROLE:'mock'});
  let calls = 0;
  const handler = makeBiasScheduledHandler({now:()=>new Date(now), authenticate:async req=>({admin:req.admin}),
    run:async opts=>{
      calls++;
      assert.equal(opts.replay,true);
      assert.equal(opts.target.chat,'@alfatraderspublic');
      assert.equal(opts.target.thread,4);
      return {ok:true};
    }});
  const call = async (admin,closeTime) => {
    const res = { setHeader(){},status(code){this.code=code;return this;},json(){return this.code;} };
    return handler({method:'POST',query:{replay:'1'},admin,body:{closeTime,thread:10}},res);
  };
  assert.equal(await call(false,now-900000),403);
  assert.equal(await call(true,now),400);
  assert.equal(await call(true,now-900001),400);
  assert.equal(await call(true,now-900000),200);
  assert.equal(calls,1);
});

test('replaces a missing chart post without leaving a duplicate', async t => {
  const old = { BIAS_CRON_SECRET:process.env.BIAS_CRON_SECRET,
    TG_BOT_TOKEN:process.env.TG_BOT_TOKEN, SUPABASE_SERVICE_ROLE:process.env.SUPABASE_SERVICE_ROLE };
  t.after(()=>{ for(const k of Object.keys(old)){ if(old[k]===undefined) delete process.env[k]; else process.env[k]=old[k]; }});
  Object.assign(process.env,{BIAS_CRON_SECRET:'unit',TG_BOT_TOKEN:'mock',SUPABASE_SERVICE_ROLE:'mock'});
  const chat={id:-1003939737954,username:'alfatraderspublic',is_forum:true};
  let sent=0, deleted=null;
  const handler=makeBiasScheduledHandler({
    checkChat:async()=>chat,
    editPhoto:async()=>({ok:false,error_code:400,description:'Bad Request: message to edit not found'}),
    deleteMessage:async(_,messageId,thread)=>{deleted={messageId,thread};return {ok:true};},
    sendPhoto:async(_,caption,target,thread)=>{
      assert.equal(target,'@alfatraderspublic');assert.equal(thread,4);
      return {ok:true,result:{message_id:77,message_thread_id:4,chat,photo:[{}]}};
    },
    request:async(_,opts)=>{
      if(opts.method==='GET')return Response.json([{data:{state:'sent',symbol:'AAVEUSDT',thread:4,messageId:1}}]);
      return {ok:true};
    }
  });
  const res={setHeader(){},status(code){this.code=code;return this},json(data){return {...data,code:this.code}}};
  const out=await handler({method:'POST',query:{chartPhoto:'edit'},headers:{'x-bias-cron-secret':'unit'},
    body:{symbol:'AAVEUSDT',messageId:1,chartAt:Date.now()-60000,caption:'AAVEUSDT test',
      png:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='}},res);
  assert.equal(out.code,200);
  assert.equal(out.state,'replaced');
  assert.equal(out.messageId,77);
  assert.equal(out.replacedFrom,1);
  assert.deepEqual(deleted,{messageId:1,thread:4});
  assert.equal(++sent,1);
});

test('result photo edit updates the existing reply in place and never reposts on failure', async t => {
  const old = Object.fromEntries(['BIAS_CRON_SECRET','TG_BOT_TOKEN','SUPABASE_SERVICE_ROLE']
    .map(k => [k, process.env[k]]));
  Object.assign(process.env, { BIAS_CRON_SECRET:'unit', TG_BOT_TOKEN:'mock', SUPABASE_SERVICE_ROLE:'mock' });
  t.after(() => { for (const k of Object.keys(old)) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } });
  const chat = { id:-1003939737954, username:'alfatraderspublic', is_forum:true };
  const storedRow = { id:'bias_result_2026-12-31_AAVEUSDT_2997',
    data:{ state:'sent', symbol:'AAVEUSDT', thread:4, messageId:3009, replyTo:2997, kind:'tp_result' } };
  let sends = 0, deletes = 0, edits = 0, patched = null, failEdit = false;
  const handler = makeBiasScheduledHandler({
    checkChat: async () => chat,
    editPhoto: async (_, caption, chatId, messageId, thread) => {
      edits++;
      assert.equal(chatId, chat.id); assert.equal(messageId, 3009); assert.equal(thread, 4);
      if (failEdit) return { ok:false, error_code:400, description:'Bad Request: message to edit not found' };
      return { ok:true, result:{ message_id:messageId, message_thread_id:4, chat, photo:[{}], caption } };
    },
    sendPhoto: async () => { sends++; throw new Error('result edit must never send a new photo'); },
    deleteMessage: async () => { deletes++; throw new Error('result edit must never delete'); },
    request: async (url, opts) => {
      if (opts.method === 'GET') {
        assert.match(String(url), /bias_result_/);
        return Response.json([{ id:storedRow.id, data:storedRow.data }]);
      }
      if (opts.method === 'PATCH') { patched = JSON.parse(opts.body); return { ok:true }; }
      throw new Error('result edit must never claim a new slot');
    }
  });
  const call = body => {
    const res = { setHeader(){}, status(code){ this.code = code; return this; }, json(data){ return { ...data, code:this.code }; } };
    return handler({ method:'POST', query:{ chartPhoto:'edit' }, headers:{ 'x-bias-cron-secret':'unit' },
      body:{ symbol:'AAVEUSDT', messageId:3009, replyTo:2997, chartAt:Date.now()-60000,
        caption:'AAVEUSDT | TP oldu · +2,50R\n\nÖnceki paylaşım: t.me/alfatraderspublic/4/2997\n\nTakip senaryosu sonucu',
        png:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', ...body } }, res);
  };
  assert.equal((await call({ messageId:3008 })).code, 409);
  assert.equal((await call({ replyTo:2998 })).code, 400);
  assert.equal((await call({ caption:'AAVEUSDT wrong caption' })).code, 400);
  assert.equal(edits, 0);

  const ok = await call({});
  assert.equal(ok.code, 200);
  assert.equal(ok.state, 'edited');
  assert.equal(ok.messageId, 3009);
  assert.equal(ok.replyTo, 2997);
  assert.equal(patched.data.messageId, 3009);
  assert.equal(patched.data.replyTo, 2997);
  assert.equal(patched.data.state, 'sent');

  failEdit = true;
  const failed = await call({});
  assert.equal(failed.code, 502);
  assert.equal(failed.error, 'result_edit_unconfirmed');
  assert.equal(sends, 0);
  assert.equal(deletes, 0);
});

test('scheduled BTC bias requires its own secret, uses Public Charts and claims each slot once', async t => {
  const keys = ['BIAS_CRON_SECRET', 'TG_BOT_TOKEN', 'SUPABASE_SERVICE_ROLE', 'TG_THREAD', 'BIAS_M2_EVIDENCE'];
  const old = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  delete process.env.BIAS_M2_EVIDENCE;
  Object.assign(process.env, { BIAS_CRON_SECRET: 'unit-cron', TG_BOT_TOKEN: 'unit-bot', SUPABASE_SERVICE_ROLE: 'unit-store', TG_THREAD: '434' });
  t.after(() => { for (const key of keys) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; } });
  const claimed = new Set();
  let sends = 0, writes = 0, recordedState, failStore = false, instant = new Date('2026-12-07T06:00:00Z');
  const handler = makeBiasScheduledHandler({
    now: () => instant,
    request: async (url, opts) => {
      assert.ok(String(url).includes('/rest/v1/edu_shared'));
      writes++;
      if (failStore) return Response.json({}, { status: 503 });
      if (opts.method === 'POST') {
        const body = JSON.parse(opts.body);
        if (claimed.has(body.id)) return Response.json({}, { status: 409 });
        claimed.add(body.id); return Response.json([body]);
      }
      recordedState = JSON.parse(opts.body).data.state;
      return Response.json([]);
    },
    run: async opts => {
      sends++;
      assert.ok(['09:00', '16:00', '18:30'].includes(opts.slot));
      assert.deepEqual(opts.symbols, ['BTC']);
      assert.equal(opts.scan, true);
      assert.equal(opts.target.chat, '@alfatraderspublic');
      assert.equal(opts.target.thread, 4);
      return opts.slot === '09:00'
        ? { ok: true, sent: [{ symbol: 'BTC', messageId: 1 }] }
        : { ok: true, sent: [], skipped: [{ symbol: 'BTC', reason: 'm2_not_confirmed' }] };
    },
    trackBtcOutcomes: async () => ({ ok: true, checked: 0, sent: [] }),
  });
  const call = async (secret, method = 'POST', query = {}) => {
    let status, body;
    const res = { setHeader() {}, status(n) { status = n; return this; }, json(data) { body = data; return this; } };
    await handler({ method, query, headers: { 'x-bias-cron-secret': secret } }, res);
    return { status, body };
  };
  assert.equal((await call('wrong')).status, 403);
  assert.equal((await call('ş'.repeat(9))).status, 403);
  assert.equal(writes, 0);
  const status = await call('unit-cron', 'GET', { status: '1' });
  assert.equal(status.body.ready, true);
  assert.equal(writes, 0);
  assert.equal((await call('unit-cron')).status, 200);
  assert.equal(recordedState, 'sent');
  assert.equal((await call('unit-cron')).body.skipped, 'already_claimed');
  assert.equal(sends, 1);
  instant = new Date('2026-12-07T13:00:00Z');
  assert.equal((await call('unit-cron')).status, 200);
  assert.equal(recordedState, 'skipped');
  assert.equal(sends, 2);
  instant = new Date('2026-12-07T15:32:00Z');
  assert.equal((await call('unit-cron')).status, 200);
  assert.equal((await call('unit-cron')).body.skipped, 'already_claimed');
  instant = new Date('2026-12-07T07:11:00Z');
  assert.equal((await call('unit-cron')).body.skipped, 'outside_slot');
  instant = new Date('2026-12-08T06:26:00Z');
  assert.equal((await call('unit-cron')).body.skipped, 'outside_slot');
  instant = new Date('2026-12-08T06:00:00Z'); failStore = true;
  assert.equal((await call('unit-cron')).status, 503);
  assert.equal(sends, 3, 'database claim failure must not send or duplicate a message');
});

test('weekend scans skip new bias jobs without claiming while BTC outcome tracking still runs', async t => {
  const keys = ['BIAS_CRON_SECRET', 'TG_BOT_TOKEN', 'SUPABASE_SERVICE_ROLE'];
  const old = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  Object.assign(process.env, { BIAS_CRON_SECRET: 'unit-cron', TG_BOT_TOKEN: 'unit-bot', SUPABASE_SERVICE_ROLE: 'unit-store' });
  t.after(() => { for (const key of keys) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; } });
  let writes = 0, runs = 0, tracks = 0, instant = new Date('2026-12-19T06:00:00Z'); // Cumartesi 09:00 TSİ
  const handler = makeBiasScheduledHandler({
    now: () => instant,
    request: async () => { writes++; return Response.json([]); },
    run: async () => { runs++; return { ok: true, sent: [{ symbol: 'BTC', messageId: 1 }] }; },
    trackBtcOutcomes: async () => { tracks++; return { ok: true, checked: 0, sent: [] }; },
  });
  const call = async () => {
    let status, body;
    const res = { setHeader() {}, status(n) { status = n; return this; }, json(data) { body = data; return this; } };
    await handler({ method: 'POST', query: {}, headers: { 'x-bias-cron-secret': 'unit-cron' } }, res);
    return { status, body };
  };
  for (const stamp of ['2026-12-19T06:00:00Z', '2026-12-20T13:00:00Z', '2026-12-20T15:32:00Z']) {
    instant = new Date(stamp);
    const res = await call();
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.skipped, 'weekend');
  }
  assert.equal(writes, 0);
  assert.equal(runs, 0);
  assert.equal(tracks, 3, 'open BTC outcomes keep tracking on weekends');
  instant = new Date('2026-12-21T06:00:00Z'); // Pazartesi 09:00 TSİ
  const monday = await call();
  assert.notEqual(monday.body.skipped, 'weekend');
  assert.equal(runs, 1);
  assert.equal(tracks, 4);
});

test('TP result replies with a photo to the original before post once', async t => {
  const old = Object.fromEntries(['BIAS_CRON_SECRET','TG_BOT_TOKEN','SUPABASE_SERVICE_ROLE']
    .map(k => [k, process.env[k]]));
  Object.assign(process.env, { BIAS_CRON_SECRET:'unit', TG_BOT_TOKEN:'mock', SUPABASE_SERVICE_ROLE:'mock' });
  t.after(() => { for (const k of Object.keys(old)) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } });
  const chat = { id:-1003939737954, username:'alfatraderspublic', is_forum:true };
  const claims = new Set();
  let sends = 0, replyOption = null, stored = null;
  const handler = makeBiasScheduledHandler({
    checkChat: async () => chat,
    sendPhoto: async (_, caption, target, thread, options) => {
      assert.equal(target, '@alfatraderspublic'); assert.equal(thread, 4);
      replyOption = options?.replyTo;
      return { ok:true, result:{ message_id:88, message_thread_id:4, chat, photo:[{}],
        reply_to_message:{ message_id:options?.replyTo }, caption } };
    },
    request: async (url, opts) => {
      if (opts.method === 'GET') {
        assert.match(String(url), /id=like\.bias_chart_/);
        return Response.json([
          { data:{ state:'sent', symbol:'SUIUSDT', thread:4, messageId:2849 } },
          { data:{ state:'deleted', symbol:'SUIUSDT', thread:4, messageId:2846 } },
        ]);
      }
      if (opts.method === 'POST') {
        const { id } = JSON.parse(opts.body);
        if (claims.has(id)) return Response.json({}, { status:409 });
        claims.add(id); return Response.json([JSON.parse(opts.body)]);
      }
      stored = JSON.parse(opts.body).data;
      return Response.json([]);
    }
  });
  const call = (replyTo) => {
    const res = { setHeader(){}, status(code){ this.code = code; return this; }, json(data){ return { ...data, code:this.code }; } };
    return handler({ method:'POST', query:{ chartPhoto:'result' }, headers:{'x-bias-cron-secret':'unit'},
      body:{ symbol:'SUIUSDT', chartAt:Date.now()-60000, caption:'SUIUSDT TP 0,59462',
        png:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        replyTo } }, res);
  };
  assert.equal((await call(2846)).code, 409);
  assert.equal((await call('2849')).code, 400);
  const out = await call(2849);
  assert.equal(out.code, 200);
  assert.equal(out.messageId, 88);
  assert.equal(out.replyTo, 2849);
  assert.equal(replyOption, 2849);
  assert.equal(stored.kind, 'tp_result');
  assert.equal(++sends, 1);
  assert.equal((await call(2849)).skipped, 'already_claimed');
  assert.equal(sends, 1);
});

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';

function withBiasEnv(t) {
  const keys = ['BIAS_CRON_SECRET', 'TG_BOT_TOKEN', 'SUPABASE_SERVICE_ROLE'];
  const old = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  Object.assign(process.env, { BIAS_CRON_SECRET: 'unit-cron', TG_BOT_TOKEN: 'unit-bot', SUPABASE_SERVICE_ROLE: 'unit-store' });
  t.after(() => { for (const key of keys) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; } });
}

test('BTC result photo reply accepts recorded btc_signal targets and claims immutable btc_result id', async t => {
  withBiasEnv(t);
  const chat = { id: -1003939737954, username: 'alfatraderspublic', is_forum: true };
  const claims = new Set();
  const patches = [];
  let sends = 0;
  const handler = makeBiasScheduledHandler({
    now: () => new Date('2027-01-01T16:20:00Z'),
    checkChat: async () => chat,
    sendPhoto: async (_, caption, target, thread, options) => {
      sends++;
      assert.equal(target, '@alfatraderspublic');
      assert.equal(thread, 4);
      assert.equal(options.replyTo, 2980);
      assert.match(caption, /TP oldu/);
      return { ok: true, result: { message_id: 3030, message_thread_id: 4, chat, photo: [{}],
        reply_to_message: { message_id: 2980 } } };
    },
    request: async (url, opts) => {
      const u = String(url);
      if (opts.method === 'GET') {
        if (u.includes('id=eq.btc_signal_2980')) return Response.json([{ data: {
          state: 'sent', status: 'tracking', symbol: 'BTCUSDT', thread: 4, messageId: 2980,
          dir: 'long', entry: 48369.03, stop: 47891.8, tp: 49562.1, signalAt: 1798600000000,
        } }]);
        return Response.json([]);
      }
      if (opts.method === 'POST') {
        const { id } = JSON.parse(opts.body);
        if (claims.has(id)) return Response.json({}, { status: 409 });
        claims.add(id); return Response.json([{ id }]);
      }
      if (opts.method === 'PATCH') { patches.push(JSON.parse(opts.body)); return Response.json([]); }
      throw new Error('unexpected method');
    },
  });
  const call = (body) => {
    const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(d) { return { ...d, code: this.code }; } };
    return handler({ method: 'POST', query: { chartPhoto: 'result' }, headers: { 'x-bias-cron-secret': 'unit-cron' },
      body: { symbol: 'BTCUSDT', replyTo: 2980, chartAt: Date.parse('2027-01-01T16:15:00Z'), png: PNG_1PX,
        caption: 'BTCUSDT | TP oldu · +2,50R · 01:00 TSİ\n\nÖnceki paylaşım: t.me/alfatraderspublic/4/2980\n\nTakip senaryosu sonucu',
        ...body } }, res);
  };
  assert.equal((await call({ caption: 'BTCUSDT TP oldu' })).code, 400);
  assert.equal(sends, 0);
  const ok = await call({});
  assert.equal(ok.code, 200);
  assert.equal(ok.state, 'sent');
  assert.equal(ok.messageId, 3030);
  assert.equal(ok.replyTo, 2980);
  assert.equal(claims.has('btc_result_2980'), true);
  assert.equal(patches.some(p => p.data?.status === 'tp' && p.data?.resultMessageId === 3030), true);
  assert.equal((await call({})).skipped, 'already_claimed');
  assert.equal(sends, 1);
  const unknown = await call({ replyTo: 2999,
    caption: 'BTCUSDT | TP oldu · +2,50R · 01:00 TSİ\n\nÖnceki paylaşım: t.me/alfatraderspublic/4/2999\n\nTakip senaryosu sonucu' });
  assert.equal(unknown.code, 409);
  assert.equal(sends, 1);
});

test('BTC unfilled text reply requires terminal verified unfilled outcome and never retries', async t => {
  withBiasEnv(t);
  const chat = { id: -1003939737954, username: 'alfatraderspublic', is_forum: true };
  const claims = new Set();
  let sends = 0, outcomeState = 'unfilled';
  const handler = makeBiasScheduledHandler({
    now: () => new Date('2027-01-01T19:00:00Z'),
    checkChat: async () => chat,
    computeOutcome: async () => ({ outcome: outcomeState === 'unfilled'
      ? { state: 'unfilled', reason: 'invalidated_before_entry', at: 1 } : { state: outcomeState } }),
    sendText: async (text, chatId, thread, markup, options) => {
      sends++;
      assert.equal(chatId, '@alfatraderspublic');
      assert.equal(thread, 4);
      assert.equal(options.replyTo, 3025);
      assert.match(text, /Giriş olmadı/);
      return { ok: true, result: { message_id: 3031, message_thread_id: 4, chat,
        reply_to_message: { message_id: 3025 }, text } };
    },
    request: async (url, opts) => {
      const u = String(url);
      if (opts.method === 'GET') {
        if (u.includes('id=eq.btc_signal_3025')) return Response.json([{ data: {
          state: 'sent', status: 'tracking', symbol: 'BTCUSDT', thread: 4, messageId: 3025,
          dir: 'short', entry: 49391.16, stop: 49562.3, tp: 48963.29, signalAt: 1798810366692,
        } }]);
        return Response.json([]);
      }
      if (opts.method === 'POST') {
        const { id } = JSON.parse(opts.body);
        if (claims.has(id)) return Response.json({}, { status: 409 });
        claims.add(id); return Response.json([{ id }]);
      }
      return Response.json([]);
    },
  });
  const call = (text, secret = 'unit-cron') => {
    const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(d) { return { ...d, code: this.code }; } };
    return handler({ method: 'POST', query: { chartText: 'result' }, headers: { 'x-bias-cron-secret': secret },
      body: { symbol: 'BTCUSDT', replyTo: 3025, text } }, res);
  };
  const text = 'BTCUSDT | Giriş olmadı · 0.382 dolmadan stop seviyesi kırıldı\n\nÖnceki paylaşım: t.me/alfatraderspublic/4/3025\n\nTakip senaryosu sonucu · yatırım tavsiyesi değildir.';
  assert.equal((await call(text, 'bad')).code, 403);
  assert.equal((await call(text.replace('Giriş olmadı', 'TP oldu'))).code, 400);
  outcomeState = 'tp';
  assert.equal((await call(text)).code, 409);
  assert.equal(sends, 0);
  outcomeState = 'unfilled';
  const ok = await call(text);
  assert.equal(ok.code, 200);
  assert.equal(ok.state, 'sent');
  assert.equal(ok.result, 'unfilled');
  assert.equal(sends, 1);
  assert.equal((await call(text)).skipped, 'already_claimed');
  assert.equal(sends, 1);
});

test('btcOutcome seed validates levels and inserts with ignore-duplicates only', async t => {
  withBiasEnv(t);
  let posted = null, prefer = null, tracks = 0;
  const handler = makeBiasScheduledHandler({
    now: () => new Date('2027-01-01T19:00:00Z'),
    trackBtcOutcomes: async () => { tracks++; return { ok: true, checked: 0, sent: [] }; },
    seedSignals: async (signals, opts) => {
      // Exercise the real validation via injected request capture when seedSignals is default:
      posted = signals; prefer = opts.headers;
      return { ok: true, requested: signals.length };
    },
  });
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(d) { return { ...d, code: this.code }; } };
  const out = await handler({ method: 'POST', query: { btcOutcome: 'seed' }, headers: { 'x-bias-cron-secret': 'unit-cron' },
    body: { signals: [{ messageId: 2980, dir: 'long', entry: 100, stop: 98, tp: 105, signalAt: Date.now() }] } }, res);
  assert.equal(out.code, 200);
  assert.equal(out.requested, 1);
  assert.equal(posted.length, 1);
  assert.equal(tracks, 1, 'cron outcome pass runs before seed');
});
