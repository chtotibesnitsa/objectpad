import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Pearl canvas and graphite ink. Green is reserved for live data and the scan.
        paper: '#ECEEF1',
        ink: '#0C0D10',
        graphite: '#1B1D22',
        obsidian: '#08090B',
        stone: '#E6E8EC',
        line: '#DADDE3',
        muted: '#6A6E78',
        up: '#12A150',
        down: '#E5484D',
      },
      fontFamily: {
        display: ['Anybody', 'Geist', 'Arial', 'sans-serif'],
        sans: ['Geist', 'Arial', 'Helvetica Neue', 'sans-serif'],
        mono: ['Geist Mono', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      borderRadius: { '4xl': '2rem', '5xl': '2.5rem' },
      keyframes: {
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
      },
      animation: { marquee: 'marquee 60s linear infinite' },
    },
  },
  plugins: [],
} satisfies Config;
