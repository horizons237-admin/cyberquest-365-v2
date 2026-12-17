import defaultColors from 'tailwindcss/colors';
import plugin from 'tailwindcss/plugin';

/**
 * Theming: palette shades resolve to CSS variables switched by <html data-theme="dark|light">
 * (values aligned with geek-advent.com). Components keep plain Tailwind classes.
 */
const SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
const ACCENTS = ['emerald', 'amber', 'red', 'rose', 'violet', 'blue', 'cyan', 'orange'];

const SLATE = {
  dark: {
    50: '#f8fafc', 100: '#e6eaf2', 200: '#cbd3e1', 300: '#b4bed2', 400: '#9aa6bf', 500: '#7c89a3',
    600: '#4b5873', 700: '#2a3550', 800: '#24304a', 900: '#0d1324', 950: '#0a0f1c',
  },
  light: {
    50: '#0f172a', 100: '#0f172a', 200: '#1e293b', 300: '#334155', 400: '#4f5b70', 500: '#586377',
    600: '#a7b0c0', 700: '#c3cbd9', 800: '#d5dbe6', 900: '#eef1f6', 950: '#f6f7fb',
  },
};

const SURFACES = {
  dark: { bg: '#0a0f1c', panel: '#121a2b' },
  light: { bg: '#f6f7fb', panel: '#ffffff' },
};

// Light theme: text shades (<=400) and dark tints (>=800) flip; solid shades (500-700) stay.
const LIGHT_SWAP = { 50: '950', 100: '900', 200: '800', 300: '700', 400: '600', 800: '200', 900: '100', 950: '50' };

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const varColor = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

function themeVars(theme) {
  const vars = {};
  for (const s of SHADES) vars[`--c-slate-${s}`] = rgb(SLATE[theme][s]);
  for (const fam of ACCENTS) {
    for (const s of SHADES) {
      const src = theme === 'light' && LIGHT_SWAP[s] ? LIGHT_SWAP[s] : s;
      vars[`--c-${fam}-${s}`] = rgb(defaultColors[fam][src]);
    }
  }
  vars['--c-bg'] = rgb(SURFACES[theme].bg);
  vars['--c-panel'] = rgb(SURFACES[theme].panel);
  vars['color-scheme'] = theme;
  return vars;
}

const paletteFor = (fam) => Object.fromEntries(SHADES.map((s) => [s, varColor(`${fam}-${s}`)]));

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        slate: paletteFor('slate'),
        ...Object.fromEntries(ACCENTS.map((f) => [f, paletteFor(f)])),
        cq: {
          web: '#1b5e3f',
          ia: '#2563eb',
          agents: '#7c3aed',
          cicd: '#ea580c',
          cloud: '#0891b2',
          crypto: '#ca8a04',
          autres: '#9f1239',
          dark: varColor('bg'),
          panel: varColor('panel'),
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ':root, [data-theme="dark"]': themeVars('dark'),
        '[data-theme="light"]': themeVars('light'),
      });
    }),
  ],
};
