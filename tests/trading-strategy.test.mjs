import test from 'node:test';
import assert from 'node:assert/strict';
import { RISK_PROFILES, calculatePositionSize, evaluatePositionExit, evaluateAiSellGate, scoreMarket } from '../src/tradingStrategy.mjs';

const sampleToken = {
  id: 'mint-1', symbol: 'TEST', price: 1.2, liquidity: 50_000, volume: 35_000,
  buys24h: 300, sells24h: 120, txns24h: 420, change: 8
};

test('risk profiles have different position and exposure caps', () => {
  assert.ok(RISK_PROFILES.high.maxPositionPct > RISK_PROFILES.low.maxPositionPct);
  assert.ok(RISK_PROFILES.high.maxExposurePct > RISK_PROFILES.low.maxExposurePct);
  assert.ok(RISK_PROFILES.high.maxPositions > RISK_PROFILES.low.maxPositions);
});

test('higher opportunity score can result in a larger adaptive position size', () => {
  const small = calculatePositionSize({ score: 67, equity: 100, cash: 100, exposure: 0, mode: 'low' });
  const larger = calculatePositionSize({ score: 95, equity: 100, cash: 100, exposure: 0, mode: 'low' });
  assert.ok(larger.amount > small.amount);
  assert.ok(larger.amount <= 8);
});

test('requested model allocation is still clamped by Guardian limits', () => {
  const low = calculatePositionSize({ score: 95, equity: 100, cash: 100, exposure: 0, mode: 'low', requestedAllocationPct: 0.90 });
  const high = calculatePositionSize({ score: 95, equity: 100, cash: 100, exposure: 0, mode: 'high', requestedAllocationPct: 0.90 });
  assert.ok(low.amount <= 8);
  assert.ok(high.amount <= 40);
  const smallModelSize = calculatePositionSize({ score: 95, equity: 100, cash: 100, exposure: 0, mode: 'high', requestedAllocationPct: 0.02 });
  assert.equal(smallModelSize.amount, 10);
});

test('exposure cap blocks additional orders when already fully allocated', () => {
  const result = calculatePositionSize({ score: 99, equity: 100, cash: 90, exposure: 30, mode: 'low' });
  assert.equal(result.amount, 0);
});

test('hard stop-loss creates an automatic sell decision', () => {
  const position = { quantity: 10, cost: 10, lastPrice: 1, peakPrice: 1 };
  const token = { ...sampleToken, price: 0.92, liquidity: 50_000 };
  const decision = evaluatePositionExit(position, token, 'low');
  assert.equal(decision.action, 'SELL');
  assert.match(decision.reason, /stop-loss/i);
});

test('trailing stop protects a gain after a retracement from the observed peak', () => {
  const position = { quantity: 10, cost: 10, lastPrice: 1.11, peakPrice: 1.12 };
  const token = { ...sampleToken, price: 1.06, liquidity: 50_000 };
  const decision = evaluatePositionExit(position, token, 'low');
  assert.equal(decision.action, 'SELL');
  assert.match(decision.reason, /Trailing exit/i);
});

test('ordinary price movement stays in HOLD state', () => {
  const position = { quantity: 10, cost: 10, lastPrice: 1, peakPrice: 1.02 };
  const token = { ...sampleToken, price: 1.03, liquidity: 50_000 };
  const decision = evaluatePositionExit(position, token, 'low');
  assert.equal(decision.action, 'HOLD');
});

test('market ranking returns a score and a list of guardian blockers', () => {
  const result = scoreMarket(sampleToken, 'low');
  assert.ok(result.score >= 0 && result.score <= 100);
  assert.ok(Array.isArray(result.blockers));
});

test('short-term reversal with heavy sell pressure triggers an exit', () => {
  const position = { quantity: 10, cost: 10, lastPrice: 1, peakPrice: 1.02 };
  const token = { ...sampleToken, price: 0.99, change1h: -9, buys1h: 12, sells1h: 30, liquidity: 50_000 };
  const decision = evaluatePositionExit(position, token, 'low');
  assert.equal(decision.action, 'SELL');
  assert.match(decision.reason, /Momentum reversal/i);
});

test('large pool liquidity deterioration triggers a protective exit', () => {
  const position = { quantity: 10, cost: 10, lastPrice: 1, peakPrice: 1.01, token: { liquidity: 50_000 } };
  const token = { ...sampleToken, price: 1.01, liquidity: 20_000 };
  const decision = evaluatePositionExit(position, token, 'low');
  assert.equal(decision.action, 'SELL');
  assert.match(decision.reason, /Liquidity shock/i);
});

test('blocks unclassified non-meme assets from the meme trading strategy', () => {
  const result = scoreMarket({ ...sampleToken, memeCandidate: false }, 'low');
  assert.ok(result.blockers.some((reason) => reason.includes('not classified as a meme candidate')));
});


test('High Risk / High Reward permits materially larger positions and portfolio exposure', () => {
  const highSize = calculatePositionSize({ score: 100, equity: 100, cash: 100, exposure: 0, mode: 'high' });
  const lowSize = calculatePositionSize({ score: 99, equity: 100, cash: 100, exposure: 0, mode: 'low' });
  assert.ok(highSize.amount > lowSize.amount);
  assert.equal(highSize.amount, 40);
  assert.equal(RISK_PROFILES.high.minAllocationPct, 0.10);
  assert.equal(RISK_PROFILES.high.maxExposurePct, 0.90);
  assert.equal(RISK_PROFILES.high.maxDrawdownPct, 25);
  assert.equal(RISK_PROFILES.high.takeProfitPct, 100);
  assert.equal(RISK_PROFILES.high.trailingActivationPct, 50);
});

test('High Risk / High Reward allows a wider normal price swing than Low Risk', () => {
  const position = { quantity: 10, cost: 10, lastPrice: 1, peakPrice: 1 };
  const token = { ...sampleToken, price: 0.88, change1h: -5, buys1h: 20, sells1h: 20, liquidity: 50_000 };
  const lowDecision = evaluatePositionExit(position, token, 'low');
  const highDecision = evaluatePositionExit(position, token, 'high');
  assert.equal(lowDecision.action, 'SELL');
  assert.equal(highDecision.action, 'HOLD');
  assert.equal(RISK_PROFILES.high.stopLossPct, 22);
  assert.equal(RISK_PROFILES.high.takeProfitPct, 100);
});

test('High Risk momentum scoring gives supported stronger moves more weight without removing the overextension cap', () => {
  const token = { ...sampleToken, change: 50 };
  const low = scoreMarket(token, 'low');
  const high = scoreMarket(token, 'high');
  assert.ok(high.momentumScore > low.momentumScore);
  const overextended = scoreMarket({ ...token, change: 270 }, 'high');
  assert.ok(overextended.blockers.includes('price may be overextended'));
});

test('High Risk model allocation cannot collapse into a tiny micro-position', () => {
  const result = calculatePositionSize({ score: 95, equity: 100, cash: 100, exposure: 0, mode: 'high', requestedAllocationPct: 0.01 });
  assert.equal(result.amount, 10);
});

test('High Risk AI does not close a green position for a tiny profit', () => {
  const position = { quantity: 100, cost: 100, lastPrice: 1, peakPrice: 1.01 };
  const token = { ...sampleToken, price: 1.0007 };
  const decision = evaluateAiSellGate(position, token, 'high');
  assert.equal(decision.allowed, false);
  assert.ok(decision.pnlPct > 0 && decision.pnlPct < 1);
  assert.match(decision.reason, /protecting the upside/i);
});

test('High Risk AI can close a position after a meaningful profit', () => {
  const position = { quantity: 100, cost: 100 };
  const token = { ...sampleToken, price: 1.45 };
  const decision = evaluateAiSellGate(position, token, 'high');
  assert.equal(decision.allowed, true);
  assert.equal(decision.pnlPct, 45);
});

test('Low Risk AI sell behavior is unchanged by the High Risk profit gate', () => {
  const position = { quantity: 100, cost: 100 };
  const token = { ...sampleToken, price: 1.0007 };
  const decision = evaluateAiSellGate(position, token, 'low');
  assert.equal(decision.allowed, true);
});
