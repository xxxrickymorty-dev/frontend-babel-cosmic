import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['three', 'react', 'react-dom'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (!normalized.includes('/node_modules/')) return undefined;
          if (
            normalized.includes('/node_modules/react/') ||
            normalized.includes('/node_modules/react-dom/') ||
            normalized.includes('/node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          if (
            normalized.includes('/node_modules/@react-three/postprocessing/') ||
            normalized.includes('/node_modules/postprocessing/')
          ) {
            return 'postfx-vendor';
          }
          if (
            normalized.includes('/node_modules/@react-three/xr/') ||
            normalized.includes('/node_modules/@pmndrs/xr/')
          ) {
            return 'xr-vendor';
          }
          if (
            normalized.includes('/node_modules/@react-three/fiber/') ||
            normalized.includes('/node_modules/@react-three/drei/')
          ) {
            return 'r3f-vendor';
          }
          if (
            normalized.includes('/node_modules/three/') &&
            !normalized.includes('/node_modules/@iwer/') &&
            !normalized.includes('/node_modules/stats-gl/')
          ) {
            return 'three-vendor';
          }
          return undefined;
        },
      },
    },
  },
});
