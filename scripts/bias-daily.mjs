// Günlük bias paylaşımını çalıştırır. GitHub Actions zamanlaması veya elle
// `node scripts/bias-daily.mjs` ile kullanılır. BIAS_DAILY_ENABLED=1 olmadan
// hiçbir mesaj göndermez; yalnızca seçilen slotu ve hedefi raporlar.
import { runBiasDaily } from '../lib/telegram-bias-daily.mjs';

const result = await runBiasDaily();
console.log(JSON.stringify(result));
if (!result.ok) process.exitCode = 1;
