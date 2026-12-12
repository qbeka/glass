import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { rmSync } from 'node:fs';
import { shotPlugin } from './shot-plugin';

/** PORT moves the studio off 5172 (the Playwright config reads the same variable). */
const port = Number(process.env.PORT ?? 5172);

export default defineConfig({
  plugins: [
    react(),
    shotPlugin(),
    // Reference frames in public/ref are local-only comparison material: never ship them
    { name: 'drop-local-refs', apply: 'build', closeBundle: () => rmSync(resolve(__dirname, 'dist/ref'), { recursive: true, force: true }) },
  ],
  resolve: {
    alias: [
      { find: '@qbeka/glass/ui', replacement: resolve(__dirname, '../../packages/glass/src/ui/index.ts') },
      { find: '@qbeka/glass/react', replacement: resolve(__dirname, '../../packages/glass/src/react/index.ts') },
      { find: '@qbeka/glass/core', replacement: resolve(__dirname, '../../packages/glass/src/core/index.ts') },
      { find: '@qbeka/glass', replacement: resolve(__dirname, '../../packages/glass/src/index.ts') },
    ],
  },
  server: { port, strictPort: true },
  preview: { port, strictPort: true },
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
        wrap: resolve(__dirname, 'lab/wrap.html'),
        buttons: resolve(__dirname, 'lab/buttons.html'),
      },
    },
  },
});
