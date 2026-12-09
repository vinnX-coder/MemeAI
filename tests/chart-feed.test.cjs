const test = require('node:test');
const assert = require('node:assert/strict');
const { mapOhlcvRows } = require('../electron/market-feed.cjs');

test('maps GeckoTerminal OHLCV rows and sorts oldest candle first', () => {
  const candles = mapOhlcvRows([
    [300, 3, 4, 2, 3.5, 120],
    [200, 2, 3, 1.5, 2.8, 90],
    [100, 1, 2.2, 0.8, 2, 70]
  ]);
  assert.equal(candles.length, 3);
  assert.deepEqual(candles.map((item) => item.time), [100, 200, 300]);
  assert.equal(candles[0].open, 1);
  assert.equal(candles[2].close, 3.5);
  assert.equal(candles[1].volume, 90);
});

test('rejects malformed, zero-price and non-finite OHLCV rows', () => {
  const candles = mapOhlcvRows([
    null,
    ['bad', 1, 2, 1, 2, 10],
    [100, 0, 0, 0, 0, 10],
    [200, 1, 2, 0.5, 1.5, 10],
    [300, 1, Infinity, 0.5, 1.5, 10]
  ]);
  assert.equal(candles.length, 1);
  assert.equal(candles[0].time, 200);
});
