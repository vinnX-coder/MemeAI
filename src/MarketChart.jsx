import { useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';

const INTERVALS = [
  { id: '5m', label: '5m' },
  { id: '15m', label: '15m' },
  { id: '1h', label: '1H' },
  { id: '4h', label: '4H' },
  { id: '1d', label: '1D' }
];

function formatPrice(value) {
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value < 0.000001) return '$' + value.toFixed(10).replace(/0+$/, '').replace(/\.$/, '');
  if (value < 0.01) return '$' + value.toFixed(7).replace(/0+$/, '').replace(/\.$/, '');
  return '$' + value.toLocaleString('en-US', { maximumFractionDigits: value < 1 ? 5 : 3 });
}

function formatVolume(value) {
  if (!Number.isFinite(value)) return '$0';
  if (value >= 1_000_000) return '$' + (value / 1_000_000).toFixed(2) + 'M';
  if (value >= 1_000) return '$' + (value / 1_000).toFixed(1) + 'K';
  return '$' + value.toFixed(0);
}

function formatCandleTime(timestamp, interval) {
  const date = new Date(timestamp * 1000);
  return interval === '1d'
    ? date.toLocaleDateString([], { month: 'short', day: 'numeric' })
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function CandleChart({ candles, interval }) {
  const width = 920;
  const height = 330;
  const left = 12;
  const right = 858;
  const top = 18;
  const priceBottom = 232;
  const volumeTop = 252;
  const volumeBottom = 300;

  const geometry = useMemo(() => {
    if (!candles.length) return null;
    const high = Math.max(...candles.map((item) => item.high));
    const low = Math.min(...candles.map((item) => item.low));
    const padding = Math.max((high - low) * 0.08, Math.abs(high || 1) * 0.002);
    const maxPrice = high + padding;
    const minPrice = Math.max(0, low - padding);
    const range = Math.max(maxPrice - minPrice, Math.abs(maxPrice) * 0.000001, 1e-12);
    const maxVolume = Math.max(1, ...candles.map((item) => item.volume || 0));
    const step = (right - left) / candles.length;
    const priceY = (value) => top + ((maxPrice - value) / range) * (priceBottom - top);
    return { maxPrice, minPrice, maxVolume, step, priceY };
  }, [candles]);

  if (!geometry) return null;
  const { maxPrice, minPrice, maxVolume, step, priceY } = geometry;
  const bodyWidth = Math.max(2, Math.min(10, step * 0.62));
  const last = candles[candles.length - 1];
  const yTicks = Array.from({ length: 5 }, (_, index) => {
    const value = maxPrice - ((maxPrice - minPrice) * index / 4);
    return { value, y: priceY(value) };
  });
  const xIndexes = [...new Set([0, Math.floor((candles.length - 1) / 2), candles.length - 1])];

  return <div className="ohlcv-chart-wrap">
    <svg className="ohlcv-chart" viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="none" role="img" aria-label="Live token candlestick price chart with volume">
      {yTicks.map((tick, index) => <g key={index}>
        <line x1={left} x2={right} y1={tick.y} y2={tick.y} stroke="rgba(255,255,255,.075)" strokeDasharray="4 6"/>
        <text x="914" y={tick.y + 4} textAnchor="end" className="ohlcv-axis-label">{formatPrice(tick.value)}</text>
      </g>)}
      <line x1={left} x2={right} y1={volumeTop - 8} y2={volumeTop - 8} stroke="rgba(255,255,255,.09)"/>
      {candles.map((candle, index) => {
        const x = left + (index + 0.5) * step;
        const up = candle.close >= candle.open;
        const color = up ? '#38C99A' : '#F1768D';
        const openY = priceY(candle.open);
        const closeY = priceY(candle.close);
        const bodyTop = Math.min(openY, closeY);
        const bodyHeight = Math.max(1.7, Math.abs(openY - closeY));
        const volumeHeight = Math.max(1, ((candle.volume || 0) / maxVolume) * (volumeBottom - volumeTop));
        const timeLabel = new Date(candle.time * 1000).toLocaleString();
        return <g key={candle.time}>
          <line x1={x} x2={x} y1={priceY(candle.high)} y2={priceY(candle.low)} stroke={color} strokeWidth="1.25"/>
          <rect x={x - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} rx=".8" fill={color}/>
          <rect x={x - bodyWidth / 2} y={volumeBottom - volumeHeight} width={bodyWidth} height={volumeHeight} rx=".6" fill={color} opacity=".58"/>
          <title>{timeLabel} · O {formatPrice(candle.open)} · H {formatPrice(candle.high)} · L {formatPrice(candle.low)} · C {formatPrice(candle.close)} · Volume {formatVolume(candle.volume)}</title>
        </g>;
      })}
      <line x1={left} x2={right} y1={priceY(last.close)} y2={priceY(last.close)} stroke="#C4B5FD" strokeDasharray="5 5" opacity=".8"/>
      <rect x={right - 67} y={priceY(last.close) - 11} width="66" height="22" rx="4" fill="#35245B"/>
      <text x={right - 34} y={priceY(last.close) + 4} textAnchor="middle" className="ohlcv-last-label">{formatPrice(last.close)}</text>
      {xIndexes.map((index) => {
        const candle = candles[index];
        const x = left + (index + 0.5) * step;
        return <text key={candle.time} x={x} y="322" textAnchor="middle" className="ohlcv-axis-label">{formatCandleTime(candle.time, interval)}</text>;
      })}
      <text x={left} y={volumeTop + 1} className="ohlcv-volume-label">VOLUME</text>
      <rect x={left} y={volumeBottom + 2} width={right - left} height="1" fill="rgba(255,255,255,.05)"/>
    </svg>
  </div>;
}

export default function MarketChart({ token }) {
  const [interval, setInterval] = useState('5m');
  const [chart, setChart] = useState({ status: 'loading', candles: [], message: 'Loading market candles…', updatedAt: null, cached: false });
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    setChart({ status: 'loading', candles: [], message: 'Loading market candles…', updatedAt: null, cached: false });
    const load = async (silent = false) => {
      if (inFlight) return;
      if (!token?.poolAddress || !token?.networkId || !token?.address) {
        setChart({ status: 'unsupported', candles: [], message: 'This discovered market does not include a pool address required for candlestick history.', updatedAt: null, cached: false });
        return;
      }
      if (!window.memeaiDesktop?.fetchPoolOhlcv) {
        setChart({ status: 'error', candles: [], message: 'Chart data bridge is unavailable. Update MemeAI to the latest desktop release.', updatedAt: null, cached: false });
        return;
      }
      inFlight = true;
      if (!silent) setRefreshing(true);
      if (!silent) setChart((previous) => ({ ...previous, status: previous.candles?.length ? previous.status : 'loading', message: 'Loading market candles…' }));
      try {
        const result = await window.memeaiDesktop.fetchPoolOhlcv({
          networkId: token.networkId,
          poolAddress: token.poolAddress,
          tokenAddress: token.address,
          interval
        });
        if (!active) return;
        if (!result?.ok || !Array.isArray(result.candles) || result.candles.length < 2) {
          throw new Error(result?.message || 'The chart provider returned too little candle history.');
        }
        setChart({
          status: result.stale ? 'stale' : 'live',
          candles: result.candles,
          message: result.warning || (result.usedFallbackPool ? 'Chart loaded from the most liquid indexed pool for this token.' : 'Pool OHLCV data from GeckoTerminal.'),
          updatedAt: result.fetchedAtIso || new Date().toISOString(),
          cached: Boolean(result.cached)
        });
      } catch (error) {
        if (!active) return;
        setChart((previous) => ({
          ...previous,
          status: previous.candles?.length ? 'stale' : 'error',
          message: error.message || 'Candlestick history is unavailable for this pool.'
        }));
      } finally {
        inFlight = false;
        if (active) setRefreshing(false);
      }
    };
    load(false);
    const timer = window.setInterval(() => load(true), 90_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [token?.id, token?.poolAddress, token?.networkId, token?.address, interval]);

  const candles = chart.candles || [];
  const first = candles[0];
  const last = candles[candles.length - 1];
  const periodChange = first && last && first.open > 0 ? ((last.close - first.open) / first.open) * 100 : null;
  const refreshedLabel = chart.updatedAt ? new Date(chart.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';

  const refreshNow = async () => {
    if (refreshing || !window.memeaiDesktop?.fetchPoolOhlcv) return;
    setRefreshing(true);
    try {
      const result = await window.memeaiDesktop.fetchPoolOhlcv({ networkId: token.networkId, poolAddress: token.poolAddress, tokenAddress: token.address, interval });
      if (!result?.ok || !Array.isArray(result.candles)) throw new Error(result?.message || 'Could not refresh chart candles.');
      setChart({ status: result.stale ? 'stale' : 'live', candles: result.candles, message: result.warning || 'Pool OHLCV data from GeckoTerminal.', updatedAt: result.fetchedAtIso || new Date().toISOString(), cached: Boolean(result.cached) });
    } catch (error) {
      setChart((previous) => ({ ...previous, status: previous.candles?.length ? 'stale' : 'error', message: error.message || 'Could not refresh chart candles.' }));
    } finally {
      setRefreshing(false);
    }
  };

  return <section className="panel market-chart-panel">
    <div className="market-chart-heading">
      <div>
        <div className="eyebrow">LIVE PRICE ACTION · OHLCV</div>
        <h2>{token?.symbol || 'Selected token'} / USD</h2>
        <span>{token?.chainName || token?.networkId || 'DEX'} · {token?.source || 'DEX market'} · GeckoTerminal candle history</span>
      </div>
      <div className="market-chart-price-block">
        <b>{formatPrice(token?.price || last?.close || 0)}</b>
        <span className={periodChange === null ? '' : periodChange >= 0 ? 'positive-text' : 'negative-text'}>
          {periodChange === null ? '—' : (periodChange >= 0 ? '+' : '') + periodChange.toFixed(2) + '%'}
          <small> selected interval</small>
        </span>
      </div>
    </div>
    <div className="market-chart-toolbar">
      <div className="chart-intervals" role="group" aria-label="Candlestick timeframe">
        {INTERVALS.map((item) => <button key={item.id} className={interval === item.id ? 'active' : ''} onClick={() => setInterval(item.id)} aria-pressed={interval === item.id}>{item.label}</button>)}
      </div>
      <div className="market-chart-meta">
        <span className={chart.status === 'live' ? 'chart-live-dot' : 'chart-muted-dot'}/>
        <span>{chart.status === 'live' ? 'OHLCV DATA' : chart.status === 'stale' ? 'STALE DATA' : chart.status === 'loading' ? 'LOADING' : 'UNAVAILABLE'}</span>
        <span>Updated {refreshedLabel}</span>
        <button className="icon-button subtle" onClick={refreshNow} title="Refresh chart" disabled={refreshing || !token?.poolAddress}>
          <RefreshCw size={15} className={refreshing ? 'spin' : ''}/>
        </button>
      </div>
    </div>
    {candles.length > 1 ? <>
      <div className="market-chart-legend">
        <span><i className="candle-up-dot"/> Bullish candle</span>
        <span><i className="candle-down-dot"/> Bearish candle</span>
        <span className="chart-provider-note">{chart.status === 'stale' ? chart.message : chart.cached ? 'Cached provider response' : chart.message}</span>
      </div>
      <CandleChart candles={candles} interval={interval}/>
    </> : <div className="market-chart-empty">
      {chart.status === 'loading' ? <><RefreshCw size={18} className="spin"/><b>Loading real market candles…</b></> : <><Activity size={18}/><b>Candlestick data unavailable</b><span>{chart.message}</span>{token?.poolUrl && <a href={token.poolUrl} target="_blank" rel="noreferrer">Open provider chart ↗</a>}</>}
    </div>}
    <div className="market-chart-disclaimer">Candles and volume are sourced from indexed DEX pool data. Public provider data is cached and may be delayed; this is not tick-by-tick execution data.</div>
  </section>;
}
