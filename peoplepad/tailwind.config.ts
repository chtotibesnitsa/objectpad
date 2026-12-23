import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // A bright sky, black ink and chrome. Green and red only ever mean money going up or down.
        paper: '#EAF1FF',
        ink: '#06070A',
        graphite: '#151821',
        obsidian: '#06070A',
        stone: '#E3EBFA',
        line: '#D3DEF2',
        muted: '#3B4254',
        azure: '#1F5CFF',
        dawn: '#FF9A6B',
        up: '#0B9E62',
        down: '#E5484D',
      },
      fontFamily: {
        display: ['Funnel Display', 'Onest', 'system-ui', 'sans-serif'],
        sans: ['Onest', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        // Numbers and addresses use the text face with fixed-width digits; there is no monospace on the site.
        mono: ['Onest', 'system-ui', 'sans-serif'],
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
