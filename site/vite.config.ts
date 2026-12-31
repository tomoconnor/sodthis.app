import { defineConfig } from 'vitest/config';
import { render } from './render.ts';

export default defineConfig({
  base: '/',
  plugins: [{ name: 'homepage', transformIndexHtml: { order: 'pre', handler: render } }],
  test: { include: ['tests/**/*.test.ts'] },
});
