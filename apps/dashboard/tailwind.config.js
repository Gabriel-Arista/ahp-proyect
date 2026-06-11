/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bgdark: '#0B0F19',
        carddark: '#151D30',
        accentneon: '#10B981',
        accentblue: '#3B82F6',
        accentviolet: '#8B5CF6'
      }
    },
  },
  plugins: [],
}
