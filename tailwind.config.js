/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        base: "#080B0A",
        surface: "#111714",
        panel: "#0D120F",
        primary: "#00E58B",
        secondary: "#00BFA5",
        ink: "#F5F7F6",
        muted: "#929C96",
        line: "#1E2A24",
      },
      fontFamily: {
        sans: ["'Hind Siliguri'", "system-ui", "sans-serif"],
        display: ["'Bricolage Grotesque'", "'Hind Siliguri'", "sans-serif"],
      },
    },
  },
  plugins: [],
};
