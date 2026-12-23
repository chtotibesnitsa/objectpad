import { useEffect, useRef } from 'react';
import { CandlestickSeries, ColorType, createChart, type UTCTimestamp } from 'lightweight-charts';
import type { Candle } from '@shared/types';

/** Five-minute candles for a coin, drawn with lightweight-charts in the site's green and red. */
export default function Chart({ candles, className }: { candles: Candle[]; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: 'rgba(11,11,12,.7)', fontFamily: "'Host Grotesk', system-ui, sans-serif", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: 'rgba(12,13,16,.05)' }, horzLines: { color: 'rgba(12,13,16,.05)' } },
      rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: 'rgba(12,13,16,.3)', labelBackgroundColor: '#0B0B0C' }, horzLine: { color: 'rgba(12,13,16,.3)', labelBackgroundColor: '#0B0B0C' } },
      handleScale: { mouseWheel: false }, handleScroll: { vertTouchDrag: false },
    });
    const series = chart.addSeries(CandlestickSeries, { upColor: '#0A9D5C', downColor: '#E5383B', borderUpColor: '#0A9D5C', borderDownColor: '#E5383B', wickUpColor: '#0A9D5C', wickDownColor: '#E5383B', priceFormat: { type: 'price', precision: 8, minMove: 0.00000001 } });
    series.setData(candles.map(c => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })));
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [candles]);
  return <div ref={box} className={className} />;
}
