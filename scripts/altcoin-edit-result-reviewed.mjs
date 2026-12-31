// Edit an already-sent result reply's photo in place (Telegram editMessageMedia via chartPhoto=edit).
// Never posts a new message, never deletes, never retries on 502/timeout/uncertain responses.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), reports = path.join(root, '.qa-reports');
const [receiptArg, captionArg, imageArg, resultMsgArg] = process.argv.slice(2);
const receiptPath = path.resolve(root, receiptArg || ''), captionPath = path.resolve(root, captionArg || ''), imagePath = path.resolve(root, imageArg || '');
const resultMessageId = Number(resultMsgArg);
if (![receiptPath, captionPath, imagePath].every(p => p.startsWith(reports + path.sep) && fs.existsSync(p)))
  throw new Error('receipt/caption/image must exist inside .qa-reports');
if (!Number.isSafeInteger(resultMessageId) || resultMessageId <= 0) throw new Error('invalid result messageId');

const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
const caption = fs.readFileSync(captionPath, 'utf8').trim();
const png = fs.readFileSync(imagePath);
const { symbol, messageId } = receipt;
if (receipt.state !== 'sent' || !Number.isSafeInteger(messageId))
  throw new Error('original receipt must be state=sent');
const resultRecordPath = path.join(reports, 'altcoin-reservations', `result-${messageId}.json`);
if (!fs.existsSync(resultRecordPath)) throw new Error('no result receipt; use send script for first delivery');
const resultRecord = JSON.parse(fs.readFileSync(resultRecordPath, 'utf8'));
if (resultRecord.state !== 'sent' || resultRecord.messageId !== resultMessageId || resultRecord.replyTo !== messageId)
  throw new Error('result receipt does not match the requested Telegram messageId');
const expected = resultRecord.result === 'tp' ? 'TP oldu' : resultRecord.result === 'stop' ? 'STOP oldu' : null;
if (!expected || !caption.includes(expected) || !caption.includes(`${symbol}`) ||
    !caption.includes(`/4/${messageId}`) || !caption.includes('Takip senaryosu sonucu') || caption.length > 950 ||
    png.length < 30000 || png.length > 740000 || png.subarray(0, 8).toString('base64') !== 'iVBORw0KGgo=')
  throw new Error('invalid result edit artifacts');

const secret = process.env.BIAS_CRON_SECRET;
if (!secret) throw new Error('authorized secret missing');
const headers = { 'x-bias-cron-secret': secret };
const base = 'https://alfa-trader.com/api/ai?biasDaily=1';
const status = await (await fetch(base + '&status=1', { headers, signal: AbortSignal.timeout(10000) })).json();
if (!status.ready || !status.chartEdit || status.target?.chat !== '@alfatraderspublic' || status.target?.thread !== 4)
  throw new Error('authorized edit target not ready');

// chartAt is validated metadata (<1h old) only; the PNG is supplied directly and no bars are rendered server-side.
const chartAt = Math.floor(Date.now() / 900000) * 900000;
let response;
try {
  response = await fetch(base + '&chartPhoto=edit', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ symbol, replyTo: messageId, messageId: resultMessageId, chartAt, caption, png: png.toString('base64') }),
    signal: AbortSignal.timeout(45000),
  });
} catch (error) {
  console.error('Result edit uncertain (network/timeout). Do not retry blindly:', error.message);
  process.exit(1);
}
const body = await response.json().catch(() => ({}));
if (!response.ok || !body.ok || body.state !== 'edited' || body.messageId !== resultMessageId || body.replyTo !== messageId) {
  console.error('Result edit not confirmed. Do not retry blindly:', response.status, JSON.stringify(body).slice(0, 300));
  process.exit(1);
}
console.log(JSON.stringify({ state: 'edited', symbol, replyTo: messageId, messageId: body.messageId, result: resultRecord.result }));
