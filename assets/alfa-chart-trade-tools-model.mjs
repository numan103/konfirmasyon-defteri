// Isolated planning arithmetic in the selected pair's quote currency.
// Does not create orders or modify the paper/replay execution engine.
export function calculateChartRisk({ balance, riskPercent, entry, stop, side }) {
  if (![balance, riskPercent, entry, stop].every(n => Number.isFinite(n) && n > 0) ||
      riskPercent > 100 || !['long', 'short'].includes(side)) throw new Error('Pozitif ve geçerli değerler gir.');
  if ((side === 'long' && stop >= entry) || (side === 'short' && stop <= entry)) {
    throw new Error('Long için stop girişin altında, short için üstünde olmalı.');
  }
  const risk = balance * riskPercent / 100;
  const distance = Math.abs(entry - stop);
  const quantity = risk / distance;
  const notional = quantity * entry;
  if (![risk, distance, quantity, notional].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error('Bu değerlerle güvenli hesaplama yapılamıyor.');
  }
  return { risk, distance, quantity, notional };
}
