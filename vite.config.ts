import path from 'path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  server: {
    proxy: {
      // Relative /api/v1 calls reach the deployed backend (CloudFront -> Lambda) during development.
      // Override with API_PROXY_TARGET, for example http://127.0.0.1:3000 for a local backend.
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'https://d3k6uopdq3bto4.cloudfront.net',
        changeOrigin: true,
      },
    },
  },
});
