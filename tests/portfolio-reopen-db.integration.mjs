// Isolated PostgreSQL (PGlite), synthetic documents only. No network/database credentials.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const { PGlite } = await import(pathToFileURL(process.env.ALFA_PGLITE));
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
  create role supabase_admin;
  create table public.edu_shared(id text primary key,data jsonb,updated_at timestamptz default now());`);
await db.exec(fs.readFileSync('supabase/site/009_portfolio_versions.sql','utf8'));
await db.exec(fs.readFileSync('supabase/site/019_portfolio_reopen.sql','utf8'));
await db.exec(fs.readFileSync('supabase/site/019_portfolio_reopen.sql','utf8')); // idempotent install
const sale = {id:'sale-test',posId:'closed-test',symbol:'ETH',type:'kripto',qty:0.14619883,cost:1710,price:1873,
  profit:-23.83040929,posDate:'2026-11-01'};
const baseline = {v:2,positions:[],sells:[sale],ideas:[],history:[{d:'2026-11-01',v:1000}],cash:976.17,startBalance:1000};
const actor='11111111-1111-4111-8111-111111111111';
async function seed(data) {
  await db.exec(`select set_config('alfa.portfolio_action','restore',false);`);
  const exists=(await db.query(`select id from edu_shared where id='alfa_portfoy_public'`)).rows.length;
  await db.query(exists ? `update edu_shared set data=$1 where id='alfa_portfoy_public'` :
    `insert into edu_shared(id,data) values('alfa_portfoy_public',$1)`,[data]);
  return (await db.query(`select updated_at::text as revision from edu_shared`)).rows[0].revision;
}
async function reopen(revision,id='sale-test') {
  return (await db.query(`select portfolio_reopen($1,$2,$3) as result`,[revision,id,actor])).rows[0].result;
}
async function document() { return (await db.query('select data from edu_shared')).rows[0].data; }
try {
  const revision=await seed(baseline);
  await db.exec('set role service_role');
  const result=await reopen(revision);
  await db.exec('reset role');
  assert.equal(result.backedUp,true); assert.ok(result.versionId);
  let data=await document(); assert.equal(data.sells.length,0); assert.equal(data.positions.length,1);
  assert.equal(data.positions[0].side,'SHORT'); assert.equal(data.positions[0].qty,sale.qty);
  assert.equal(data.cash,750); assert.deepEqual(data.history,baseline.history);
  await assert.rejects(reopen(revision),/portfolio_conflict/);
  await assert.rejects(reopen(result.revision),/portfolio_sale_missing/);
  assert.equal((await db.query(`select count(*)::int as n from portfolio_versions where action='reopen_position'`)).rows[0].n,1);

  const leveraged={...sale,qty:2,cost:100,price:110,profit:20,side:'LONG',leverage:10,
    positionSnapshot:{id:'closed-test',symbol:'ETH',type:'kripto',side:'LONG',qty:2,cost:100,price:110,leverage:10,stopRegion:'90–95'}};
  await reopen(await seed({...baseline,sells:[leveraged]}));
  data=await document(); assert.equal(data.cash,980); assert.equal(data.positions[0].leverage,10);
  assert.equal(data.positions[0].stopRegion,'90–95');
  await reopen(await seed({...baseline,positions:[{...leveraged.positionSnapshot,qty:1}],sells:[leveraged]}));
  data=await document(); assert.equal(data.positions[0].qty,3); assert.equal(data.cash,970);

  for (const invalid of [
    {...sale,cost:null}, {...sale,profit:1}, {...sale,qty:-1},
    {...sale,price:1710,profit:0},
  ]) {
    const rev=await seed({...baseline,sells:[invalid]});
    const before=await document();
    await assert.rejects(reopen(rev));
    assert.deepEqual(await document(),before);
  }
  const rev=await seed({...baseline,positions:[{id:sale.posId,symbol:'BTC',qty:1,cost:100}],sells:[sale]});
  await assert.rejects(reopen(rev),/portfolio_reopen_position_conflict/);
  await db.exec(`set role anon`);
  await assert.rejects(reopen(rev),/permission denied/);
  await db.exec(`reset role`);
  await db.exec(`select set_config('alfa.portfolio_action','save',false)`);
  await assert.rejects(db.query(`update edu_shared set data=jsonb_set(data,'{sells}','[]')`),/portfolio_sales_removal_blocked/);
  console.log('PASS: atomic reopen, inferred short, leverage, stop, partial close, conflicts, malformed records, permissions, normal-save guard');
} finally { await db.close(); }
