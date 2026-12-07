import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Archivo"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        rail: 'var(--bg-rail)',
        enamel: 'var(--bg-enamel)',
        spine: 'var(--bg-spine)',
        ink: 'var(--text-primary)',
        'ink-muted': 'var(--text-secondary)',
        'on-enamel': 'var(--text-on-enamel)',
        'on-enamel-muted': 'var(--text-on-enamel-muted)',
        stone: 'var(--border-subtle)',
        'stone-strong': 'var(--border-strong)',
        verified: 'var(--accent-verified)',
        'verified-bg': 'var(--accent-verified-bg)',
        'verified-border': 'var(--accent-verified-border)',
        'refusal-band': 'var(--refusal-band)',
        'refusal-bg': 'var(--refusal-bg)',
        'refusal-border': 'var(--refusal-border)',
        'refusal-ink': 'var(--refusal-ink)',
        'cutoff-pin': 'var(--cutoff-pin)',
        'error-band': 'var(--error-band)',
        'error-bg': 'var(--error-bg)',
        'error-border': 'var(--error-border)',
        'error-ink': 'var(--error-ink)',
        'brass-rule': 'var(--brass-rule)',
        'brass-on-enamel': 'var(--brass-on-enamel)',
        'brass-badge': 'var(--brass-badge-border)',
        background: 'var(--bg-canvas)',
        foreground: 'var(--text-primary)',
        card: {
          DEFAULT: 'var(--bg-surface)',
          foreground: 'var(--text-primary)',
        },
        border: 'var(--border-subtle)',
        input: 'var(--border-strong)',
        ring: 'var(--focus-ring)',
        primary: {
          DEFAULT: 'var(--bg-enamel)',
          foreground: 'var(--text-on-enamel)',
        },
        secondary: {
          DEFAULT: 'var(--bg-rail)',
          foreground: 'var(--text-primary)',
        },
        muted: {
          DEFAULT: 'var(--bg-rail)',
          foreground: 'var(--text-secondary)',
        },
      },
      borderRadius: {
        sm: '2px',
        DEFAULT: '3px',
        md: '4px',
        lg: '4px',
      },
      transitionTimingFunction: {
        calibrate: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [animate],
};

export default config;
