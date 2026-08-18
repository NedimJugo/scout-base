/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        forest: 'var(--color-forest)',
        'forest-soft': 'var(--color-forest-soft)',
        olive: 'var(--color-olive)',
        paper: 'var(--color-paper)',
        surface: 'var(--color-surface)',
        'surface-hover': 'var(--color-surface-hover)',
        rust: 'var(--color-rust)',
        'rust-hover': 'var(--color-rust-hover)',
        ink: 'var(--color-ink)',
        'ink-muted': 'var(--color-ink-muted)',
        border: 'var(--color-border)',
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        danger: 'var(--color-danger)',
        info: 'var(--color-info)',
      },
      fontFamily: {
        display: ['"Fraunces"', '"Zilla Slab"', 'Georgia', 'serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        journal: '6px',
      },
    },
  },
  plugins: [],
};
