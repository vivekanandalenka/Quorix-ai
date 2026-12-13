/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // BRAND: electric violet-blue (replaces every indigo-* class)
        indigo: {
          50: "#f2f1ff", 100: "#e6e4ff", 200: "#d0ccff", 300: "#b1aaff", 400: "#9185ff",
          500: "#7567fb", 600: "#6250ee", 700: "#5240d4", 800: "#4332ab", 900: "#382f86", 950: "#221b55",
        },
        // SECONDARY ACCENT: magenta-violet (replaces every violet-* class)
        violet: {
          50: "#fcf2ff", 100: "#f7e2ff", 200: "#efc6ff", 300: "#e49bff", 400: "#d56bff",
          500: "#c243f7", 600: "#a82bda", 700: "#8b21b3", 800: "#721f91", 900: "#5d1c75", 950: "#3f0d52",
        },
        // LIGHT MODE neutrals: soft lavender-tinted (replaces every gray-* class)
        gray: {
          50: "#f8f8fd", 100: "#f0f0f9", 200: "#e3e4f1", 300: "#cfd1e4", 400: "#9b9fba",
          500: "#6c7093", 600: "#53567a", 700: "#3e4161", 800: "#2a2c47", 900: "#1b1d35", 950: "#0f1021",
        },
        // DARK MODE surfaces: deep midnight navy (replaces every zinc-* class)
        zinc: {
          50: "#f4f5fb", 100: "#e7e9f5", 200: "#d2d6ea", 300: "#adb3d2", 400: "#8790b6",
          500: "#646d96", 600: "#4a5279", 700: "#373e5e", 800: "#262b46", 900: "#1a1e35", 950: "#0f1222",
        },
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #7567fb 0%, #a82bda 100%)",
      },
      boxShadow: {
        glow: "0 6px 22px -6px rgba(117, 103, 251, 0.55)",
      },
    },
  },
  plugins: [],
};