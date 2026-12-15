/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        emeraldBrand: {
          900: '#064e3b',
          800: '#065f46',
          700: '#047857',
          600: '#059669',
          50: '#ecfdf5'
        },
        slateBrand: '#1e293b'
      }
    }
  },
  plugins: []
};
