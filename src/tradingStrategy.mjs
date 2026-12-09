export const RISK_PROFILES = {
  low: {
    label: 'Low Risk',
    description: 'Selective entries, smaller positions and tighter downside controls.',
    minScore: 66,
    minLiquidity: 15000,
    minVolume: 4000,
    minTransactions: 35,
    minBuyShare: 0.38,
    maxPositions: 2,
    minAllocationPct: 0.025,
    maxPositionPct: 0.08,
    maxExposurePct: 0.30,
    stopLossPct: 7,
    takeProfitPct: 13,
    trailingActivationPct: 7,
    trailingDropPct: 4.5,
    momentumDropPct: -4.5,
    sellPressure: 1.25,
    max24hChangePct: 75,
    min24hChangePct: -22,
    maxDrawdownPct: 8
  },
  high: {
    label: 'High Risk / High Reward',
    description: 'Aggressive opportunity-seeking with wider volatility tolerance, larger positions and higher upside targets.',
    minScore: 48,
    minLiquidity: 4000,
    minVolume: 1000,
    minTransactions: 10,
    minBuyShare: 0.34,
    maxPositions: 4,
    minAllocationPct: 0.10,
    maxPositionPct: 0.40,
    maxExposurePct: 0.90,
    stopLossPct: 22,
    takeProfitPct: 100,
    trailingActivationPct: 50,
    trailingDropPct: 20,
    momentumDropPct: -20,
    sellPressure: 2.0,
    // In high-risk mode the model should not close a green position for tiny gains.
    // Guardian's hard exits (stop, trailing, liquidity and momentum) still take priority.
    minimumAiProfitExitPct: 40,
    max24hChangePct: 250,
    min24hChangePct: -60,
    maxDrawdownPct: 25
  }
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const n = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;

export function scoreMarket(token, mode = 'low') {
  const profile = RISK_PROFILES[mode] || RISK_PROFILES.low;
  const liquidity = n(token.liquidity);
  const volume = n(token.volume);
  const buys = n(token.buys24h);
  const sells = n(token.sells24h);
  const transactions = n(token.txns24h) || buys + sells;
  const buyShare = buys + sells > 0 ? buys / (buys + sells) : 0;
  const liquidityScore = clamp(liquidity / (profile.minLiquidity * 3) * 100, 0, 100);
  const volumeScore = clamp(volume / (profile.minVolume * 4) * 100, 0, 100);
  const activityScore = clamp(transactions / (profile.minTransactions * 4) * 100, 0, 100);
  const flowScore = clamp((buyShare - 0.35) / 0.35 * 100, 0, 100);
  const change = n(token.change);
  // Reward moderate positive momentum, but don't reward extreme vertical moves.
  const momentumScore = mode === 'high'
    // High-risk mode accepts stronger momentum and volatility, but still discounts
    // extremely vertical moves where late entries can be especially fragile.
    ? (change < -35 ? clamp(35 + (change + 35) * 1.15, 0, 35)
      : change <= 65 ? clamp(45 + change * 0.68, 0, 90)
        : clamp(89 - (change - 65) * 0.38, 35, 89))
    : (change < -20 ? clamp(40 + change, 0, 40)
      : change <= 18 ? clamp(45 + change * 2.5, 0, 90)
        : clamp(90 - (change - 18) * 1.25, 0, 90));
  const score = Math.round(
    liquidityScore * 0.30 + volumeScore * 0.25 + activityScore * 0.20 +
    flowScore * 0.15 + momentumScore * 0.10
  );
  const blockers = [];
  if (liquidity < profile.minLiquidity) blockers.push(`liquidity below ${Math.round(profile.minLiquidity).toLocaleString('en-US')}`);
  if (volume < profile.minVolume) blockers.push('24h volume too low');
  if (transactions < profile.minTransactions) blockers.push('not enough 24h transactions');
  if (buyShare < profile.minBuyShare) blockers.push('buy pressure is weak');
  if (change < profile.min24hChangePct) blockers.push('24h momentum is too negative');
  if (change > profile.max24hChangePct) blockers.push('price may be overextended');
  if (n(token.price) <= 0) blockers.push('no valid market price');
  if (token.memeCandidate === false) blockers.push('not classified as a meme candidate by available token metadata');
  return { score, buyShare, liquidityScore, volumeScore, activityScore, momentumScore, blockers };
}

export function calculatePositionSize({ score, equity, cash, exposure, mode = 'low', requestedAllocationPct = null }) {
  const profile = RISK_PROFILES[mode] || RISK_PROFILES.low;
  const safeEquity = Math.max(0, n(equity));
  const availableCash = Math.max(0, n(cash));
  const usedExposure = Math.max(0, n(exposure));
  const quality = clamp((n(score) - profile.minScore) / Math.max(1, 100 - profile.minScore), 0, 1);
  // A higher score earns a larger allocation, but never bypasses the profile caps.
  const suggestedPct = profile.minAllocationPct +
    (profile.maxPositionPct - profile.minAllocationPct) * (0.20 + quality * 0.80);
  const hasRequestedAllocation = requestedAllocationPct !== null && requestedAllocationPct !== undefined && Number.isFinite(Number(requestedAllocationPct));
  // The connected model may choose a smaller size than the local strategy suggests,
  // but it cannot silently turn High Risk into micro-trading. Guardian enforces the
  // selected profile's minimum and maximum position size, total exposure and cash.
  const allocationPct = hasRequestedAllocation
    ? clamp(Number(requestedAllocationPct), profile.minAllocationPct, profile.maxPositionPct)
    : suggestedPct;
  const maxTotalExposure = safeEquity * profile.maxExposurePct;
  const exposureRoom = Math.max(0, maxTotalExposure - usedExposure);
  const amount = Math.min(availableCash, safeEquity * allocationPct, exposureRoom);
  return {
    amount: Math.round(amount * 100) / 100,
    allocationPct,
    quality,
    maxPositionPct: profile.maxPositionPct,
    maxExposurePct: profile.maxExposurePct
  };
}

export function evaluateAiSellGate(position, token, mode = 'low') {
  const profile = RISK_PROFILES[mode] || RISK_PROFILES.low;
  if (mode !== 'high' || !Number.isFinite(Number(profile.minimumAiProfitExitPct))) {
    return { allowed: true, reason: 'No high-risk early-profit restriction applies.' };
  }
  const price = n(token?.price);
  const quantity = n(position?.quantity);
  const cost = n(position?.cost);
  if (price <= 0 || quantity <= 0 || cost <= 0) {
    return { allowed: false, pnlPct: null, reason: 'A fresh price and valid position are required before an AI sale can be approved.' };
  }
  const currentValue = price * quantity;
  const pnlPct = ((currentValue - cost) / cost) * 100;
  if (pnlPct > 0 && pnlPct < profile.minimumAiProfitExitPct) {
    return {
      allowed: false,
      pnlPct,
      reason: `High Risk mode is protecting the upside: AI proposed closing at only +${pnlPct.toFixed(2)}%. The position remains open until at least +${profile.minimumAiProfitExitPct}% unless Guardian's independent stop-loss, trailing-stop, momentum or liquidity exit triggers.`
    };
  }
  return { allowed: true, pnlPct, reason: `AI exit allowed at ${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%.` };
}

export function evaluatePositionExit(position, token, mode = 'low') {
  const profile = RISK_PROFILES[mode] || RISK_PROFILES.low;
  const price = n(token?.price);
  const quantity = n(position?.quantity);
  const cost = n(position?.cost);
  if (price <= 0 || quantity <= 0 || cost <= 0) {
    return { action: 'HOLD', reason: 'A valid live price and position cost are required to evaluate an exit.' };
  }
  const entryPrice = cost / quantity;
  const previousPrice = n(position.lastPrice) || entryPrice;
  const peakPrice = Math.max(n(position.peakPrice) || entryPrice, price);
  const pnlPct = (price / entryPrice - 1) * 100;
  const cycleChangePct = (price / previousPrice - 1) * 100;
  const drawdownFromPeakPct = (price / peakPrice - 1) * 100;
  const hasHourlyFlow = n(token.buys1h) + n(token.sells1h) > 0;
  const buyCount = hasHourlyFlow ? n(token.buys1h) : n(token.buys24h);
  const sellCount = hasHourlyFlow ? n(token.sells1h) : n(token.sells24h);
  const sellPressure = buyCount > 0 ? sellCount / buyCount : (sellCount > 0 ? 99 : 1);
  const liquidity = n(token.liquidity);
  const previousLiquidity = n(position?.token?.liquidity);
  const hourlyChange = token.change1h !== null && token.change1h !== undefined && Number.isFinite(Number(token.change1h))
    ? Number(token.change1h) : cycleChangePct;

  let reason = '';
  if (pnlPct <= -profile.stopLossPct) reason = `Hard stop-loss: position is ${pnlPct.toFixed(2)}% from its average entry.`;
  else if (pnlPct >= profile.takeProfitPct) reason = `Take-profit target reached at +${pnlPct.toFixed(2)}%.`;
  else if (((peakPrice / entryPrice) - 1) * 100 >= profile.trailingActivationPct && drawdownFromPeakPct <= -profile.trailingDropPct) {
    reason = `Trailing exit: price fell ${Math.abs(drawdownFromPeakPct).toFixed(2)}% from its observed peak.`;
  } else if (hourlyChange <= profile.momentumDropPct && sellPressure >= profile.sellPressure) {
    reason = `Momentum reversal: 1h price movement is ${hourlyChange.toFixed(2)}% and recent sells are ${sellPressure.toFixed(2)}x buys.`;
  } else if (previousLiquidity > 0 && liquidity > 0 && liquidity <= previousLiquidity * 0.55) {
    reason = `Liquidity shock: reported pool liquidity fell ${(100 - (liquidity / previousLiquidity * 100)).toFixed(1)}% since the last observation.`;
  } else if (liquidity > 0 && liquidity < profile.minLiquidity * 0.35) {
    reason = 'Liquidity deterioration: reported pool liquidity fell below the safety threshold.';
  }

  return {
    action: reason ? 'SELL' : 'HOLD',
    reason: reason || 'No exit condition is active; continue monitoring.',
    pnlPct,
    cycleChangePct,
    drawdownFromPeakPct,
    peakPrice,
    lastPrice: price,
    sellPressure
  };
}
