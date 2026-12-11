// Manual dispatch with the same publication gates as the live bot.
import { readFile } from 'node:fs/promises';
import { runBiasDaily } from '../lib/telegram-bias-daily.mjs';
import { initializeBiasRenderer } from '../lib/telegram-bias-wasm.mjs';

const rawEvidence = process.env.BIAS_M2_EVIDENCE?.trim();
const evidence = rawEvidence ? JSON.parse(rawEvidence) : undefined;
await initializeBiasRenderer(await readFile(new URL(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm'))));
const result = await runBiasDaily({
  force: true, slot: 'manuel', requirePressure: true, requireM2: !!evidence, evidence,
  symbols: ['BTC'],
  target: { chat: '@alfatraderspublic', thread: 4, ready: !!process.env.TG_BOT_TOKEN },
});
console.log(JSON.stringify(result));
if (!result.ok) process.exitCode = 1;
