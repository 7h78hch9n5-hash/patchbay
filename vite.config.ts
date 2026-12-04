import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const port = Number(process.env.PORT ?? 8787);

export default defineConfig({
  // Relative paths, so the built app also runs from a folder or as a hosted page with no server.
  base: './',
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': `http://localhost:${port}` } },
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.ts'] },
});
