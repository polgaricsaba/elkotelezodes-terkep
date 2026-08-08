/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      // "Field ledger" paletta — a prototípusból, egy fokkal világosítva, hogy
      // a háttér ne legyen szinte fekete. A meleg zöldes tónus megmarad.
      colors: {
        bg: '#2E332A',
        surface: '#383E33',
        raised: '#434A3C',
        line: '#525A49',
        wheat: '#D9A441',
        clay: '#B5563C',
        sage: '#8FA37E',
        ink: '#EDEAE0',
        muted: '#B0B6A2',
        // Sötét szöveg a világos (wheat/gold) gombokon — a háttér világosítása
        // után a `bg` már túl világos lenne kontrasztnak, ezért külön token.
        onwheat: '#20241C',
      },
      fontFamily: {
        sans: ["'Inter'", '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        serif: ["'Fraunces'", 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
}
