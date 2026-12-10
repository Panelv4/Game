import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative asset paths so the Android WebView build works from file://
  server: {
    host: true,
    port: 5173,
    allowedHosts: true,
    watch: {
      ignored: ['android/**', 'dist/**'],
    },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
    assetsInlineLimit: 0,
  },
});
