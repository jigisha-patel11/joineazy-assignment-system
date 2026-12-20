/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: { DEFAULT: '#18233A', soft: '#4B5870', faint: '#8691A6' },
        paper: '#F3F5F8',
        line: '#DDE2EA',
        signal: { DEFAULT: '#2447D6', dark: '#1A35A8', tint: '#E8EDFD' },
        ok: { DEFAULT: '#17855C', tint: '#E3F4EC' },
        warn: { DEFAULT: '#B7791F', tint: '#FBF1DC' },
        bad: { DEFAULT: '#C0392B', tint: '#FBE9E6' },
      },
    },
  },
  plugins: [],
};
