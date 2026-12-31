import { testCentreLoses } from './replays';

// Split by level so Vitest can run the parts side by side.
testCentreLoses(10, 15);
