/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Barlow Semi Condensed"', 'sans-serif'],
        sans: ['"Public Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        asphalt: 'var(--color-asphalt)',
        road: 'var(--color-road)',
        paper: 'var(--color-paper)',
        'sign-green': 'var(--color-sign-green)',
        'lane-yellow': 'var(--color-lane-yellow)',
        'signal-red': 'var(--color-signal-red)',
        'muted-line': 'var(--color-border)',
        'muted-ink': 'var(--color-muted)',
      },
      borderRadius: {
        control: 'var(--radius-control)',
        panel: 'var(--radius-panel)',
      },
    },
  },
  plugins: [],
};
