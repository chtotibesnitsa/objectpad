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
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: 'rgba(6,7,10,.75)', fontFamily: "'Onest', system-ui, sans-serif", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: 'rgba(12,13,16,.05)' }, horzLines: { color: 'rgba(12,13,16,.05)' } },
      rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: 'rgba(12,13,16,.3)', labelBackgroundColor: '#06070A' }, horzLine: { color: 'rgba(12,13,16,.3)', labelBackgroundColor: '#06070A' } },
      handleScale: { mouseWheel: false }, handleScroll: { vertTouchDrag: false },
    });
    const series = chart.addSeries(CandlestickSeries, { upColor: '#0B9E62', downColor: '#06070A', borderUpColor: '#0B9E62', borderDownColor: '#06070A', wickUpColor: '#0B9E62', wickDownColor: '#06070A', priceFormat: { type: 'price', precision: 8, minMove: 0.00000001 } });
    series.setData(candles.map(c => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })));
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [candles]);
  return <div ref={box} className={className} />;
}
