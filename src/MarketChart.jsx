
import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  CandlestickSeries,
  HistogramSeries,
  ColorType
} from 'lightweight-charts';

const TIMEFRAMES = ['5m', '15m', '1h', '4h', '1D'];

export default function MarketChart({ token }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const [timeframe, setTimeframe] = useState('15m');
  const [status, setStatus] = useState('Loading chart...');
  const [lastPrice, setLastPrice] = useState(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      height: 320,
      layout: {
        background: { type: ColorType.Solid, color: '#15121f' },
        textColor: '#a9a3b8'
      },
      grid: {
        vertLines: { color: '#292438' },
        horzLines: { color: '#292438' }
      },
      rightPriceScale: {
        borderColor: '#39334a'
      },
      timeScale: {
        borderColor: '#39334a',
        timeVisible: true,
        secondsVisible: false
      },
      crosshair: {
        vertLine: { color: '#9a78f9' },
        horzLine: { color: '#9a78f9' }
      }
    });

    const candles = chart.addSeries(CandlestickSeries, {
      upColor: '#22c994',
      downColor: '#f16f87',
      borderUpColor: '#22c994',
      borderDownColor: '#f16f87',
      wickUpColor: '#22c994',
      wickDownColor: '#f16f87'
    });

    const volume = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: ''
    });

    volume.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 }
    });

    chartRef.current = { chart, candles, volume };

    const resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) chart.applyOptions({ width });
    });

    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadCandles() {
      if (!token?.networkId || !token?.poolAddress || !token?.address) {
        setStatus('Historical chart unavailable for this market.');
        return;
      }

      if (!window.memeaiDesktop?.fetchTokenCandles) {
        setStatus('Chart connection unavailable. Restart MemeAI.');
        return;
      }

      setStatus('Loading chart data...');

      try {
        const result = await window.memeaiDesktop.fetchTokenCandles({
          networkId: token.networkId,
          poolAddress: token.poolAddress,
          tokenAddress: token.address,
          timeframe
        });

        if (!active) return;
        if (!result?.ok || !Array.isArray(result.candles)) {
          throw new Error(result?.message || 'No candle data available.');
        }

        const validCandles = result.candles.filter((candle) =>
          Number.isFinite(candle.time) &&
          Number.isFinite(candle.open) &&
          Number.isFinite(candle.high) &&
          Number.isFinite(candle.low) &&
          Number.isFinite(candle.close) &&
          Number.isFinite(candle.volume)
        );

        if (!validCandles.length) {
          throw new Error('No valid historical candles.');
        }

        const chartData = chartRef.current;
        if (!chartData) return;

        chartData.candles.setData(validCandles.map((candle) => ({
          time: candle.time,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close
        })));

        chartData.volume.setData(validCandles.map((candle) => ({
          time: candle.time,
          value: candle.volume,
          color: candle.close >= candle.open
            ? 'rgba(34,201,148,0.45)'
            : 'rgba(241,111,135,0.45)'
        })));

        chartData.chart.timeScale().fitContent();
        setLastPrice(validCandles[validCandles.length - 1].close);
        setStatus('');
      } catch (error) {
        if (active) setStatus(error.message || 'Could not load chart data.');
      }
    }

    loadCandles();
    const intervalId = window.setInterval(loadCandles, 60_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [token?.id, token?.networkId, token?.poolAddress, token?.address, timeframe]);

  return (
    <section className="market-chart-panel">
      <div className="market-chart-header">
        <div>
          <b>PRICE CHART</b>
          <span>
            {lastPrice !== null
              ? `$${lastPrice.toPrecision(7)}`
              : 'Historical market data'}
          </span>
        </div>

        <div className="market-chart-timeframes">
          {TIMEFRAMES.map((item) => (
            <button
              key={item}
              className={timeframe === item ? 'active' : ''}
              onClick={() => setTimeframe(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {status && <div className="market-chart-status">{status}</div>}
      <div className="market-chart-canvas" ref={containerRef} />
      <div className="market-chart-footer">
        <span>Source: GeckoTerminal</span>
        <span>Auto-refresh: 60s</span>
      </div>
    </section>
  );
}
