import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative, so that the build works in any sub-folder.
  base: './',
  plugins: [react()],
  build: { assetsInlineLimit: 0 },
  test: { environment: 'jsdom', restoreMocks: true },
});
