import { testReplays } from './replays';

// Split by level so Vitest can run the parts side by side.
testReplays(20, 25);
