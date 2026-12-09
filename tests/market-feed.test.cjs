const test = require('node:test');
const assert = require('node:assert/strict');
const { mapPumpSwapPools, filterPumpSwapNewPools, fetchHeldPoolSnapshots, fetchMemeMarkets, fetchPoolOhlcv, mapGeckoPools, extractProfileRows, mapDexScreenerPair, classifyMemeCandidate } = require('../electron/market-feed.cjs');

const tokenMint = 'TokenMint1111111111111111111111111111111111';
const poolAddress = 'PoolAddress11111111111111111111111111111111';
const solMint = 'So11111111111111111111111111111111111111112';

function samplePoolPayload() {
  return {
    data: [{
      id: `solana_${poolAddress}`,
      type: 'pool',
      attributes: {
        address: poolAddress,
        pool_created_at: '2026-12-08T12:00:00Z',
        base_token_price_usd: '0.00042',
        quote_token_price_usd: '145',
        price_change_percentage: { h1: '-3.2', h24: '12.5' },
        volume_usd: { h24: '25000' },
        transactions: { h1: { buys: 7, sells: 12 }, h24: { buys: 120, sells: 80 } },
        reserve_in_usd: '18000',
        fdv_usd: '420000'
      },
      relationships: {
        base_token: { data: { id: `solana_${tokenMint}`, type: 'token' } },
        quote_token: { data: { id: `solana_${solMint}`, type: 'token' } },
        dex: { data: { id: 'pumpswap', type: 'dex' } }
      }
    }],
    included: [
      { id: `solana_${tokenMint}`, type: 'token', attributes: { address: tokenMint, name: 'Test Coin', symbol: 'TEST', image_url: null } },
      { id: `solana_${solMint}`, type: 'token', attributes: { address: solMint, name: 'Wrapped SOL', symbol: 'SOL' } },
      { id: 'pumpswap', type: 'dex', attributes: { name: 'PumpSwap' } }
    ]
  };
}

test('filters new pools to PumpSwap DEX only', () => {
  const payload = samplePoolPayload();
  payload.data.push({ id: 'solana_other', relationships: { dex: { data: { id: 'raydium', type: 'dex' } } } });
  const filtered = filterPumpSwapNewPools(payload);
  assert.equal(filtered.data.length, 1);
  assert.equal(filtered.data[0].relationships.dex.data.id, 'pumpswap');
});

test('maps a live PumpSwap pool into a tradeable scanner record', () => {
  const [token] = mapPumpSwapPools(samplePoolPayload(), Date.parse('2026-12-08T12:30:00Z'));
  assert.equal(token.address, tokenMint);
  assert.equal(token.name, 'Test Coin');
  assert.equal(token.symbol, 'TEST');
  assert.equal(token.price, 0.00042);
  assert.equal(token.volume, 25000);
  assert.equal(token.liquidity, 18000);
  assert.equal(token.txns24h, 200);
  assert.equal(token.change1h, -3.2);
  assert.equal(token.buys1h, 7);
  assert.equal(token.sells1h, 12);
  assert.equal(token.tokenUrl, `https://pump.fun/coin/${tokenMint}`);
  assert.equal(token.networkId, 'solana');
  assert.equal(token.chainName, 'Solana');
  assert.equal(token.source, 'PumpSwap');
});


test('refreshes an open PumpSwap position directly when it is absent from the main market list', async () => {
  const previousFetch = global.fetch;
  const payload = samplePoolPayload();
  global.fetch = async (url) => {
    assert.match(url, new RegExp(`/pools/${poolAddress}`));
    return new Response(JSON.stringify({ data: payload.data[0], included: payload.included }), {
      status: 200,
      headers: { 'content-type': 'application/json' }
    });
  };
  try {
    const snapshots = await fetchHeldPoolSnapshots([
      { id: tokenMint, address: tokenMint, poolAddress }
    ], [], Date.parse('2026-12-08T12:30:00Z'));
    assert.equal(snapshots.length, 1);
    assert.equal(snapshots[0].id, tokenMint);
    assert.equal(snapshots[0].price, 0.00042);
  } finally {
    global.fetch = previousFetch;
  }
});


test('maps a Base chain GeckoTerminal pool without assuming Solana', () => {
  const payload = {
    data: [{
      id: 'base_0xpool',
      attributes: {
        address: '0xpool',
        base_token_price_usd: '0.00012',
        quote_token_price_usd: '3400',
        price_change_percentage: { h1: '2.1', h24: '18.4' },
        volume_usd: { h24: '45000' },
        transactions: { h1: { buys: 18, sells: 8 }, h24: { buys: 180, sells: 90 } },
        reserve_in_usd: '55000',
        fdv_usd: '1200000'
      },
      relationships: {
        base_token: { data: { id: 'base_0xmemecoin', type: 'token' } },
        quote_token: { data: { id: 'base_0xweth', type: 'token' } },
        dex: { data: { id: 'uniswap-v3', type: 'dex' } }
      }
    }],
    included: [
      { id: 'base_0xmemecoin', type: 'token', attributes: { address: '0xmemecoin', name: 'Pepe Rocket', symbol: 'PEPE' } },
      { id: 'base_0xweth', type: 'token', attributes: { address: '0xweth', name: 'Wrapped Ether', symbol: 'WETH' } },
      { id: 'uniswap-v3', type: 'dex', attributes: { name: 'Uniswap V3' } }
    ]
  };
  const [token] = mapGeckoPools(payload, 'GeckoTerminal new pool', Date.now());
  assert.equal(token.networkId, 'base');
  assert.equal(token.chainName, 'Base');
  assert.equal(token.id, 'base:0xmemecoin');
  assert.equal(token.price, 0.00012);
  assert.equal(token.memeCandidate, true);
  assert.match(token.poolUrl, /geckoterminal\.com\/base\/pools\/0xpool/);
});

test('extracts cross-chain token profiles and merges discovery metadata', () => {
  const profiles = extractProfileRows([
    { chainId: 'base', tokenAddress: '0xabc', description: 'A community meme coin', url: 'https://dexscreener.com/base/0xabc' }
  ], 'Latest token profile');
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].networkId, 'base');
  assert.equal(profiles[0].discoverySource, 'Latest token profile');
  assert.equal(classifyMemeCandidate('Pepe Rocket', 'PEPE', 'A community meme coin').memeCandidate, true);
});

test('maps a DexScreener pair and keeps chain-specific token identifiers', () => {
  const profile = {
    chainId: 'base', networkId: 'base', address: '0xabc', description: 'Pepe community token',
    profileUrl: 'https://dexscreener.com/base/0xabc', icon: null, discoverySource: 'Latest token profile'
  };
  const token = mapDexScreenerPair({
    chainId: 'base', pairAddress: '0xpair', dexId: 'uniswap',
    url: 'https://dexscreener.com/base/0xpair',
    baseToken: { address: '0xabc', name: 'Pepe Base', symbol: 'PEPE' },
    priceUsd: '0.0002', priceChange: { h1: '3', h24: '12' },
    volume: { h24: '80000' }, liquidity: { usd: '90000' },
    txns: { h1: { buys: 30, sells: 12 }, h24: { buys: 300, sells: 100 } },
    pairCreatedAt: Date.now() - 3_600_000, fdv: '2000000'
  }, profile, Date.now());
  assert.equal(token.id, 'base:0xabc');
  assert.equal(token.provider, 'DexScreener');
  assert.equal(token.price, 0.0002);
  assert.equal(token.chainName, 'Base');
  assert.equal(token.memeCandidate, true);
});


test('builds a combined multi-chain discovery universe from GeckoTerminal and DexScreener', async () => {
  const previousFetch = global.fetch;
  const solanaPayload = samplePoolPayload();
  const baseProfile = [{
    chainId: 'base', tokenAddress: '0xabc', description: 'Pepe community meme token',
    url: 'https://dexscreener.com/base/0xabc', icon: null, links: []
  }];
  global.fetch = async (url) => {
    const value = String(url);
    if (value.includes('/networks/trending_pools') || value.includes('/networks/new_pools')) {
      return new Response(JSON.stringify(solanaPayload), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (value.includes('/token-profiles/latest/v1')) {
      return new Response(JSON.stringify(baseProfile), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (value.includes('/token-boosts/latest/v1') || value.includes('/token-boosts/top/v1')) {
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (value.includes('/tokens/v1/base/')) {
      return new Response(JSON.stringify([{
        chainId: 'base', pairAddress: '0xpair', dexId: 'uniswap', url: 'https://dexscreener.com/base/0xpair',
        baseToken: { address: '0xabc', name: 'Pepe Base', symbol: 'PEPE' },
        priceUsd: '0.0002', priceChange: { h1: '2', h24: '10' }, volume: { h24: '50000' },
        liquidity: { usd: '40000' }, txns: { h1: { buys: 20, sells: 8 }, h24: { buys: 200, sells: 80 } },
        pairCreatedAt: Date.now() - 3_600_000, fdv: '2000000'
      }]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected market endpoint: ${value}`);
  };
  try {
    const result = await fetchMemeMarkets([]);
    assert.equal(result.ok, true);
    assert.equal(result.provider, 'GeckoTerminal + DexScreener');
    assert.ok(result.tokens.some((token) => token.networkId === 'solana'));
    assert.ok(result.tokens.some((token) => token.networkId === 'base'));
    assert.ok(result.networks.includes('Solana'));
    assert.ok(result.networks.includes('Base'));
    assert.ok(result.coverage.memeCandidates >= 1);
  } finally {
    global.fetch = previousFetch;
  }
});


test('keeps the last good candles during GeckoTerminal 429 and does not run fallback lookups', async () => {
  const previousFetch = global.fetch;
  const previousNow = Date.now;
  const startedAt = previousNow();
  let successfulFetches = 0;
  let rateLimitedFetches = 0;
  const poolPayload = samplePoolPayload();
  const candlePayload = {
    data: {
      attributes: {
        ohlcv_list: [
          [startedAt / 1000 - 600, 0.0004, 0.0005, 0.0003, 0.00045, 1200],
          [startedAt / 1000 - 300, 0.00045, 0.00055, 0.0004, 0.0005, 1800]
        ]
      }
    }
  };

  global.fetch = async (url) => {
    const value = String(url);
    successfulFetches += 1;
    if (value.includes(`/pools/${poolAddress}?`)) {
      return new Response(JSON.stringify({ data: poolPayload.data[0], included: poolPayload.included }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
    if (value.includes('/ohlcv/minute')) {
      return new Response(JSON.stringify(candlePayload), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
    throw new Error(`Unexpected chart endpoint: ${value}`);
  };

  try {
    const input = { networkId: 'solana', poolAddress, tokenAddress: tokenMint, interval: '5m' };
    const first = await fetchPoolOhlcv(input);
    assert.equal(first.ok, true);
    assert.equal(first.candles.length, 2);
    assert.equal(first.stale, false);

    const cached = await fetchPoolOhlcv(input);
    assert.equal(cached.cached, true);
    assert.equal(successfulFetches, 2);

    Date.now = () => startedAt + 76_000;
    global.fetch = async (url) => {
      rateLimitedFetches += 1;
      assert.match(String(url), new RegExp(`/pools/${poolAddress}\\?`));
      return new Response('rate limited', {
        status: 429,
        headers: { 'retry-after': '120' }
      });
    };

    const stale = await fetchPoolOhlcv(input);
    assert.equal(stale.ok, true);
    assert.equal(stale.stale, true);
    assert.equal(stale.cached, true);
    assert.deepEqual(stale.candles, first.candles);
    assert.match(stale.warning, /last successfully loaded candles/i);
    assert.equal(rateLimitedFetches, 1);

    const duringCooldown = await fetchPoolOhlcv(input);
    assert.equal(duringCooldown.stale, true);
    assert.deepEqual(duringCooldown.candles, first.candles);
    assert.equal(rateLimitedFetches, 1);
  } finally {
    global.fetch = previousFetch;
    Date.now = previousNow;
  }
});
