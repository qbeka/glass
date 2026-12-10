import { defineConfig } from 'tsup';
export default defineConfig({
  entry: { index: 'src/index.ts', core: 'src/core/index.ts', react: 'src/react/index.ts', ui: 'src/ui/index.ts' },
  format: ['esm'],
  dts: true,
  clean: true,
  external: ['react', 'react-dom'],
  target: 'es2022',
});
