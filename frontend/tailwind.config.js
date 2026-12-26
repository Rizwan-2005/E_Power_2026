/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        brand: ["'Times New Roman'", 'Times', 'Georgia', 'serif'],
      },
      colors: {
        brand: {
          50: '#EEF8F2',
          100: '#D6F0E0',
          200: '#AEE1C3',
          500: '#22C55E',
          600: '#16A34A',
          700: '#166534',
          800: '#0F5132',
          900: '#093420',
        },
        navy: {
          50: '#F0F4F8',
          100: '#D9E2EC',
          700: '#1E3A5F',
          800: '#102A43',
          900: '#0B1F3A',
        },
        ivory: {
          50: '#FCFBF8',
          100: '#FAF9F5',
          200: '#F2EFE6',
        },
        surface: {
          base: '#FFFFFF',
          canvas: '#F6F5F0',
          subtle: '#EFF1EE',
        },
        ink: {
          primary: '#1A202C',
          secondary: '#475569',
          muted: '#64748B',
        },
      },
      boxShadow: {
        card: '0 2px 8px rgba(11, 31, 58, 0.05), 0 1px 2px rgba(11, 31, 58, 0.03)',
        elevated: '0 12px 32px rgba(11, 31, 58, 0.09), 0 2px 6px rgba(11, 31, 58, 0.04)',
      },
    },
  },
  plugins: [],
};
