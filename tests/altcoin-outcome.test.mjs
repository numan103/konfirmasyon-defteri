import test from 'node:test';
import assert from 'node:assert/strict';
import {altcOutcome} from '../lib/altcoin-outcome.mjs';
const setup={dir:'long',entry:10,stop:9,tp:12,signalAt:100};
const bar=(at,l,h)=>({at,l,h,closed:true});
test('no TP before entry, no phantom fill and no same-bar sequence guess',()=>{
  assert.deepEqual(altcOutcome(setup,[bar(100,10.5,12.1)]),{state:'unfilled',reason:'target_before_entry',at:100});
  assert.equal(altcOutcome(setup,[bar(100,8.9,10.2)]).state,'ambiguous');
  assert.deepEqual(altcOutcome(setup,[bar(100,10.1,11),bar(200,9.8,10.2),bar(300,9.6,12.1)]),
    {state:'tp',entryAt:200,at:300});
});
test('first result wins and both levels in a later candle remain ambiguous',()=>{
  assert.deepEqual(altcOutcome(setup,[bar(100,9.9,11),bar(200,8.9,12.1)]),
    {state:'ambiguous',entryAt:100,at:200,reason:'both_levels_one_bar'});
  assert.deepEqual(altcOutcome({...setup,dir:'short',entry:10,stop:11,tp:8},
    [bar(100,8.7,10.2),bar(200,7.9,10.1)]),{state:'tp',entryAt:100,at:200});
});
