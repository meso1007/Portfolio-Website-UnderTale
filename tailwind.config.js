/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './index.tsx',
    './App.tsx',
    './components/**/*.{ts,tsx}',
    './views/**/*.{ts,tsx}',
    './config/**/*.{ts,tsx}',
    './utils/**/*.{ts,tsx}',
    './constants.ts',
  ],
  theme: {
    extend: {
      fontFamily: {
        '8bit': ['"Press Start 2P"', 'cursive'],
        'pixel': ['"DotGothic16"', 'sans-serif'],
      },
      colors: {
        'ut-black': '#000000',
        'ut-white': '#FFFFFF',
        'ut-yellow': '#FFFF00',
        'ut-red': '#FF0000',
        'ut-gray': '#808080',
        'ut-blue': '#38bdf8',
      },
      keyframes: {
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '25%': { transform: 'translateX(-2px)' },
          '75%': { transform: 'translateX(2px)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-4px)' },
        },
        glitch: {
          '0%': { transform: 'translate(0)' },
          '20%': { transform: 'translate(-2px, 2px)' },
          '40%': { transform: 'translate(-2px, -2px)' },
          '60%': { transform: 'translate(2px, 2px)' },
          '80%': { transform: 'translate(2px, -2px)' },
          '100%': { transform: 'translate(0)' },
        },
        flip: {
          '0%': { transform: 'rotateX(0deg)' },
          '50%': { transform: 'rotateX(90deg)' },
          '100%': { transform: 'rotateX(0deg)' },
        },
        twinkle: {
          '0%, 100%': { opacity: '0.15', transform: 'scale(0.85)' },
          '50%': { opacity: '0.95', transform: 'scale(1.15)' },
        },
        shoot: {
          '0%': { transform: 'translate3d(0, 0, 0) rotate(-18deg)', opacity: '0' },
          '12%': { opacity: '1' },
          '100%': { transform: 'translate3d(-72vw, 26vh, 0) rotate(-18deg)', opacity: '0' },
        },
      },
      animation: {
        shake: 'shake 0.2s ease-in-out infinite',
        flip: 'flip 0.75s ease-in-out',
        twinkle: 'twinkle 4.5s ease-in-out infinite',
        shoot: 'shoot 6s ease-out 1.2s 1 both',
        float: 'float 2s ease-in-out infinite',
        glitch: 'glitch 0.3s cubic-bezier(.25, .46, .45, .94) both infinite',
      },
    },
  },
  plugins: [],
};
