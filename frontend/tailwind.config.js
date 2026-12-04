/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        oat: '#FAF8F4',
        sand: '#F2EDE4',
        sage: {
          50: '#F2F6F4',
          100: '#DCE7E1',
          200: '#B8CFC4',
          500: '#4A6B5D',
          600: '#3B584B',
          700: '#2E463B',
        },
        terracotta: {
          50: '#FDF3EF',
          100: '#F9E1D8',
          500: '#D47858',
          600: '#BC6040',
        },
        ink: '#1F2925',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
