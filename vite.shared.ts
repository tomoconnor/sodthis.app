/** Vite and Vitest settings for a game. A plain object, because Silt is on older major versions than the rest. */
export const gameConfig = (slug: string) => ({
  // Absolute, so that a link without its trailing slash still finds its files.
  base: `/${slug}/`,
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
  test: { include: ['tests/**/*.test.ts'] },
});
