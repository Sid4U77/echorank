/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f1f0fd",
          100: "#e3e1fb",
          500: "#7f77dd",
          600: "#6c64d6",
          700: "#5a52c4",
        },
      },
    },
  },
  plugins: [],
};
