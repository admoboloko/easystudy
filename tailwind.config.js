/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
      "./app/**/*.{js,ts,jsx,tsx,mdx}",
      "./pages/**/*.{js,ts,jsx,tsx,mdx}",
      "./components/**/*.{js,ts,jsx,tsx,mdx}",
    ],
    theme: {
      extend: {
        colors: {
          primary: "var(--background)",
          secondary: "var(--foreground)",
        },
        animation: {
          shine: 'shine 3s infinite ease-in-out',
        },
        keyframes: {
          shine: {
            '0%': { transform: 'translateX(-120%) skewX(-20deg)' },
            '25%': { transform: 'translateX(120%) skewX(-20deg)' },
            '100%': { transform: 'translateX(120%) skewX(-20deg)' },
          },
        },
      },
    },
    plugins: [],
  } 