/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require("nativewind/preset")],
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'text-primary': '#b6ccd7',
        'text-secondary': '#ffffff',
        'text-black': '#000000',
      },
      fontFamily: {
        'poppins': ['Poppins-Regular'],
        'poppins-medium': ['Poppins-Medium'],
        'poppins-bold': ['Poppins-Bold'],
        'roboto': ['Roboto-Regular'],
        'roboto-bold': ['Roboto-Bold'],
        'rubik': ['Rubik-Regular'],
        'rubik-bold': ['Rubik-Bold'],
        'roboto-mono': ['RobotoMono-Regular'],
        'roboto-mono-bold': ['RobotoMono-Bold'],
      },
    },
  },
  plugins: [],
}
