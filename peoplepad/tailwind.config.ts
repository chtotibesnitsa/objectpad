import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // White paper, black ink, people's photos for colour. Signal is the one brand accent; green and red only mean money.
        paper: '#FFFFFF',
        mist: '#F5F5F3',
        fog: '#EDEDEA',
        line: '#E5E5E1',
        ink: '#0B0B0C',
        signal: '#FF4A1C',
        verify: '#1D9BF0',
        up: '#0A9D5C',
        down: '#E5383B',
      },
      fontFamily: {
        sans: ['Archivo', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Archivo', 'system-ui', 'sans-serif'],
        mono: ['Martian Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        dots: ['Doto', 'Martian Mono', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(11,11,12,.04), 0 10px 28px -16px rgba(11,11,12,.16)',
        pop: '0 2px 4px rgba(11,11,12,.04), 0 24px 48px -20px rgba(11,11,12,.28)',
      },
    },
  },
  plugins: [],
} satisfies Config;
