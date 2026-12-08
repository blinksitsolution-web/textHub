import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#08111c',
          900: '#102033',
          800: '#183049',
          700: '#274664',
        },
        canvas: '#f3f5f7',
        line: '#e3e7ee',
        signal: {
          500: '#c9841a',
          700: '#8a5a10',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 32, 51, 0.04)',
      },
    },
  },
  plugins: [],
};

export default config;
