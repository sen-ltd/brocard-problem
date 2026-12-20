import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/portfolio/brocard-problem/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  test: {
    testTimeout: 120000,
  },
});
