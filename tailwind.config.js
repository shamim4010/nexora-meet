/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        base: "#080B0A",
        deep: "#060908",
        panel: "#0D110F",
        surface: "#141916",
        raised: "#1C231E",
        line: "rgba(235, 242, 238, 0.08)",
        primary: "#00E58B",
        primarydim: "#00CE7C",
        ink: "#F5F7F6",
        secondary: "#B7C0BA",
        muted: "#929C96",
      },
      fontFamily: {
        sans: ["'Hind Siliguri'", "system-ui", "sans-serif"],
        display: ["'Bricolage Grotesque'", "'Hind Siliguri'", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      maxWidth: {
        content: "1440px",
      },
    },
  },
  plugins: [],
};
