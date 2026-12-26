import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f4f7fe',
          100: '#e9f0fc',
          200: '#d6e3f8',
          700: '#3c5070',
          800: '#1f2d47',
          900: '#121d33',
          950: '#0b1222',
        },
        skyline: {
          50: '#eef6fc',
          100: '#d6e9f9',
          200: '#add3f3',
          400: '#2d82d1',
          500: '#005EB8',
          600: '#004e9a',
          700: '#003e7a',
        },
        brand: {
          ocean: '#005EB8',
          orange: '#E65100',
        },
        mint: {
          50: '#ecfdf5',
          100: '#d1fae5',
          500: '#10b981',
          600: '#059669',
          700: '#047857',
        },
        frost: {
          canvas: '#e9f1fd',
          surface: '#f5f9ff',
          tint: '#eef4fe',
          border: '#dce7fa',
        },
        amberOps: {
          50: '#fffbeb',
          100: '#fef3c7',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
        },
      },
      fontFamily: {
        sans: ['var(--font-roboto)', 'Roboto', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        frost: '0 10px 30px -12px rgba(37, 99, 235, 0.14), 0 2px 8px rgba(148, 163, 184, 0.10)',
        'frost-sm': '0 4px 16px -6px rgba(37, 99, 235, 0.12), 0 1px 3px rgba(148, 163, 184, 0.08)',
        'frost-glow': '0 8px 20px -6px rgba(37, 99, 235, 0.42)',
      },
      borderRadius: {
        '2xl': '18px',
        '3xl': '24px',
      },
    },
  },
  plugins: [],
};

export default config;
