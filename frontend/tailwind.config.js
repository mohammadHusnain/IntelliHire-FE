/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "rgb(var(--brand-rgb) / <alpha-value>)",
          hover: "rgb(var(--brand-hover-rgb) / <alpha-value>)",
          soft: "rgb(var(--brand-soft-rgb) / <alpha-value>)",
          muted: "rgb(var(--brand-muted-rgb) / <alpha-value>)",
          art: "rgb(var(--brand-art-rgb) / <alpha-value>)",
        },
        ink: {
          DEFAULT: "rgb(var(--ink-rgb) / <alpha-value>)",
          soft: "rgb(var(--ink-soft-rgb) / <alpha-value>)",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      // Orange words and faint words are darker inside the portals, where people read for hours (styles/portal.css).
      textColor: {
        brand: { DEFAULT: "rgb(var(--brand-text-rgb) / <alpha-value>)" },
        stone: { 400: "rgb(var(--faint-rgb) / <alpha-value>)" },
      },
      placeholderColor: { stone: { 400: "rgb(var(--faint-rgb) / <alpha-value>)" } },
      boxShadow: { float: "0 16px 40px -12px rgb(13 13 13 / 0.22)" },
      borderRadius: {
        "3xl": "var(--r-3xl)",
        "2xl": "var(--r-2xl)",
        xl: "var(--r-xl)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        // set in src/styles/fonts.css
        sans: ["var(--font-ui)"],
        display: ["var(--font-heading)"],
        mono: ["var(--font-mono)"],
      },
      screens: {
        xs: "22rem",
      },
    },
  },
  plugins: [],
}

