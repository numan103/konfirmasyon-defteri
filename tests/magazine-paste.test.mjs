import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
function pasteHarness() {
  const received=[];
  const ctx={window:{},magFilesToEntry:(en,files)=>received.push(...files),magAddImg(){}};
  vm.runInNewContext(html.slice(html.indexOf('function magClipboardImages('),html.indexOf('function magSetType(')),ctx);
  return {ctx,received};
}
test('clipboard files fallback and multiple image items attach exactly once',()=>{
  const {ctx,received}=pasteHarness();
  const a={type:'image/png'},b={type:'image/jpeg'};
  let prevented=0;
  ctx.magPasteToEntry({}, {clipboardData:{items:[],files:[a,b]},preventDefault(){prevented++;}});
  assert.equal(prevented,1);assert.deepEqual(received,[a,b]);
});
test('ordinary text paste remains untouched in article and section text fields',()=>{
  const {ctx,received}=pasteHarness();
  ctx.magPasteToEntry({}, {clipboardData:{items:[],files:[],getData:()=> 'https://example.test/plain-text'},preventDefault(){throw Error('text hijacked');}},true);
  assert.equal(received.length,0);
});
test('section editor offers a scoped draft image attachment and reader renders it',()=>{
  const section=html.slice(html.indexOf('function hmrBuildSectionPage('),html.indexOf('function hmrBuildOutro('));
  assert.match(section,/magSectionImageEditor/);
  assert.match(section,/ov\.images/);
  assert.match(section,/magAppendSectionUpdate/);
  assert.match(section,/images:imageEditor\.images\(\)/);
});
