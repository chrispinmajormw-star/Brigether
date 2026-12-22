import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // white, ink, sand, cream and brand.soft switch with the theme (styles/theme.css).
        white: 'rgb(var(--c-white) / <alpha-value>)',
        brand: { DEFAULT: '#F4631E', dark: '#D94E0E', soft: 'rgb(var(--c-brand-soft) / <alpha-value>)' },
        forest: '#0E3B35',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        cream: 'rgb(var(--c-cream) / <alpha-value>)',
        sand: 'rgb(var(--c-sand) / <alpha-value>)',
        danger: '#D7263D',
      },
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      keyframes: { orbit: { to: { transform: 'rotate(360deg)' } } },
      animation: { orbit: 'orbit 60s linear infinite' },
    },
  },
  plugins: [],
};

export default config;
