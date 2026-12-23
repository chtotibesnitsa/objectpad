import { useEffect, useRef } from 'react';
import { CandlestickSeries, ColorType, createChart, type UTCTimestamp } from 'lightweight-charts';
import type { Candle } from '@shared/types';

/** Five-minute candles for a coin, drawn with lightweight-charts in the site's ink and green. */
export default function Chart({ candles, className }: { candles: Candle[]; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: 'rgba(12,13,16,.55)', fontFamily: "'Geist Mono', monospace", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: 'rgba(12,13,16,.05)' }, horzLines: { color: 'rgba(12,13,16,.05)' } },
      rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: 'rgba(12,13,16,.3)', labelBackgroundColor: '#0C0D10' }, horzLine: { color: 'rgba(12,13,16,.3)', labelBackgroundColor: '#0C0D10' } },
      handleScale: { mouseWheel: false }, handleScroll: { vertTouchDrag: false },
    });
    const series = chart.addSeries(CandlestickSeries, { upColor: '#12A150', downColor: '#0C0D10', borderUpColor: '#12A150', borderDownColor: '#0C0D10', wickUpColor: '#12A150', wickDownColor: '#0C0D10', priceFormat: { type: 'price', precision: 8, minMove: 0.00000001 } });
    series.setData(candles.map(c => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })));
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [candles]);
  return <div ref={box} className={className} />;
}
