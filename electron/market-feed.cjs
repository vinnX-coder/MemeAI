const GECKO_API_BASE = 'https://api.geckoterminal.com/api/v2';
const DEXSCREENER_API_BASE = 'https://api.dexscreener.com';
const CACHE_TTL_MS = 60_000;
const MAX_DEXSCREENER_BATCHES = 16;

let cachedResult = null;
let lastAttemptAt = 0;
const ohlcvCache = new Map();
const OHLCV_CACHE_TTL_MS = 75_000;
const OHLCV_STALE_TTL_MS = 15 * 60_000;
let geckoRateLimitedUntil = 0;
const ohlcvInflight = new Map();

const NETWORK_NAMES = {
  solana: 'Solana',
  eth: 'Ethereum',
  ethereum: 'Ethereum',
  base: 'Base',
  bsc: 'BNB Chain',
  arbitrum: 'Arbitrum',
  optimism: 'Optimism',
  polygon_pos: 'Polygon',
  polygon: 'Polygon',
  avax: 'Avalanche',
  avalanche: 'Avalanche',
  'sui-network': 'Sui',
  sui: 'Sui',
  ton: 'TON',
  tron: 'TRON',
  aptos: 'Aptos',
  mantle: 'Mantle',
  linea: 'Linea',
  zksync: 'zkSync',
  sonic: 'Sonic',
  monad: 'Monad',
  hyperevm: 'HyperEVM',
  robinhood: 'Robinhood Chain',
  stable: 'Stable',
  fogo: 'Fogo',
  blast: 'Blast',
  scroll: 'Scroll',
  opbnb: 'opBNB',
  cronos: 'Cronos',
  fantom: 'Fantom',
  celo: 'Celo',
  gnosis: 'Gnosis'
};

const DEX_TO_GECKO_NETWORK = {
  ethereum: 'eth',
  polygon: 'polygon_pos',
  avalanche: 'avax',
  sui: 'sui-network'
};

const QUOTE_SYMBOLS = new Set([
  'SOL', 'WSOL', 'USDC', 'USDT', 'USDE', 'USDS', 'DAI', 'USDBC', 'USDB',
  'ETH', 'WETH', 'WBTC', 'BTC', 'BNB', 'WBNB', 'AVAX', 'WAVAX', 'MATIC', 'WMATIC',
  'POL', 'FTM', 'WFTM', 'OP', 'WOP', 'ARB', 'SUI', 'WSUI', 'TON', 'WTON', 'TRX',
  'WTRX', 'APT', 'WAPT', 'MNT', 'WMNT', 'CELO', 'WCELO', 'CRO', 'WCRO'
]);

const MEME_TERMS = [
  'meme', 'pepe', 'doge', 'dogecoin', 'shib', 'shiba', 'bonk', 'floki', 'inu', 'wif',
  'cat', 'frog', 'wojak', 'trump', 'elon', 'mog', 'popcat', 'pnut', 'giga', 'goat',
  'chad', 'degen', 'ape', 'penguin', 'turtle', 'hamster', 'dog', 'frog', 'moonshot'
];

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeAddress(address, networkId) {
  const value = String(address || '').trim();
  // EVM-style addresses are case-insensitive. Solana and other base58 addresses are not.
  return ['eth', 'ethereum', 'base', 'bsc', 'arbitrum', 'optimism', 'polygon', 'polygon_pos', 'avax', 'avalanche', 'linea', 'mantle', 'zksync', 'blast', 'scroll', 'opbnb', 'cronos', 'fantom', 'celo', 'gnosis', 'sonic', 'hyperevm'].includes(networkId)
    ? value.toLowerCase() : value;
}

function canonicalNetworkId(networkId) {
  const value = String(networkId || '').toLowerCase();
  return DEX_TO_GECKO_NETWORK[value] || value;
}

function networkFromResourceId(resourceId) {
  const id = String(resourceId || '');
  const candidates = Object.keys(NETWORK_NAMES).sort((a, b) => b.length - a.length);
  for (const networkId of candidates) {
    if (id.startsWith(`${networkId}_`)) return canonicalNetworkId(networkId);
  }
  // Pool/resource IDs use network_id + '_' + an EVM or base58 address.
  const addressMatch = id.match(/^(.+?)_(0x[a-fA-F0-9]{16,}|[1-9A-HJ-NP-Za-km-z]{32,})$/);
  if (addressMatch) return canonicalNetworkId(addressMatch[1]);
  return canonicalNetworkId(id.includes('_') ? id.slice(0, id.indexOf('_')) : '');
}

function getAddress(tokenResource) {
  if (!tokenResource) return '';
  const direct = tokenResource.attributes?.address;
  if (direct) return direct;
  const id = String(tokenResource.id || '');
  const networkId = networkFromResourceId(id);
  return networkId && id.startsWith(`${networkId}_`) ? id.slice(networkId.length + 1) : id.slice(id.indexOf('_') + 1);
}

function getMarketSignal({ liquidityUsd, volume24h, transactions24h }) {
  if (liquidityUsd < 5_000) return 'Thin liquidity';
  if (liquidityUsd < 20_000 || volume24h < 1_000 || transactions24h < 20) return 'Limited activity';
  return 'Active market';
}

function classifyMemeCandidate(name, symbol, description = '', source = '') {
  const nameText = String(name || '').toLowerCase();
  const symbolText = String(symbol || '').toLowerCase();
  const descriptionText = String(description || '').toLowerCase();
  const sourceText = String(source || '').toLowerCase();
  const haystack = `${nameText} ${symbolText} ${descriptionText}`;
  const matched = MEME_TERMS.filter((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const expression = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    return expression.test(haystack);
  });
  let score = Math.min(95, matched.length * 22);
  if (/pump\.fun|moonshot|letsbonk|bonk|launchpad/i.test(`${descriptionText} ${sourceText}`)) score = Math.min(100, score + 25);
  if (descriptionText.includes('meme') || descriptionText.includes('community token')) score = Math.min(100, score + 20);
  const label = score >= 35 ? 'Meme candidate' : score >= 15 ? 'Possible meme' : 'Unclassified';
  return { memeScore: score, memeCandidate: score >= 15, memeLabel: label, memeEvidence: matched.slice(0, 4) };
}

function mapGeckoPools(payload, discoverySource, now = Date.now()) {
  const included = new Map((Array.isArray(payload?.included) ? payload.included : [])
    .filter((item) => item?.type === 'token' || item?.type === 'dex')
    .map((item) => [item.id, item]));
  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const seen = new Set();
  const tokens = [];

  for (const pool of rows) {
    const attributes = pool?.attributes || {};
    const relationships = pool?.relationships || {};
    const baseId = relationships.base_token?.data?.id;
    const quoteId = relationships.quote_token?.data?.id;
    const baseToken = included.get(baseId);
    const quoteToken = included.get(quoteId);
    const networkId = networkFromResourceId(baseId || quoteId || pool.id);
    if (!networkId || !baseToken || !quoteToken) continue;

    const baseAddress = getAddress(baseToken);
    const quoteAddress = getAddress(quoteToken);
    const baseSymbol = String(baseToken.attributes?.symbol || '').toUpperCase();
    const quoteSymbol = String(quoteToken.attributes?.symbol || '').toUpperCase();
    const baseIsQuoteAsset = QUOTE_SYMBOLS.has(baseSymbol);
    const quoteIsQuoteAsset = QUOTE_SYMBOLS.has(quoteSymbol);
    if (baseIsQuoteAsset && quoteIsQuoteAsset) continue;

    let tokenResource = baseToken;
    let tokenPrice = numberOrZero(attributes.base_token_price_usd);
    if (baseIsQuoteAsset && !quoteIsQuoteAsset) {
      tokenResource = quoteToken;
      tokenPrice = numberOrZero(attributes.quote_token_price_usd);
    }

    const tokenAddress = getAddress(tokenResource);
    if (!tokenAddress) continue;
    const normalizedAddress = normalizeAddress(tokenAddress, networkId);
    const id = `${networkId}:${normalizedAddress}`;
    if (seen.has(id)) continue;

    const tokenAttributes = tokenResource.attributes || {};
    const liquidityUsd = numberOrZero(attributes.reserve_in_usd);
    const volume24h = numberOrZero(attributes.volume_usd?.h24);
    const buys24h = numberOrZero(attributes.transactions?.h24?.buys);
    const sells24h = numberOrZero(attributes.transactions?.h24?.sells);
    const buys1h = numberOrZero(attributes.transactions?.h1?.buys);
    const sells1h = numberOrZero(attributes.transactions?.h1?.sells);
    const txns24h = buys24h + sells24h;
    const createdAt = attributes.pool_created_at || null;
    const createdTime = createdAt ? Date.parse(createdAt) : NaN;
    const ageMinutes = Number.isFinite(createdTime) ? Math.max(0, (now - createdTime) / 60_000) : null;
    const poolAddress = attributes.address || String(pool.id || '').slice(String(pool.id || '').indexOf('_') + 1);
    const dexResource = included.get(relationships.dex?.data?.id);
    const dexName = dexResource?.attributes?.name || relationships.dex?.data?.id || 'DEX';
    const name = tokenAttributes.name || 'Unknown token';
    const symbol = tokenAttributes.symbol || 'UNKNOWN';
    const classification = classifyMemeCandidate(name, symbol, tokenAttributes.description || '', dexName);
    const colorIndex = tokenAddress.charCodeAt(tokenAddress.length - 1) % 5;
    const colors = ['#A78BFA', '#77D6B0', '#64B5F6', '#F6B96B', '#F08B9B'];
    const chainName = NETWORK_NAMES[networkId] || networkId;

    seen.add(id);
    tokens.push({
      id,
      address: tokenAddress,
      normalizedAddress,
      networkId,
      chainId: networkId,
      chainName,
      name,
      symbol,
      description: String(tokenAttributes.description || '').slice(0, 800),
      price: tokenPrice,
      change: numberOrZero(attributes.price_change_percentage?.h24),
      change1h: numberOrZero(attributes.price_change_percentage?.h1),
      volume: volume24h,
      liquidity: liquidityUsd,
      buys24h,
      sells24h,
      buys1h,
      sells1h,
      txns24h,
      ageMinutes,
      createdAt,
      signal: getMarketSignal({ liquidityUsd, volume24h, transactions24h: txns24h }),
      imageUrl: tokenAttributes.image_url || null,
      color: colors[colorIndex],
      initials: String(symbol).slice(0, 1).toUpperCase(),
      poolAddress,
      tokenUrl: networkId === 'solana' && /pump.?swap/i.test(String(dexName))
        ? `https://pump.fun/coin/${encodeURIComponent(tokenAddress)}`
        : `https://www.geckoterminal.com/${networkId}/tokens/${encodeURIComponent(tokenAddress)}`,
      poolUrl: poolAddress ? `https://www.geckoterminal.com/${networkId}/pools/${encodeURIComponent(poolAddress)}` : null,
      source: dexName,
      provider: 'GeckoTerminal',
      dexChainId: networkId,
      marketCap: numberOrZero(attributes.market_cap_usd || attributes.fdv_usd),
      discoverySources: [discoverySource],
      ...classification
    });
  }
  return tokens.filter((token) => token.price > 0 && token.poolAddress);
}


function filterPumpSwapNewPools(payload) {
  const dexes = new Map((Array.isArray(payload?.included) ? payload.included : [])
    .filter((item) => item?.type === 'dex')
    .map((item) => [item.id, item]));
  const data = (Array.isArray(payload?.data) ? payload.data : []).filter((pool) => {
    const dexId = pool?.relationships?.dex?.data?.id || '';
    const dexName = dexes.get(dexId)?.attributes?.name || '';
    return String(dexId).toLowerCase() === 'pumpswap' || /pumpswap/i.test(String(dexName));
  });
  return { ...payload, data };
}

function extractProfileRows(payload, source) {
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [];
  return rows.map((row) => ({
    chainId: String(row?.chainId || '').toLowerCase(),
    networkId: canonicalNetworkId(row?.chainId),
    address: String(row?.tokenAddress || ''),
    icon: row?.icon || null,
    description: String(row?.description || '').slice(0, 800),
    profileUrl: row?.url || null,
    discoverySource: source,
    sourceText: [row?.description, row?.url, ...(Array.isArray(row?.links) ? row.links.map((link) => link?.url || link?.label) : [])].filter(Boolean).join(' ')
  })).filter((row) => row.chainId && row.address);
}

function mapDexScreenerPair(pair, profile, now = Date.now()) {
  const chainId = String(pair?.chainId || profile?.chainId || '').toLowerCase();
  const networkId = canonicalNetworkId(chainId);
  const baseToken = pair?.baseToken || {};
  const tokenAddress = String(baseToken.address || '');
  if (!networkId || !tokenAddress || !profile) return null;
  const normalizedAddress = normalizeAddress(tokenAddress, networkId);
  if (normalizedAddress !== normalizeAddress(profile.address, networkId)) return null;

  const price = numberOrZero(pair.priceUsd);
  const liquidityUsd = numberOrZero(pair.liquidity?.usd);
  const volume24h = numberOrZero(pair.volume?.h24);
  const buys24h = numberOrZero(pair.txns?.h24?.buys);
  const sells24h = numberOrZero(pair.txns?.h24?.sells);
  const buys1h = numberOrZero(pair.txns?.h1?.buys);
  const sells1h = numberOrZero(pair.txns?.h1?.sells);
  const txns24h = buys24h + sells24h;
  const createdTime = numberOrZero(pair.pairCreatedAt);
  const ageMinutes = createdTime > 0 ? Math.max(0, (now - createdTime) / 60_000) : null;
  const name = baseToken.name || 'Unknown token';
  const symbol = baseToken.symbol || 'UNKNOWN';
  const description = profile.description || '';
  const source = pair.dexId || 'DEX';
  const classification = classifyMemeCandidate(name, symbol, `${description} ${profile.sourceText || ''}`, source);
  const colorIndex = tokenAddress.charCodeAt(tokenAddress.length - 1) % 5;
  const colors = ['#A78BFA', '#77D6B0', '#64B5F6', '#F6B96B', '#F08B9B'];
  const tokenUrl = `https://dexscreener.com/${chainId}/${encodeURIComponent(tokenAddress)}`;
  return {
    id: `${networkId}:${normalizedAddress}`,
    address: tokenAddress,
    normalizedAddress,
    networkId,
    chainId,
    chainName: NETWORK_NAMES[networkId] || NETWORK_NAMES[chainId] || chainId,
    name,
    symbol,
    description,
    price,
    change: numberOrZero(pair.priceChange?.h24),
    change1h: numberOrZero(pair.priceChange?.h1),
    volume: volume24h,
    liquidity: liquidityUsd,
    buys24h,
    sells24h,
    buys1h,
    sells1h,
    txns24h,
    ageMinutes,
    createdAt: createdTime ? new Date(createdTime).toISOString() : null,
    signal: getMarketSignal({ liquidityUsd, volume24h, transactions24h: txns24h }),
    imageUrl: profile.icon || pair.info?.imageUrl || null,
    color: colors[colorIndex],
    initials: String(symbol).slice(0, 1).toUpperCase(),
    poolAddress: pair.pairAddress || '',
    tokenUrl: profile.profileUrl || tokenUrl,
    poolUrl: pair.url || tokenUrl,
    source,
    provider: 'DexScreener',
    dexChainId: chainId,
    marketCap: numberOrZero(pair.marketCap || pair.fdv),
    discoverySources: [profile.discoverySource || 'DexScreener profile'],
    ...classification
  };
}

async function fetchJson(url, provider = 'GeckoTerminal') {
  if (provider.includes('GeckoTerminal') && Date.now() < geckoRateLimitedUntil) {
    const waitMs = geckoRateLimitedUntil - Date.now();
    const error = new Error(`${provider} is in its rate-limit cooldown. Retry in about ${Math.ceil(waitMs / 1_000)} seconds.`);
    error.status = 429;
    error.retryAfterMs = waitMs;
    throw error;
  }
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json;version=20230203',
      'User-Agent': 'MemeAI-Desktop/0.2.4'
    },
    signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) {
    if (response.status === 429 && provider.includes('GeckoTerminal')) {
      const retryAfter = response.headers?.get?.('retry-after');
      const retryAfterSeconds = Number(retryAfter);
      const retryAfterDate = Date.parse(retryAfter);
      const retryAfterMs = retryAfter && Number.isFinite(retryAfterSeconds)
        ? Math.max(1_000, retryAfterSeconds * 1_000)
        : retryAfter && Number.isFinite(retryAfterDate)
          ? Math.max(1_000, retryAfterDate - Date.now())
          : 60_000;
      geckoRateLimitedUntil = Math.max(geckoRateLimitedUntil, Date.now() + retryAfterMs);
      const error = new Error(`${provider} rate-limited the request. Retry in about ${Math.ceil(retryAfterMs / 1_000)} seconds.`);
      error.status = 429;
      error.retryAfterMs = retryAfterMs;
      throw error;
    }
    const error = new Error(`${provider} returned HTTP ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}


const OHLCV_INTERVALS = {
  '5m': { timeframe: 'minute', aggregate: 5 },
  '15m': { timeframe: 'minute', aggregate: 15 },
  '1h': { timeframe: 'hour', aggregate: 1 },
  '4h': { timeframe: 'hour', aggregate: 4 },
  '1d': { timeframe: 'day', aggregate: 1 }
};

function mapOhlcvRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => {
    if (!Array.isArray(row) || row.length < 6) return null;
    const [time, open, high, low, close, volume] = row.map(Number);
    if (![time, open, high, low, close, volume].every(Number.isFinite)) return null;
    if (time <= 0 || open <= 0 || high <= 0 || low <= 0 || close <= 0) return null;
    if (high < Math.max(open, close, low) || low > Math.min(open, close, high)) return null;
    return { time, open, high, low, close, volume: Math.max(0, volume) };
  }).filter(Boolean).sort((a, b) => a.time - b.time);
}

async function fetchPoolOhlcv(input = {}) {
  const networkId = canonicalNetworkId(String(input.networkId || '').trim());
  const poolAddress = String(input.poolAddress || '').trim();
  const tokenAddress = String(input.tokenAddress || '').trim();
  const interval = String(input.interval || '5m');
  const intervalSpec = OHLCV_INTERVALS[interval];

  if (!networkId || !Object.prototype.hasOwnProperty.call(NETWORK_NAMES, networkId)) {
    throw new Error('This token network is not currently supported by the GeckoTerminal chart feed.');
  }
  if (!poolAddress || poolAddress.length > 180 || !tokenAddress || tokenAddress.length > 180) {
    throw new Error('A valid pool address and token address are required for chart history.');
  }
  if (!intervalSpec) throw new Error('Unsupported chart interval. Choose 5m, 15m, 1h, 4h or 1d.');

  const cacheKey = [networkId, poolAddress, tokenAddress, interval].join(':');
  const cached = ohlcvCache.get(cacheKey);
  const now = Date.now();
  if (cached && now - cached.fetchedAt < OHLCV_CACHE_TTL_MS) {
    return { ...cached.result, cached: true, stale: false };
  }

  const inFlight = ohlcvInflight.get(cacheKey);
  if (inFlight) return inFlight;

  const staleCachedResult = (reason) => {
    if (!cached || Date.now() - cached.fetchedAt > OHLCV_STALE_TTL_MS) return null;
    return {
      ...cached.result,
      cached: true,
      stale: true,
      warning: `${reason} Showing the last successfully loaded candles.`
    };
  };

  const request = (async () => {
    if (Date.now() < geckoRateLimitedUntil) {
      const waitMs = geckoRateLimitedUntil - Date.now();
      const message = `GeckoTerminal is rate-limiting chart requests. Retry in about ${Math.ceil(waitMs / 1_000)} seconds.`;
      const stale = staleCachedResult(message);
      if (stale) return stale;
      const error = new Error(message);
      error.status = 429;
      error.retryAfterMs = waitMs;
      throw error;
    }

    const requestPoolCandles = async (candidatePoolAddress) => {
      const poolUrl = GECKO_API_BASE + '/networks/' + encodeURIComponent(networkId) +
        '/pools/' + encodeURIComponent(candidatePoolAddress) + '?include=base_token,quote_token';
      const poolPayload = await fetchJson(poolUrl, 'GeckoTerminal pool lookup');
      const pool = poolPayload?.data;
      const included = new Map((Array.isArray(poolPayload?.included) ? poolPayload.included : []).map((item) => [item.id, item]));
      const baseId = pool?.relationships?.base_token?.data?.id;
      const quoteId = pool?.relationships?.quote_token?.data?.id;
      const baseAddress = getAddress(included.get(baseId));
      const quoteAddress = getAddress(included.get(quoteId));
      const target = normalizeAddress(tokenAddress, networkId);
      const tokenSide = normalizeAddress(baseAddress, networkId) === target
        ? 'base'
        : normalizeAddress(quoteAddress, networkId) === target
          ? 'quote'
          : null;
      if (!tokenSide) throw new Error('The selected token is not one of the assets in this indexed pool.');

      const url = GECKO_API_BASE + '/networks/' + encodeURIComponent(networkId) +
        '/pools/' + encodeURIComponent(candidatePoolAddress) + '/ohlcv/' + intervalSpec.timeframe +
        '?aggregate=' + intervalSpec.aggregate + '&limit=120&currency=usd&token=' +
        tokenSide + '&include_empty_intervals=false';
      const payload = await fetchJson(url, 'GeckoTerminal chart');
      const rows = payload?.data?.attributes?.ohlcv_list;
      const candles = mapOhlcvRows(rows);
      if (candles.length < 2) throw new Error('GeckoTerminal has not indexed enough candle history for this pool and interval yet.');
      return candles;
    };

    let resolvedPoolAddress = poolAddress;
    let candles;
    let usedFallbackPool = false;
    try {
      candles = await requestPoolCandles(poolAddress);
    } catch (primaryError) {
      // A 429 is a provider-wide cooldown signal. Do not worsen it with another lookup.
      if (primaryError?.status === 429 || Date.now() < geckoRateLimitedUntil) {
        const stale = staleCachedResult(primaryError.message);
        if (stale) return stale;
        throw primaryError;
      }

      try {
        const poolsUrl = GECKO_API_BASE + '/networks/' + encodeURIComponent(networkId) +
          '/tokens/' + encodeURIComponent(tokenAddress) + '/pools?page=1&include=base_token,quote_token,dex';
        const poolPayload = await fetchJson(poolsUrl, 'GeckoTerminal token-pools lookup');
        const target = normalizeAddress(tokenAddress, networkId);
        const candidates = mapGeckoPools(poolPayload, 'Chart pool discovery')
          .filter((token) => normalizeAddress(token.address, networkId) === target && token.poolAddress && token.poolAddress !== poolAddress)
          .sort((a, b) => b.liquidity - a.liquidity);
        if (!candidates.length) throw primaryError;
        resolvedPoolAddress = candidates[0].poolAddress;
        candles = await requestPoolCandles(resolvedPoolAddress);
        usedFallbackPool = true;
      } catch (fallbackError) {
        const finalError = fallbackError?.status === 429 ? fallbackError : primaryError;
        const stale = staleCachedResult(finalError.message || 'Candlestick history is temporarily unavailable.');
        if (stale) return stale;
        throw new Error(finalError?.message || 'Candlestick history is unavailable for this token.');
      }
    }

    const fetchedAt = Date.now();
    const result = {
      ok: true, networkId, requestedPoolAddress: poolAddress, resolvedPoolAddress,
      tokenAddress, interval, provider: 'GeckoTerminal', usedFallbackPool,
      candles, fetchedAt, fetchedAtIso: new Date(fetchedAt).toISOString(), cached: false, stale: false
    };
    ohlcvCache.set(cacheKey, { fetchedAt, result });
    return result;
  })();

  ohlcvInflight.set(cacheKey, request);
  try {
    return await request;
  } finally {
    if (ohlcvInflight.get(cacheKey) === request) ohlcvInflight.delete(cacheKey);
  }
}
async function fetchDexScreenerUniverse(now) {
  const discoveryEndpoints = [
    { url: `${DEXSCREENER_API_BASE}/token-profiles/latest/v1`, source: 'Latest token profile' },
    { url: `${DEXSCREENER_API_BASE}/token-boosts/latest/v1`, source: 'Recently boosted' },
    { url: `${DEXSCREENER_API_BASE}/token-boosts/top/v1`, source: 'Top active boosts' }
  ];
  const discoveryResults = await Promise.allSettled(discoveryEndpoints.map((item) => fetchJson(item.url, 'DexScreener')));
  const profilesByKey = new Map();
  for (let index = 0; index < discoveryResults.length; index += 1) {
    const result = discoveryResults[index];
    if (result.status !== 'fulfilled') continue;
    for (const profile of extractProfileRows(result.value, discoveryEndpoints[index].source)) {
      const key = `${profile.networkId}:${normalizeAddress(profile.address, profile.networkId)}`;
      const previous = profilesByKey.get(key);
      if (previous) {
        previous.discoverySource = [...new Set([previous.discoverySource, profile.discoverySource])].join(' + ');
        if (!previous.description && profile.description) previous.description = profile.description;
        if (!previous.icon && profile.icon) previous.icon = profile.icon;
        if (!previous.profileUrl && profile.profileUrl) previous.profileUrl = profile.profileUrl;
        previous.sourceText = `${previous.sourceText} ${profile.sourceText}`.slice(0, 1200);
      } else {
        profilesByKey.set(key, profile);
      }
    }
  }

  const profiles = [...profilesByKey.values()];
  const profilesByChain = new Map();
  for (const profile of profiles) {
    const chain = profile.chainId;
    if (!profilesByChain.has(chain)) profilesByChain.set(chain, []);
    profilesByChain.get(chain).push(profile);
  }

  const batches = [];
  for (const [chainId, rows] of profilesByChain) {
    const unique = [...new Map(rows.map((row) => [normalizeAddress(row.address, row.networkId), row])).values()];
    for (let index = 0; index < unique.length; index += 30) {
      batches.push({ chainId, profiles: unique.slice(index, index + 30) });
    }
  }

  const selectedBatches = batches.slice(0, MAX_DEXSCREENER_BATCHES);
  const pairResults = await Promise.allSettled(selectedBatches.map(async (batch) => {
    const addresses = batch.profiles.map((profile) => encodeURIComponent(profile.address)).join(',');
    return {
      batch,
      payload: await fetchJson(`${DEXSCREENER_API_BASE}/tokens/v1/${encodeURIComponent(batch.chainId)}/${addresses}`, 'DexScreener')
    };
  }));

  const tokensById = new Map();
  for (const result of pairResults) {
    if (result.status !== 'fulfilled') continue;
    const { batch, payload } = result.value;
    const profileMap = new Map(batch.profiles.map((profile) => [
      normalizeAddress(profile.address, profile.networkId), profile
    ]));
    for (const pair of Array.isArray(payload) ? payload : []) {
      const address = normalizeAddress(pair?.baseToken?.address, canonicalNetworkId(pair?.chainId));
      const profile = profileMap.get(address);
      const token = mapDexScreenerPair(pair, profile, now);
      if (!token) continue;
      const previous = tokensById.get(token.id);
      if (!previous || token.liquidity > previous.liquidity || token.volume > previous.volume) {
        tokensById.set(token.id, {
          ...token,
          discoverySources: [...new Set([...(previous?.discoverySources || []), ...token.discoverySources])]
        });
      } else {
        previous.discoverySources = [...new Set([...previous.discoverySources, ...token.discoverySources])];
      }
    }
  }

  return {
    tokens: [...tokensById.values()],
    discoveredProfiles: profiles.length,
    successfulBatches: pairResults.filter((item) => item.status === 'fulfilled').length,
    failedBatches: pairResults.filter((item) => item.status === 'rejected').length,
    errors: [
      ...discoveryResults.filter((item) => item.status === 'rejected').map((item) => item.reason?.message),
      ...pairResults.filter((item) => item.status === 'rejected').map((item) => item.reason?.message)
    ].filter(Boolean)
  };
}

async function fetchHeldPoolSnapshots(heldPositions, existingTokens, now) {
  const existing = new Set(existingTokens.map((token) => token.id));
  const targets = (Array.isArray(heldPositions) ? heldPositions : [])
    .filter((position) => position && position.id && position.poolAddress && !existing.has(position.id))
    .slice(0, 6);
  const snapshots = await Promise.all(targets.map(async (position) => {
    try {
      if (position.provider === 'DexScreener' && position.dexChainId) {
        const payload = await fetchJson(`${DEXSCREENER_API_BASE}/latest/dex/pairs/${encodeURIComponent(position.dexChainId)}/${encodeURIComponent(position.poolAddress)}`, 'DexScreener');
        const pairs = Array.isArray(payload?.pairs) ? payload.pairs : [];
        const profile = {
          chainId: position.dexChainId,
          networkId: position.networkId,
          address: position.address,
          description: position.description || '',
          profileUrl: position.tokenUrl || null,
          icon: position.imageUrl || null,
          discoverySource: 'Open paper position'
        };
        const mapped = pairs.map((pair) => mapDexScreenerPair(pair, profile, now)).filter(Boolean);
        return mapped.find((token) => token.id === position.id) || null;
      }
      const networkId = canonicalNetworkId(position.networkId || 'solana');
      const address = encodeURIComponent(position.poolAddress);
      const payload = await fetchJson(`${GECKO_API_BASE}/networks/${encodeURIComponent(networkId)}/pools/${address}?include=base_token,quote_token,dex`);
      const poolResource = payload?.data;
      if (!poolResource) return null;
      const mapped = mapGeckoPools({ data: [poolResource], included: payload.included || [] }, 'Open paper position', now);
      const match = mapped.find((token) => token.id === position.id || token.address === position.address);
      return match && match.id !== position.id ? { ...match, id: position.id } : (match || null);
    } catch (error) {
      return null;
    }
  }));
  return snapshots.filter(Boolean);
}

async function fetchMemeMarkets(heldPositions = []) {
  const now = Date.now();
  if (cachedResult && now - cachedResult.fetchedAt < CACHE_TTL_MS) {
    return { ...cachedResult, cached: true };
  }
  if (cachedResult && now - lastAttemptAt < CACHE_TTL_MS) {
    return { ...cachedResult, cached: true, rateLimitedLocally: true };
  }

  lastAttemptAt = now;
  // GeckoTerminal global discovery spans supported networks; DexScreener adds cross-chain
  // token profiles and boosted tokens, then enriches them with market-pair data.
  const geckoEndpoints = [
    { url: `${GECKO_API_BASE}/networks/trending_pools?page=1&include=base_token,quote_token,dex`, source: 'GeckoTerminal trending pool' },
    { url: `${GECKO_API_BASE}/networks/new_pools?page=1&include=base_token,quote_token,dex`, source: 'GeckoTerminal new pool' }
  ];
  const [geckoResults, dexResult] = await Promise.all([
    Promise.allSettled(geckoEndpoints.map((item) => fetchJson(item.url, 'GeckoTerminal'))),
    fetchDexScreenerUniverse(now).catch((error) => ({ tokens: [], discoveredProfiles: 0, successfulBatches: 0, failedBatches: 0, errors: [error.message] }))
  ]);

  const geckoTokens = [];
  const geckoErrors = [];
  for (let index = 0; index < geckoResults.length; index += 1) {
    const result = geckoResults[index];
    if (result.status === 'fulfilled') geckoTokens.push(...mapGeckoPools(result.value, geckoEndpoints[index].source, now));
    else geckoErrors.push(result.reason?.message || 'GeckoTerminal request failed.');
  }

  // Merge providers by chain + token address, preferring the market with deeper liquidity.
  const merged = new Map();
  for (const token of [...geckoTokens, ...(dexResult.tokens || [])]) {
    const previous = merged.get(token.id);
    if (!previous) {
      merged.set(token.id, token);
      continue;
    }
    const discoverySources = [...new Set([...(previous.discoverySources || []), ...(token.discoverySources || [])])];
    const preferred = (token.liquidity > previous.liquidity || (token.liquidity === previous.liquidity && token.volume > previous.volume)) ? token : previous;
    merged.set(token.id, { ...preferred, discoverySources });
  }

  let tokens = [...merged.values()]
    .filter((token) => token.price > 0 && token.liquidity > 0 && token.poolAddress)
    .sort((a, b) => (b.memeScore - a.memeScore) || (b.volume - a.volume) || (b.liquidity - a.liquidity))
    .slice(0, 250);

  // Refresh open positions even when a token has fallen out of provider discovery lists.
  const heldSnapshots = await fetchHeldPoolSnapshots(heldPositions, tokens, now);
  const mergedTokens = new Map(tokens.map((token) => [token.id, token]));
  for (const token of heldSnapshots) mergedTokens.set(token.id, token);
  tokens = [...mergedTokens.values()];

  if (!tokens.length) {
    const detail = [...geckoErrors, ...(dexResult.errors || [])].filter(Boolean).join(' ');
    throw new Error(detail || 'No cross-chain meme-market candidates were returned by the providers.');
  }

  const networks = [...new Set(tokens.map((token) => token.chainName))].sort();
  const memeCandidates = tokens.filter((token) => token.memeCandidate).length;
  cachedResult = {
    ok: true,
    provider: 'GeckoTerminal + DexScreener',
    market: 'Cross-chain discovery · new and trending DEX pools + token profiles and boosts',
    coverage: {
      tokens: tokens.length,
      networks: networks.length,
      memeCandidates,
      geckoTokens: geckoTokens.length,
      dexScreenerTokens: dexResult.tokens?.length || 0,
      dexProfiles: dexResult.discoveredProfiles || 0,
      dexBatches: dexResult.successfulBatches || 0,
      dexBatchFailures: dexResult.failedBatches || 0
    },
    networks,
    tokens,
    fetchedAt: now,
    fetchedAtIso: new Date(now).toISOString(),
    cached: false,
    warnings: [...geckoErrors, ...(dexResult.errors || [])]
  };
  return cachedResult;
}

// Backwards-compatible export name used by the current Electron main process.
const fetchPumpSwapMarkets = fetchMemeMarkets;

module.exports = {
  fetchPoolOhlcv,
  mapOhlcvRows,
  fetchMemeMarkets,
  fetchPumpSwapMarkets,
  mapGeckoPools,
  mapPumpSwapPools: (payload, now) => mapGeckoPools(payload, 'GeckoTerminal test fixture', now),
  filterPumpSwapNewPools,
  extractProfileRows,
  mapDexScreenerPair,
  classifyMemeCandidate,
  getMarketSignal,
  fetchHeldPoolSnapshots,
  NETWORK_NAMES
};
