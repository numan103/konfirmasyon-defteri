import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LEVELS, EXTENSION_LEVELS, FIB_LEVELS, isExtensionLevel, TOOLS, fibPrice, positionStats, makeDrawing, validDrawing, validateDocument, DrawingHistory,
  emptyDocument, timeToLogical, logicalToTime, logicalToPixel, pixelToLogical, clone, templateType, drawingStyleOf, applyTemplateStyle } from '../assets/alfa-drawings-model.mjs';
import { DrawingStore } from '../assets/alfa-drawings-store.mjs';
import { DrawingEngine } from '../assets/alfa-drawings.mjs';

test('strong fib magnet prefers the nearby wick; rectangle sticks to the closest OHLC body', () => {
  const engine = Object.assign(Object.create(DrawingEngine.prototype), {
    getBars: () => [{time:100, high:130, low:85, open:120, close:95}, {time:160, high:120, low:95, open:105, close:110}],
    chart: {timeScale: () => ({logicalToCoordinate: i => 16 * i})},
    series: {priceToCoordinate: p => 200 - p}
  });
  engine.tool = 'fibonacci';
  engine.setMagnetLevel(2);
  for (const price of [120,95]) {
    const p = { time:126, price };
    const pointer = {x:7, y:200-price, logical:7/16};
    assert.deepEqual(engine.snapPoint(p, pointer), {time:160, price}, 'fib keeps the wick preference');
    engine.setMagnetLevel(1);
    assert.deepEqual(engine.snapPoint(p, pointer), {time:100, price});
    engine.setMagnetLevel(2);
  }
  engine.tool = 'rectangle';
  engine.setMagnetLevel(2);
  // The adjacent candle body is closer than the wick, so a box corner snaps to it.
  assert.deepEqual(engine.snapPoint({ time:126, price:120 }, {x:7, y:80, logical:7/16}), {time:100, price:120});
  assert.deepEqual(engine.snapPoint({ time:126, price:95 }, {x:7, y:105, logical:7/16}), {time:100, price:95});
});

test('fib logarithmic levels, label settings and extensions survive templates without moving anchors', () => {
  assert.ok(Math.abs(fibPrice(100, 400, .5, false, true) - 200) < 1e-8);
  const d = makeDrawing('fibonacci', [{time:1,price:100},{time:2,price:200}]);
  const options = {fibLog:true, fibExtendRight:true, fibExtendLeft:false, fibFormat:'percent', fibAlign:'right', fibOpacity:0.25, fibSize:13};
  const style = drawingStyleOf({...d,...options});
  assert.deepEqual(applyTemplateStyle(d,style), {...d,...options});
  assert.equal(validDrawing({...d,fibSize:300}), false);
  assert.equal(validDrawing({...d,fibAlign:'bad'}), false);
});

test('long brush strokes retain endpoints and sharp turns within the document limit', () => {
  const point = i => ({ time: 1700000000 + i, price: 100 + (i === 700 ? 50 : 0) });
  const engine = Object.assign(Object.create(DrawingEngine.prototype), {
    brushing: true, draft: makeDrawing('brush', [point(0)]), unproject: e => point(e.i), render() {}
  });
  for (let i = 1; i < 10000; i++) {
    engine.move({ i, target: {}, pointerId: 1 });
    if (![1999, 2000, 2001, 10000].includes(i + 1)) continue;
    const { points } = engine.draft;
    assert.ok(validDrawing(engine.draft));
    if (i < 2000) assert.equal(points.length, i + 1);
    assert.deepEqual(points[0], point(0));
    assert.deepEqual(points.at(-1), point(i));
    assert.ok(points.some(p => p.price === 150));
  }
});

test('line drawings carry optional validated user text like rectangles', () => {
  for (const type of ['trend', 'ray', 'horizontal', 'vertical', 'arrow']) {
    const points = ['horizontal', 'vertical'].includes(type)
      ? [{ time: 1700000000, price: 100 }] : [{ time: 1700000000, price: 100 }, { time: 1700003600, price: 110 }];
    const drawing = makeDrawing(type, points);
    assert.equal(validDrawing(drawing), true, `${type} without text stays valid`);
    drawing.text = 'Direnç bölgesi'; drawing.fontSize = 16; drawing.textColor = '#ff0000';
    assert.equal(validDrawing(drawing), true, `${type} with text is valid`);
    drawing.textColor = 'red';
    assert.equal(validDrawing(drawing), false, `${type} rejects a non-hex text colour`);
    drawing.textColor = '#ff0000';
    drawing.fontSize = 99;
    assert.equal(validDrawing(drawing), false, `${type} rejects oversized font`);
    drawing.fontSize = 16; drawing.text = 'x'.repeat(501);
    assert.equal(validDrawing(drawing), false, `${type} rejects overlong text`);
  }
});
test('magnet tolerance is measured in screen pixels and never teleports distant anchors', () => {
  const engine = Object.create(DrawingEngine.prototype);
  engine.magnet = true;
  engine.getBars = () => [{ time: 100, open: 100, high: 110, low: 90, close: 105 }];
  engine.series = { priceToCoordinate: price => 300 - price * 2 };
  assert.deepEqual(engine.snapPoint({ time: 101, price: 112 }), { time: 100, price: 110 });
  assert.deepEqual(engine.snapPoint({ time: 101, price: 150 }), { time: 101, price: 150 });
  engine.series.priceToCoordinate = price => Math.log(price) * 100;
  assert.deepEqual(engine.snapPoint({ time: 101, price: 111 }), { time: 100, price: 110 });
  engine.magnet = false;
  assert.deepEqual(engine.snapPoint({ time: 101, price: 112 }), { time: 101, price: 112 });
  engine.magnet = true;
  engine.series.priceToCoordinate = () => null;
  assert.deepEqual(engine.snapPoint({ time: 101, price: 112 }), { time: 101, price: 112 });
});
test('magnet levels: weak snaps only close anchors, strong reaches farther, off never snaps', () => {
  const engine = Object.create(DrawingEngine.prototype);
  engine.getBars = () => [{ time: 100, open: 100, high: 110, low: 90, close: 105 }];
  engine.series = { priceToCoordinate: price => 300 - price * 2 };
  // 20px above the high (y=80 for price 110): outside weak (12px), inside strong (28px).
  engine.setMagnetLevel(1);
  assert.equal(engine.magnet, true);
  assert.deepEqual(engine.snapPoint({ time: 101, price: 120 }), { time: 101, price: 120 });
  assert.deepEqual(engine.snapPoint({ time: 101, price: 112 }), { time: 100, price: 110 });
  engine.setMagnetLevel(2);
  assert.deepEqual(engine.snapPoint({ time: 101, price: 120 }), { time: 100, price: 110 });
  engine.setMagnetLevel(0);
  assert.equal(engine.magnet, false);
  assert.deepEqual(engine.snapPoint({ time: 101, price: 112 }), { time: 101, price: 112 });
  engine.setMagnet(true);
  assert.equal(engine.magnetLevel, 2, 'legacy boolean on means strong');
});
test('new drawings default to a 1px line width', () => {
  for (const type of ['trend', 'ray', 'horizontal', 'vertical', 'arrow', 'rectangle', 'long']) {
    const points = ['horizontal', 'vertical'].includes(type)
      ? [{ time: 1700000000, price: 100 }] : [{ time: 1700000000, price: 100 }, { time: 1700003600, price: 110 }];
    assert.equal(makeDrawing(type, points).width, 1, `${type} starts at 1px`);
  }
});
test('magnet searches nearby candle wicks in screen space without snapping into empty chart space', () => {
  const engine = Object.create(DrawingEngine.prototype);
  engine.magnet = true;
  engine.getBars = () => [
    { time: 100, open: 80, high: 90, low: 70, close: 85 },
    { time: 160, open: 90, high: 120, low: 85, close: 90 }
  ];
  engine.chart = { timeScale: () => ({ logicalToCoordinate: index => index * 16 }) };
  engine.series = { priceToCoordinate: price => 200 - price };
  const nearWick = { time: 125, price: 118 };
  assert.deepEqual(engine.snapPoint(nearWick, { logical: .4, x: 6.4, y: 82 }), { time: 160, price: 120 });
  const emptySpace = { time: 460, price: 118 };
  assert.equal(engine.snapPoint(emptySpace, { logical: 6, x: 96, y: 82 }), emptySpace);
});
test('magnet prefers the closest wick in screen distance, not the closest bar in time', () => {
  const engine = Object.create(DrawingEngine.prototype);
  engine.magnet = true;
  engine.getBars = () => [
    { time: 100, open: 108, high: 131, low: 109, close: 105 },
    { time: 160, open: 120, high: 140, low: 115, close: 125 }
  ];
  engine.chart = { timeScale: () => ({ logicalToCoordinate: index => index * 16 }) };
  engine.series = { priceToCoordinate: price => 300 - price };
  // The first bar is closer in X, but the second bar's open sits exactly
  // under the pointer (dy=0); screen distance must win over time distance.
  assert.deepEqual(engine.snapPoint({ time: 118, price: 120 }, { logical: .3, x: 4.8, y: 180 }), { time: 160, price: 120 });
});
const a = { time: 1700000000, price: 60000 }, b = { time: 1700036000, price: 65000 };
const docWith = (...drawings) => ({ ...emptyDocument(), drawings });
test('Fibonacci retraces from second anchor, including exact 0.382 mathematics in both directions', () => {
  assert.deepEqual(LEVELS, [0, .236, .382, .5, .618, .705, .786, 1]);
  assert.equal(fibPrice(60000, 65000, .382), 63090);
  assert.equal(fibPrice(65000, 60000, .382), 61910);
  assert.equal(fibPrice(60000, 65000, .382, true), 61910);
  assert.equal(fibPrice(60000, 65000, 0), 65000);
  assert.equal(fibPrice(60000, 65000, 1), 60000);
});
test('Fibonacci extensions extend the swing without changing saved retracement levels', () => {
  assert.deepEqual(LEVELS, [0, .236, .382, .5, .618, .705, .786, 1]);
  assert.deepEqual(EXTENSION_LEVELS, [.886, 1.272, 1.618, 2.618]);
  assert.equal(FIB_LEVELS.length, LEVELS.length + EXTENSION_LEVELS.length);
  assert.deepEqual(FIB_LEVELS, [...LEVELS, ...EXTENSION_LEVELS].sort((a, b) => a - b));
  assert.equal(Object.isFrozen(LEVELS), true);
  assert.equal(Object.isFrozen(EXTENSION_LEVELS), true);
  assert.equal(isExtensionLevel(1.272), true);
  assert.equal(isExtensionLevel(.886), false);
  assert.equal(isExtensionLevel(undefined), false);

  const fresh = makeDrawing('fibonacci', [a, b]);
  assert.deepEqual(fresh.levels, FIB_LEVELS);
  assert.equal(validDrawing(fresh), true);
  assert.equal(fibPrice(60000, 65000, 1.272), 58640);
  assert.equal(fibPrice(60000, 65000, 1.618), 56910);
  assert.equal(fibPrice(60000, 65000, 2.618), 51910);
  assert.equal(fibPrice(60000, 65000, .886), 60570);
  assert.equal(fibPrice(60000, 65000, 1.272, true), 66360);

  // A document saved before extensions existed must load byte-for-byte unchanged.
  const legacy = makeDrawing('fibonacci', [a, b]);
  legacy.levels = [...LEVELS];
  const loaded = validateDocument(JSON.parse(JSON.stringify(docWith(legacy))));
  assert.deepEqual(loaded.drawings[0].levels, LEVELS);
  assert.equal(loaded.version, 1);
});
test('all drawing types create valid timestamp/price data without pixels', () => {
  for (const type of Object.keys(TOOLS).filter(t => !['cursor', 'delete'].includes(t))) {
    const d = makeDrawing(type, ['text', 'label', 'horizontal', 'vertical', 'anchoredVwap'].includes(type) ? [a] : [a, b]);
    assert.equal(validDrawing(d), true, type);
    assert.deepEqual(Object.keys(d.points[0]).sort(), ['price', 'time']);
    assert.equal(validateDocument(docWith(d)).drawings.length, 1);
  }
});
for (const type of ['long', 'short']) {
  test(`${type} default 2.5R, price risk, TP and moving stop recalculate correctly`, () => {
    const d = makeDrawing(type, [a, { ...b, price: 59000 }]);
    const sign = type === 'long' ? 1 : -1;
    assert.equal(d.points[1].price, 60000 - sign * 1000);
    assert.equal(d.target, 60000 + sign * 2500);
    assert.equal(positionStats(d).rr, 2.5);
    assert.equal(positionStats(d).riskPercent, 1000 / 60000 * 100);
    assert.equal(positionStats(d).gainPercent, 2500 / 60000 * 100);
    d.points[1].price = 60000 - sign * 500;
    assert.equal(positionStats(d).rr, 5);
    d.points[0].price = 60000 + sign * 500;
    assert.equal(positionStats(d).rr, 2);
    d.target = 60000 + sign * 1500;
    assert.equal(positionStats(d).rr, 1);
    d.points[1].price = d.points[0].price;
    assert.equal(validDrawing(d), false);
  });
}
test('optional drawing styles and live position phases work without breaking legacy documents', () => {
  const longPos = makeDrawing('long', [a, { ...b, price: 59000 }]);
  assert.equal(longPos.lineStyle, 'solid');
  assert.equal(longPos.fillColor, '#2962ff');
  assert.equal(longPos.cornerRadius, 0);
  assert.equal(longPos.dynamicColors, true);
  assert.equal(positionStats(longPos, 62000).phase, 'profit');
  assert.equal(positionStats(longPos, 59500).phase, 'loss');
  assert.equal(positionStats(longPos, 59000).phase, 'stop');
  assert.equal(positionStats(longPos, 62500).phase, 'target');
  assert.ok(positionStats(longPos, 62000).pl > 0);
  assert.ok(positionStats(longPos, 59500).pl < 0);
  const legacy = JSON.parse(JSON.stringify(docWith(longPos)));
  for (const key of ['lineStyle', 'fillColor', 'fillOpacity', 'cornerRadius', 'dynamicColors', 'profitColor', 'lossColor', 'showLabels']) delete legacy.drawings[0][key];
  assert.equal(validateDocument(legacy).drawings.length, 1);
  const bad = clone(longPos); bad.fillOpacity = 4; assert.equal(validDrawing(bad), false);
  bad.fillOpacity = .2; bad.cornerRadius = 99; assert.equal(validDrawing(bad), false);
  bad.cornerRadius = 8; bad.lineStyle = 'striped'; assert.equal(validDrawing(bad), false);
});
test('time projection round trips through irregular bars and extrapolation without snapping anchor timestamps', () => {
  const bars = [{ time: 1000 }, { time: 1060 }, { time: 1300 }];
  for (const time of [900, 1000, 1033.25, 1100, 1300, 1500]) {
    assert.ok(Math.abs(logicalToTime(timeToLogical(time, bars, 60), bars, 60) - time) < 1e-8);
  }
  const point = { time: 1712345678, price: 64222.5 };
  const bars1h = [{ time: 1712340000 }, { time: 1712343600 }, { time: 1712347200 }];
  const bars4h = [{ time: 1712332800 }, { time: 1712347200 }];
  for (const [series, step] of [[bars1h, 3600], [bars4h, 14400]]) {
    assert.equal(logicalToTime(timeToLogical(point.time, series, step), series, step), point.time);
  }
  assert.equal(timeToLogical(1000, [], 60), null);
});
test('fractional/timeframe anchor projections work with integer-only LWC 5.0.9 coordinate API', () => {
  const native = i => Number.isInteger(i) ? i * 8.25 - 7000 : 0;
  for (const logical of [-10.25, 0, 20.345, 973.5, 1020.5]) {
    const px = logicalToPixel(logical, native);
    assert.equal(px, logical * 8.25 - 7000);
    assert.ok(Math.abs(pixelToLogical(px, native) - logical) < 1e-9);
  }
  assert.equal(logicalToPixel(.5, () => null), null);
  assert.equal(pixelToLogical(1, () => 0), null);
});
test('undo/redo isolates documents, restores edits/hide/lock/delete and truncates redo on new change', () => {
  const h = new DrawingHistory(), d = makeDrawing('trend', [a, b]);
  h.commit(docWith(d));
  let next = clone(h.doc); next.drawings[0].hidden = true; next.drawings[0].locked = true; h.commit(next);
  assert.equal(h.undo(), true); assert.equal(h.doc.drawings[0].hidden, false);
  assert.equal(h.redo(), true); assert.equal(h.doc.drawings[0].locked, true);
  h.commit(emptyDocument()); h.undo(); assert.equal(h.doc.drawings.length, 1);
  h.undo(); h.commit(docWith(makeDrawing('text', [a]))); assert.equal(h.redo(), false);
  assert.equal(d.hidden, false);
});
test('malformed drawings, invalid levels, duplicate IDs and oversized text are rejected', () => {
  const fib = makeDrawing('fibonacci', [a, b]);
  for (const mutate of [
    d => d.points[0].price = NaN, d => d.points[0].time = -1,
    d => d.levels = [], d => d.levels = [Infinity], d => d.width = 100, d => d.color = 'url(evil)'
  ]) { const d = clone(fib); mutate(d); assert.throws(() => validateDocument(docWith(d))); }
  assert.throws(() => validateDocument(docWith(fib, fib)));
  const text = makeDrawing('text', [a]); text.text = 'x'.repeat(501);
  assert.equal(validDrawing(text), false);
  const position = makeDrawing('long', [a, b]);
  position.target = Infinity; assert.equal(validDrawing(position), false);
  position.target = NaN; assert.equal(validDrawing(position), false);
  // Wrong-side SL/TP must be rejected explicitly.
  const wrongLong = makeDrawing('long', [a, { ...b, price: 59000 }]);
  wrongLong.points[1].price = 61000; assert.equal(validDrawing(wrongLong), false);
  wrongLong.points[1].price = 59000; wrongLong.target = 59500; assert.equal(validDrawing(wrongLong), false);
  const wrongShort = makeDrawing('short', [a, { ...b, price: 61000 }]);
  wrongShort.points[1].price = 59000; assert.equal(validDrawing(wrongShort), false);
  wrongShort.points[1].price = 61000; wrongShort.target = 60500; assert.equal(validDrawing(wrongShort), false);
  // Advanced risk fields are optional but validated when present.
  const adv = makeDrawing('long', [a, { ...b, price: 59000 }]);
  adv.riskAmount = 100; adv.positionSize = 2; adv.accountRiskPercent = 1.5; assert.equal(validDrawing(adv), true);
  adv.riskAmount = -1; assert.equal(validDrawing(adv), false);
  adv.riskAmount = 100; adv.positionSize = Infinity; assert.equal(validDrawing(adv), false);
  // No silent clamp: a far stop keeps its distance.
  const far = makeDrawing('long', [a, { ...b, price: a.price * 0.5 }]);
  assert.equal(far.points[1].price, a.price * 0.5);
  assert.ok(Math.abs((far.target - a.price) / (a.price - far.points[1].price) - 2.5) < 1e-8);
  const malformed = clone(fib); malformed.points[0] = null;
  assert.equal(validDrawing(malformed), false);
  const badTemplate = docWith(fib); badTemplate.templates.push({ name: 'bad', style: { type: 'text', text: 'override' } });
  assert.throws(() => validateDocument(badTemplate));
});
test('Fibonacci templates survive document serialization, styles and reversal included', () => {
  const d = makeDrawing('fibonacci', [a, b]), doc = docWith(d);
  doc.templates.push({ name: 'Alfa', style: { levels: [0, .382, .705, 1], color: '#ffffff', width: 3, reversed: true, showPrices: false } });
  const loaded = validateDocument(JSON.parse(JSON.stringify(doc)));
  const second = makeDrawing('fibonacci', [a, b], loaded.templates[0].style);
  assert.equal(second.reversed, true); assert.equal(second.width, 3); assert.equal(second.levels[1], .382);
});
test('drawing templates carry type and style for every tool, legacy fib included', () => {
  assert.equal(templateType({ name: 'x', style: {} }), 'fibonacci');
  assert.equal(templateType({ name: 'x', type: 'rectangle', style: {} }), 'rectangle');
  const box = makeDrawing('rectangle', [a, b]);
  box.color = '#2962ff'; box.width = 3; box.fillColor = '#26a69a'; box.fillOpacity = .3; box.cornerRadius = 8;
  const doc = docWith(box);
  doc.templates.push({ name: 'Mavi kutu', type: 'rectangle', style: drawingStyleOf(box) });
  doc.templates.push({ name: 'Eski fib', style: { levels: [0, .5, 1], color: '#ffffff' } });
  doc.templates.push({ name: 'Uzun', type: 'long', style: { color: '#00ff00', width: 2 } });
  doc.templates.push({ name: 'Metin', type: 'text', style: { color: '#ff0000', fontSize: 20, textColor: '#00ff00' } });
  const loaded = validateDocument(JSON.parse(JSON.stringify(doc)));
  assert.equal(loaded.templates.length, 4);
  const plain = makeDrawing('rectangle', [a, b]);
  const styled = applyTemplateStyle(plain, loaded.templates[0].style);
  assert.equal(styled.color, '#2962ff'); assert.equal(styled.width, 3);
  assert.equal(styled.fillColor, '#26a69a'); assert.equal(styled.cornerRadius, 8);
  assert.equal(validDrawing(styled), true);
  // fib-only keys never leak onto other tools, geometry never travels.
  const leaked = applyTemplateStyle(plain, { levels: [0, 1], reversed: true, points: [{ time: 9, price: 9 }] });
  assert.equal(leaked.levels, undefined); assert.deepEqual(leaked.points, plain.points);
  assert.throws(() => validateDocument({ ...doc, templates: [{ name: 'bad', type: 'rectangle', style: { color: 'red' } }] }));
  assert.throws(() => validateDocument({ ...doc, templates: [{ name: 'bad', type: 'nope', style: {} }] }));
});
test('guest persistence survives reload and is isolated by account and symbol', async () => {
  const memory = new Map();
  globalThis.localStorage = { getItem: k => memory.get(k) || null, setItem: (k, v) => memory.set(k, v) };
  const store = new DrawingStore(() => {}, () => {});
  const btc = await store.load('BTCUSDT'); store.save(btc, docWith(makeDrawing('horizontal', [a])));
  const eth = await store.load('ETHUSDT'); assert.equal(eth.doc.drawings.length, 0);
  const reloaded = new DrawingStore(() => {}, () => {});
  assert.equal((await reloaded.load('BTCUSDT')).doc.drawings[0].points[0].price, 60000);
  const owner = { owner: 'another-user', symbol: 'BTCUSDT' };
  assert.equal(store.read(owner), null);
  assert.equal(await store.load('BTCUSDT'), btc, 'same context reused to avoid revision races');
  store.dispose(); reloaded.dispose();
});
test('pane-scoped contexts seed from the symbol document then diverge locally', async () => {
  const memory = new Map();
  globalThis.localStorage = { getItem: k => memory.get(k) || null, setItem: (k, v) => memory.set(k, v) };
  const store = new DrawingStore(() => {}, () => {});
  const main = await store.load('BTCUSDT');
  store.save(main, docWith(makeDrawing('horizontal', [a])));
  const pane = await store.load('BTCUSDT', 'pane2');
  assert.equal(pane.scope, 'pane2');
  assert.equal(pane.remote, false, 'scoped contexts never write the shared cloud row');
  assert.equal(pane.doc.drawings.length, 1, 'seeded from the symbol document');
  store.save(pane, docWith(makeDrawing('rectangle', [a, b])));
  const reloaded = new DrawingStore(() => {}, () => {});
  const paneAgain = await reloaded.load('BTCUSDT', 'pane2');
  assert.equal(paneAgain.doc.drawings[0].type, 'rectangle', 'pane edits persist under the pane scope');
  const mainAgain = await reloaded.load('BTCUSDT');
  assert.equal(mainAgain.doc.drawings[0].type, 'horizontal', 'main document untouched by pane edits');
  const otherPane = await reloaded.load('BTCUSDT', 'pane3');
  assert.equal(otherPane.doc.drawings[0].type, 'horizontal', 'a different pane seeds independently');
  store.dispose(); reloaded.dispose();
});
test('cloud adapter uses authenticated row filters, optimistic revisions and refuses overwrite on conflict', async () => {
  const memory = new Map(); globalThis.localStorage = { getItem: k => memory.get(k) || null, setItem: (k, v) => memory.set(k, v) };
  const calls = [], statuses = [];
  const store = new DrawingStore(() => {}, (_ctx, s) => statuses.push(s));
  store.user = { id: 'user-a' };
  let row = null, conflict = false;
  const client = {
    from(table) {
      assert.equal(table, 'chart_drawings');
      const q = { mode: 'read', filters: [] };
      const query = {
        select() { return query; },
        eq(k, v) { q.filters.push([k, v]); return query; },
        insert(r) { q.mode = 'insert'; q.row = r; return query; },
        update(r) { q.mode = 'update'; q.row = r; return query; },
        async maybeSingle() {
          calls.push(q);
          if (q.mode === 'read') return { data: row && { document: row.document, revision: row.revision } };
          if (conflict) return { data: null };
          row = q.row; return { data: { revision: row.revision } };
        }
      };
      return query;
    }
  };
  store.client = client;
  const ctx = await store.load('BTCUSDT');
  store.save(ctx, docWith(makeDrawing('horizontal', [a]))); clearTimeout(ctx.timer); await store.flush(ctx);
  assert.equal(row.user_id, 'user-a'); assert.equal(row.symbol, 'BTCUSDT'); assert.equal(ctx.revision, 1);
  const next = clone(ctx.doc); next.drawings[0].points[0].price = 61000;
  conflict = true; store.save(ctx, next); clearTimeout(ctx.timer); await store.flush(ctx);
  assert.equal(ctx.blocked, true); assert.equal(row.document.drawings[0].points[0].price, 60000);
  assert.ok(calls.at(-1).filters.some(([k, v]) => k === 'revision' && v === 1));
  assert.ok(calls.at(-1).filters.some(([k, v]) => k === 'user_id' && v === 'user-a'));
  assert.equal(store.read(ctx).dirty, true);
  store.dispose();
});
test('schema enforces account isolation; Phase 1 transport remains independent', () => {
  const sql = fs.readFileSync(new URL('../supabase/site/007_chart_drawings.sql', import.meta.url), 'utf8');
  assert.match(sql, /enable row level security/); assert.match(sql, /auth\.uid\(\) = user_id/);
  assert.match(sql, /primary key \(user_id, symbol\)/);
  const engine = fs.readFileSync(new URL('../assets/alfa-drawings.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(engine, /new WebSocket|api\/v3|createChart/);
});
test('overlapping cloud loads share one request; a temporary outage can safely retry', async () => {
  const memory = new Map(); globalThis.localStorage = { getItem: k => memory.get(k) || null, setItem: (k, v) => memory.set(k, v) };
  let requestCount = 0, release, fail = true;
  const store = new DrawingStore(() => {}, () => {}); store.user = { id: 'owner' };
  store.client = { from() {
    const query = { select() { return query; }, eq() { return query; },
      async maybeSingle() { requestCount++; if (requestCount === 1) await new Promise(r => { release = r; }); return fail ? { error: new Error('offline') } : { data: null }; } };
    return query;
  } };
  const first = store.load('BTCUSDT'), second = store.load('BTCUSDT');
  release();
  const [ctx, other] = await Promise.all([first, second]);
  assert.equal(ctx, other); assert.equal(requestCount, 1); assert.equal(ctx.blocked, true);
  store.save(ctx, docWith(makeDrawing('text', [a])));
  assert.equal(store.read(ctx).dirty, true);
  fail = false; await store.retry(ctx); clearTimeout(ctx.timer);
  assert.equal(ctx.blocked, false); assert.equal(ctx.doc.drawings.length, 1);
  store.dispose();
});
