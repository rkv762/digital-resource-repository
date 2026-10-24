import type { Config } from 'tailwindcss';

// Brand palette matched to aida-india.org's actual computed styles (not a
// guess from screenshots — read directly via getComputedStyle against the
// live site): primary blue rgb(39, 117, 186) / #2775BA used consistently
// across every CTA button and link accent there, which sits at the 600
// step here (this app's existing convention: 600 = primary interactive,
// 700 = darker emphasis/text, 50 = light tint background). The rest of
// the scale is generated around that anchor, not copied from anywhere.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eaf2fa',
          100: '#d4e6f5',
          200: '#a9cceb',
          300: '#7eb3e1',
          400: '#5399d7',
          500: '#3685c7',
          600: '#2775ba',
          700: '#1f5e95',
          800: '#184870',
          900: '#11324f',
        },
      },
      fontFamily: {
        // aida-india.org's body font, loaded via next/font/google in
        // app/layout.tsx (self-hosted at build time — no runtime Google
        // Fonts request, no CSP font-src change needed).
        sans: ['var(--font-poppins)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        DEFAULT: '0.5rem',
      },
    },
  },
  plugins: [],
};

export default config;
