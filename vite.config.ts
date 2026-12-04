import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const port = Number(process.env.PORT ?? 8787);

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': `http://localhost:${port}` } },
  test: { include: ['src/**/*.test.ts', 'server/**/*.test.ts'] },
});
