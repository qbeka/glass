import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { rmSync } from 'node:fs';
import { shotPlugin } from './shot-plugin';

export default defineConfig({
  plugins: [
    react(),
    shotPlugin(),
    // Reference frames in public/ref are local-only comparison material: never ship them
    { name: 'drop-local-refs', apply: 'build', closeBundle: () => rmSync(resolve(__dirname, 'dist/ref'), { recursive: true, force: true }) },
  ],
  resolve: {
    alias: [
      { find: '@qbeka/glass/react', replacement: resolve(__dirname, '../../packages/glass/src/react/index.ts') },
      { find: '@qbeka/glass/core', replacement: resolve(__dirname, '../../packages/glass/src/core/index.ts') },
      { find: '@qbeka/glass', replacement: resolve(__dirname, '../../packages/glass/src/index.ts') },
    ],
  },
  server: { port: 5172, strictPort: true },
  preview: { port: 5172, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        demo: resolve(__dirname, 'demo/index.html'),
        controls: resolve(__dirname, 'demo/controls/index.html'),
        lab: resolve(__dirname, 'lab/index.html'),
        labdom: resolve(__dirname, 'lab/dom.html'),
        parity: resolve(__dirname, 'lab/parity.html'),
        readme: resolve(__dirname, 'lab/readme.html'),
      },
    },
  },
});
