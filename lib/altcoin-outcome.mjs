// Closed-candle outcome only; no invented sequence within a single OHLC bar.
export function altcOutcome({dir,entry,stop,tp,signalAt}, bars) {
  if (!['long','short'].includes(dir) || ![entry,stop,tp,signalAt].every(Number.isFinite))
    throw new Error('invalid_setup');
  let entryAt=null;
  for(const b of bars.filter(b=>b.at>=signalAt).sort((a,b)=>a.at-b.at)) {
    if (!b.closed || ![b.at,b.h,b.l].every(Number.isFinite)) throw new Error('unclosed_or_invalid_candle');
    const entered=b.l<=entry && b.h>=entry;
    const won=dir==='long' ? b.h>=tp : b.l<=tp;
    const lost=dir==='long' ? b.l<=stop : b.h>=stop;
    if(entryAt==null) {
      if(entered && (won || lost)) return {state:'ambiguous',entryAt:b.at,at:b.at,reason:'same_entry_bar'};
      if(won) return {state:'unfilled',reason:'target_before_entry',at:b.at};
      if(lost && !entered) return {state:'unfilled',reason:'invalidated_before_entry',at:b.at};
      if(!entered) continue;
      entryAt=b.at;
    } else {
      if(won && lost) return {state:'ambiguous',entryAt,at:b.at,reason:'both_levels_one_bar'};
      if(won || lost) return {state:won?'tp':'stop',entryAt,at:b.at};
    }
  }
  return entryAt==null ? {state:'unfilled'} : {state:'open',entryAt};
}
