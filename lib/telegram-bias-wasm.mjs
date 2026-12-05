import { Resvg, initWasm } from '@resvg/resvg-wasm';
import { inflateSync } from 'node:zlib';
import { FONT_B64 } from './font-data.mjs';

let initialization = null, ready = false, font = null;
export function initializeBiasRenderer(module) {
  if (!initialization) initialization = initWasm(module).then(() => { ready = true; });
  return initialization;
}
export function biasRendererReady() { return ready; }
function chartFont() {
  if (font) return font;
  const w = Buffer.from(FONT_B64, 'base64');
  if (w.toString('ascii',0,4) !== 'wOFF') return (font = w);
  const count = w.readUInt16BE(12), out = Buffer.alloc(w.readUInt32BE(16));
  w.copy(out,0,4,8); out.writeUInt16BE(count,4);
  const power = 2 ** Math.floor(Math.log2(count));
  out.writeUInt16BE(power*16,6); out.writeUInt16BE(Math.log2(power),8); out.writeUInt16BE(count*16-power*16,10);
  let offset = 12+16*count;
  for (let i=0;i<count;i++) {
    const src=44+20*i, dst=12+16*i, len=w.readUInt32BE(src+12);
    const raw=w.subarray(w.readUInt32BE(src+4),w.readUInt32BE(src+4)+w.readUInt32BE(src+8));
    const bytes=raw.length<len?inflateSync(raw):raw;
    if (bytes.length!==len) throw new Error('chart_font_invalid');
    w.copy(out,dst,src,src+4); w.copy(out,dst+4,src+16,src+20);
    out.writeUInt32BE(offset,dst+8); out.writeUInt32BE(len,dst+12); bytes.copy(out,offset);
    offset+=(len+3)&~3;
  }
  return (font=out);
}
export function renderBiasSvgPng(svg) {
  if (!ready) return null;
  const renderer = new Resvg(svg, { font: { fontBuffers:[chartFont()], defaultFontFamily:'Inter',
    sansSerifFamily:'Inter', loadSystemFonts:false } });
  const image = renderer.render();
  try { return Buffer.from(image.asPng()); }
  finally { image.free(); renderer.free(); }
}
