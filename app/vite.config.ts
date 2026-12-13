import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages user site → served from the domain root.
// The preview build overrides `base` with --base=/anteprima/.
export default defineConfig({
  base: '/',
  plugins: [react()],
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // keep the heavy 3D stack in its own lazily-loaded chunk
        manualChunks(id) {
          if (id.includes('preload-helper') || id.includes('commonjsHelpers')) return 'react';
          if (!id.includes('node_modules')) return;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (/node_modules\/three\//.test(id)) return 'three';
          if (/node_modules\/(gsap|lenis)\//.test(id)) return 'motion';
          if (/node_modules\/(@react-three|three-stdlib|troika|maath|camera-controls|meshline|@monogrid|stats-gl|detect-gpu|hls.js|@use-gesture)/.test(id)) return 'r3f';
        },
      },
    },
  },
});
