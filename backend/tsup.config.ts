import { defineConfig } from 'tsup';

// One bundled ESM file; the shared workspace package is inlined so Render only needs node_modules for real deps.
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  clean: true,
  sourcemap: true,
  noExternal: ['@stylesage/shared'],
  external: ['mongodb-memory-server'], // dev-only fallback, never loaded in production
});
