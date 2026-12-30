import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function rewritePublicBase(base: string): Plugin {
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const assetPattern = /(["'`])\/(models|textures|hdri|baked)\//g;
  return {
    name: 'rewrite-public-base',
    apply: 'build',
    transform(code, id) {
      if (normalizedBase === '/' || !/\.(ts|tsx)$/.test(id) || id.includes('node_modules')) {
        return null;
      }
      if (!assetPattern.test(code)) return null;
      assetPattern.lastIndex = 0;
      return {
        code: code.replace(assetPattern, `$1${normalizedBase}$2/`),
        map: null,
      };
    },
  };
}

const base = process.env.VITE_BASE || '/';

export default defineConfig({
  base,
  plugins: [react(), rewritePublicBase(base)],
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
