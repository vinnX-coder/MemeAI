import { ExternalLink } from 'lucide-react';

const DEX_CHAIN_ALIASES = {
  solana: 'solana',
  eth: 'ethereum',
  ethereum: 'ethereum',
  base: 'base',
  bsc: 'bsc',
  arbitrum: 'arbitrum',
  optimism: 'optimism',
  polygon: 'polygon',
  polygon_pos: 'polygon',
  avax: 'avalanche',
  avalanche: 'avalanche',
  sui: 'sui',
  'sui-network': 'sui',
  ton: 'ton',
  tron: 'tron',
  aptos: 'aptos',
  fantom: 'fantom',
  celo: 'celo',
  gnosis: 'gnosis'
};

function formatPrice(value) {
  const price = Number(value);
  if (!Number.isFinite(price) || price <= 0) return '—';
  if (price < 0.000001) return '$' + price.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
  if (price < 0.01) return '$' + price.toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
  return '$' + price.toLocaleString('en-US', { maximumFractionDigits: price < 1 ? 6 : 3 });
}

function getDexScreenerUrl(token) {
  const rawChain = String(token?.dexChainId || token?.networkId || '').toLowerCase();
  const chain = DEX_CHAIN_ALIASES[rawChain];
  const pairAddress = String(token?.poolAddress || '').trim();
  if (!chain || !pairAddress || pairAddress.length > 180) return null;

  const params = new URLSearchParams({
    embed: '1',
    loadChartSettings: '0',
    trades: '0',
    info: '0',
    chartLeftToolbar: '0',
    chartTheme: 'dark',
    theme: 'dark',
    chartStyle: '1',
    interval: '15',
    chartType: 'price'
  });
  return `https://dexscreener.com/${chain}/${encodeURIComponent(pairAddress)}?${params.toString()}`;
}

export default function MarketChart({ token }) {
  const chartUrl = getDexScreenerUrl(token);
  const pairUrl = chartUrl
    ? chartUrl.replace(/\?.*$/, '')
    : token?.poolUrl || token?.tokenUrl || null;
  const change = Number(token?.priceChange24h ?? token?.priceChange?.h24 ?? 0);
  const hasChange = Number.isFinite(change);

  return <section className="panel market-chart-panel market-chart-dex-panel">
    <div className="market-chart-heading market-chart-dex-heading">
      <div>
        <div className="eyebrow">MEMEAI · LIVE DEX CHART</div>
        <h2>{token?.symbol || 'Selected token'} / USD</h2>
        <span>{token?.chainName || token?.networkId || 'DEX'} · {token?.name || token?.symbol || 'Selected market'}</span>
      </div>
      <div className="market-chart-price-block">
        <b>{formatPrice(token?.price)}</b>
        <span className={hasChange && change >= 0 ? 'positive-text' : 'negative-text'}>
          {hasChange ? (change >= 0 ? '+' : '') + change.toFixed(2) + '%' : '—'}
          <small> 24h</small>
        </span>
      </div>
    </div>

    {chartUrl ? <div className="dexscreener-embed-wrap">
      <iframe
        title={`DexScreener live chart for ${token?.symbol || 'selected token'}`}
        src={chartUrl}
        loading="lazy"
        referrerPolicy="no-referrer"
        allow="clipboard-read; clipboard-write"
        allowFullScreen
      />
    </div> : <div className="market-chart-empty">
      <b>Chart is not available for this network or pair</b>
      <span>This market does not have a supported DexScreener pair identifier. Select another pool or open the provider page.</span>
      {pairUrl && <a href={pairUrl} target="_blank" rel="noreferrer">Open market chart <ExternalLink size={13}/></a>}
    </div>}

    <div className="market-chart-disclaimer">
      Interactive candlesticks, timeframes, price scale and volume are provided by DexScreener. MemeAI does not generate or simulate candle data.
      {pairUrl && <> <a href={pairUrl} target="_blank" rel="noreferrer">Open full DexScreener pair <ExternalLink size={11}/></a></>}
    </div>
  </section>;
}
