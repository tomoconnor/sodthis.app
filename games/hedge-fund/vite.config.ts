import { defineConfig } from 'vitest/config';
import { gameConfig } from '../../vite.shared.ts';

const shared = gameConfig('hedge-fund');

export default defineConfig({ ...shared, test: { ...shared.test, testTimeout: 60000 } });
