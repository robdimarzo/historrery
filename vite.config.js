import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Multi-page build: the map, the about page and the design spec.
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        about: resolve(import.meta.dirname, 'about.html'),
        design: resolve(import.meta.dirname, 'design.html'),
      },
    },
  },
});
