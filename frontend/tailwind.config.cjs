/**
 * Tailwind compile-time configuration. This used to be an inline <script> that the Tailwind CDN read in
 * the browser; compiling it at build time is what lets the page drop 'unsafe-eval' from its CSP.
 */
module.exports = {
  content: ['./index.html', './js/**/*.js'],
  theme: {
    extend: {
      colors: {
        tussar: { 50: '#FDFBF7', 100: '#F7F2E8', 200: '#EFE6D5', 300: '#E2D3B8', 900: '#1D1814' },
        sindoor: { 600: '#9E2228', 700: '#7D171C', 800: '#5C0F13', 900: '#3D090C' },
        zari: { 300: '#F5DF96', 400: '#E8C563', 500: '#D4A838', 600: '#B58922' }
      },
      fontFamily: {
        inter: ['"Inter"', 'system-ui', 'sans-serif'],
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      },
      boxShadow: {
        editorial: '0 28px 72px -16px rgba(48, 32, 18, 0.16), 0 6px 20px -4px rgba(48, 32, 18, 0.06)',
        glass: '0 14px 36px -10px rgba(56, 38, 22, 0.12), inset 0 1px 0 0 rgba(255, 255, 255, 0.75)',
        'card-float': '0 22px 44px -12px rgba(44, 28, 16, 0.28), 0 0 0 1px rgba(255, 255, 255, 0.65)'
      }
    }
  }
};
