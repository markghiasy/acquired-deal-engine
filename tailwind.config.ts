import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          // Background / surface ramp — very dark navy through panel surfaces.
          900: "#0A1220",
          850: "#0D1524",
          800: "#101B2E",
          700: "#152238",
          600: "#1E2F47",
          500: "#2A3F5C",
        },
        mint: {
          DEFAULT: "#2DE0BE",
          dim: "#1FA88E",
          faint: "rgba(45, 224, 190, 0.12)",
        },
        amber: {
          DEFAULT: "#E8B04B",
          dim: "#A87F2F",
          faint: "rgba(232, 176, 75, 0.12)",
        },
        risk: {
          DEFAULT: "#F2666B",
          faint: "rgba(242, 102, 107, 0.12)",
        },
        muted: "#7C8DA6",
        bright: "#E6EDF7",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
    },
  },
  plugins: [],
};

export default config;
