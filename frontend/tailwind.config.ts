import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
    "./hooks/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Surface hierarchy
        surface: "var(--color-surface)",
        "surface-container-low": "var(--color-surface-container-low)",
        "surface-container": "var(--color-surface-container)",
        "surface-container-high": "var(--color-surface-container-high)",
        "surface-container-highest": "var(--color-surface-container-highest)",
        "surface-container-lowest": "var(--color-surface-container-lowest)",
        "surface-dim": "var(--color-surface-dim)",
        "surface-bright": "var(--color-surface-bright)",
        "surface-variant": "var(--color-surface-variant)",
        "surface-tint": "var(--color-surface-tint)",
        // Primary
        primary: "var(--color-primary)",
        "primary-container": "var(--color-primary-container)",
        "on-primary": "var(--color-on-primary)",
        "on-primary-container": "var(--color-on-primary-container)",
        // On-surface
        "on-surface": "var(--color-on-surface)",
        "on-surface-variant": "var(--color-on-surface-variant)",
        "on-background": "var(--color-on-background)",
        // Outline
        outline: "var(--color-outline)",
        "outline-variant": "var(--color-outline-variant)",
        // Error
        error: "var(--color-error)",
        "error-container": "var(--color-error-container)",
        "on-error": "var(--color-on-error)",
        "on-error-container": "var(--color-on-error-container)",
        // Secondary
        secondary: "var(--color-secondary)",
        "secondary-container": "var(--color-secondary-container)",
        "on-secondary-container": "var(--color-on-secondary-container)",
        // Tertiary
        tertiary: "var(--color-tertiary)",
        "tertiary-container": "var(--color-tertiary-container)",
        "on-tertiary-container": "var(--color-on-tertiary-container)",
        // Inverse
        "inverse-surface": "var(--color-inverse-surface)",
        "inverse-on-surface": "var(--color-inverse-on-surface)",
        "inverse-primary": "var(--color-inverse-primary)",
        // Accent
        accent: "var(--color-accent)",
        "accent-muted": "var(--color-accent-muted)",
        // Brand (purple/violet for sidebar & branding)
        brand: "var(--color-brand)",
        "brand-light": "var(--color-brand-light)",
        "brand-dark": "var(--color-brand-dark)",
        "brand-muted": "var(--color-brand-muted)",
        "brand-subtle": "var(--color-brand-subtle)",
        // Sidebar
        "sidenav-bg": "var(--color-sidenav-bg)",
        "sidenav-bg-hover": "var(--color-sidenav-bg-hover)",
        "sidenav-bg-active": "var(--color-sidenav-bg-active)",
        "sidenav-text": "var(--color-sidenav-text)",
        "sidenav-text-muted": "var(--color-sidenav-text-muted)",
        "sidenav-text-heading": "var(--color-sidenav-text-heading)",
        "sidenav-border": "var(--color-sidenav-border)",
        "sidenav-icon": "var(--color-sidenav-icon)",
      },
      fontFamily: {
        headline: ["var(--font-headline)"],
        body: ["var(--font-body)"],
        label: ["var(--font-label)"],
        mono: ["var(--font-mono)"],
      },
      borderRadius: {
        DEFAULT: "8px",
        sm: "6px",
        md: "8px",
        lg: "12px",
        xl: "16px",
        full: "9999px",
      },
      boxShadow: {
        brutalist: "var(--shadow-brutalist)",
        "brutalist-soft": "var(--shadow-brutalist-soft)",
        "brutalist-left": "var(--shadow-brutalist-left)",
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        ambient: "var(--shadow-ambient)",
        "brutalist-error": "var(--shadow-error)",
      },
      spacing: {
        sidenav: "var(--sidenav-width)",
        "sidenav-collapsed": "var(--sidenav-collapsed-width)",
        topbar: "var(--topbar-height)",
        copilot: "var(--copilot-width)",
      },
      screens: {
        "3xl": "1792px",
        "4xl": "2048px",
      },
    },
  },
};

export default config;
