/**
 * Enterplan — Tailwind theme
 * Source of truth: enterplan_brand_identity_design_system.md
 *
 * Strategy:
 *  1. Semantic brand tokens (brand-*, canvas, surface, line, ink, success…)
 *     are backed by the CSS custom properties declared in src/styles/globals.css.
 *  2. The generic Tailwind palettes used across the codebase for UI chrome
 *     (slate / gray / zinc / neutral → navy neutrals, indigo / blue → electric
 *     blue) are re-mapped onto the Enterplan scales so every existing utility
 *     class renders on-brand without per-file churn.
 *  3. Geometry (radii) and elevation (shadows) follow the architectural spec:
 *     8–12px radii, crisp 1px borders, very soft navy-tinted shadows.
 */

/** Helper: colour backed by an "R G B" CSS variable so opacity modifiers work. */
const v = (name) => `rgb(var(${name}) / <alpha-value>)`

/* ── Navy neutral scale (derived from logo #1C2434 + canvas #F8F9FA) ── */
const navy = {
  50: "#F8F9FA", // --bg-canvas
  100: "#F1F3F6", // --bg-surface-subtle
  200: "#E2E6ED", // --border-default
  300: "#CBD2DF", // --border-strong
  400: "#8792A8", // --text-muted
  500: "#6B7790",
  600: "#525E75", // --text-secondary
  700: "#3B465C",
  800: "#2A354B", // dark button hover
  900: "#1C2434", // --color-brand-navy / --text-primary
  950: "#0F141E", // --dark-bg-canvas
}

/* ── Electric blue scale (anchored on logo focal dot #1A4BE6) ── */
const electric = {
  50: "#EEF3FF", // --color-brand-blue-light
  100: "#D6E2FF", // badge border
  200: "#B3C8FF",
  300: "#85A6FF",
  400: "#5A82FA",
  500: "#3B6BFF", // --dark-brand-blue
  600: "#1A4BE6", // --color-brand-blue
  700: "#143BB8", // --color-brand-blue-hover
  800: "#10308F",
  900: "#0E2770",
  950: "#0A1A4A",
}

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/layouts/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/config/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/templates/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      screens: {
        xs: "475px",
      },
      zIndex: {
        dropdown: "var(--z-dropdown, 110)",
      },

      colors: {
        /* ── Semantic Enterplan tokens ───────────────────── */
        brand: {
          navy: v("--color-brand-navy-rgb"),
          "navy-hover": "#2A354B",
          blue: v("--color-brand-blue-rgb"),
          "blue-hover": v("--color-brand-blue-hover-rgb"),
          "blue-light": v("--color-brand-blue-light-rgb"),
          "blue-border": "#D6E2FF",
        },
        canvas: v("--bg-canvas-rgb"),
        surface: {
          DEFAULT: v("--bg-surface-rgb"),
          subtle: v("--bg-surface-subtle-rgb"),
        },
        line: {
          DEFAULT: v("--border-default-rgb"),
          strong: v("--border-strong-rgb"),
        },
        ink: {
          DEFAULT: v("--text-primary-rgb"),
          secondary: v("--text-secondary-rgb"),
          muted: v("--text-muted-rgb"),
          "on-accent": v("--text-on-accent-rgb"),
        },
        success: { DEFAULT: "#10B981", light: "#ECFDF5" },
        warning: { DEFAULT: "#F59E0B", light: "#FFFBEB" },
        danger: { DEFAULT: "#EF4444", light: "#FEF2F2" },
        info: { DEFAULT: "#1A4BE6", light: "#EEF3FF" },

        /* Legacy aliases kept so existing components stay on-brand */
        primary: {
          light: "#EEF3FF",
          DEFAULT: "#1A4BE6",
          dark: "#143BB8",
        },
        secondary: {
          light: "#F1F3F6",
          DEFAULT: "#1C2434",
          dark: "#2A354B",
        },

        /* ── Palette re-mapping onto brand scales ────────── */
        slate: navy,
        gray: navy,
        zinc: navy,
        neutral: navy,
        indigo: electric,
        blue: electric,
      },

      fontFamily: {
        // Latin glyphs → Plus Jakarta Sans, Arabic glyphs fall through to IBM Plex Sans Arabic
        sans: [
          "var(--font-jakarta)",
          "var(--font-plex-arabic)",
          "Plus Jakarta Sans",
          "IBM Plex Sans Arabic",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
        arabic: ["var(--font-plex-arabic)", "IBM Plex Sans Arabic", "sans-serif"],
        mono: ["var(--font-jetbrains)", "JetBrains Mono", "ui-monospace", "monospace"],
        // Legacy class names (font-cairo / font-tajawal) now resolve to the brand stack
        cairo: ["var(--font-jakarta)", "var(--font-plex-arabic)", "sans-serif"],
        tajawal: ["var(--font-jakarta)", "var(--font-plex-arabic)", "sans-serif"],
      },

      fontWeight: {
        // Brand type scale tops out at 700 — clamp heavier legacy weights
        extrabold: "700",
        black: "700",
      },

      fontSize: {
        // Enterplan type scale
        display: ["1.75rem", { lineHeight: "1.2", letterSpacing: "-0.02em", fontWeight: "700" }],
        heading: ["1.25rem", { lineHeight: "1.3", letterSpacing: "-0.01em", fontWeight: "600" }],
        title: ["1rem", { lineHeight: "1.4", fontWeight: "600" }],
        body: ["0.875rem", { lineHeight: "1.5" }],
        meta: ["0.75rem", { lineHeight: "1.4", fontWeight: "500" }],
      },

      borderRadius: {
        // Architectural geometry: sharp-yet-approachable (6 / 8 / 12px)
        sm: "var(--radius-sm)", // 6px — badges
        md: "var(--radius-sm)", // 6px
        lg: "var(--radius-md)", // 8px — buttons, inputs
        xl: "var(--radius-lg)", // 12px — cards, modals
        "2xl": "var(--radius-lg)", // clamp oversized radii back to 12px
        "3xl": "1rem", // 16px — hero / marketing containers only
      },

      boxShadow: {
        // Navy-tinted, subtle elevation — borders carry the structure
        xs: "0 1px 1px 0 rgba(28, 36, 52, 0.03)",
        sm: "var(--shadow-sm)",
        DEFAULT: "0 1px 3px 0 rgba(28, 36, 52, 0.06), 0 1px 2px -1px rgba(28, 36, 52, 0.04)",
        md: "var(--shadow-md)",
        lg: "0 8px 24px -6px rgba(28, 36, 52, 0.08), 0 2px 6px -2px rgba(28, 36, 52, 0.04)",
        xl: "0 16px 32px -8px rgba(28, 36, 52, 0.10), 0 4px 8px -4px rgba(28, 36, 52, 0.04)",
        "2xl": "0 24px 48px -12px rgba(28, 36, 52, 0.16)",
        focus: "0 0 0 3px rgba(26, 75, 230, 0.25)",
        "focus-soft": "0 0 0 3px #EEF3FF",
      },

      ringColor: {
        DEFAULT: "#1A4BE6",
      },

      keyframes: {
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(20px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
      },
      animation: {
        "fade-in-up": "fade-in-up 0.6s ease-out forwards",
        "fade-in": "fade-in 0.5s ease-out forwards",
      },
    },
  },
  plugins: [],
}
