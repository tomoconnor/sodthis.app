/** What a lesson counts. `done` counts things as they happen; the rest look at the farm as it is. */
export type Counts =
  | { done: 'till' | 'plant' | 'harvest' | 'water' | 'day' }
  | { have: 'corn' | 'silos' | 'wells' | 'pipes' | 'piped' | 'house' | 'hands' | 'hedges' | 'apples' };

export interface Lesson {
  /** The job, in a few words. */
  readonly job: string;
  /** How, and why it is worth doing. */
  readonly how: string;
  readonly count: Counts;
  readonly goal: number;
  /** Dollars for doing it. Each pays for most of what the next one needs. */
  readonly pays: number;
  /** The buttons to press, in order. */
  readonly press: readonly string[];
}

/** One small job at a time, in the order things first matter. */
export const LESSONS: readonly Lesson[] = [
  {
    job: 'Till 8 tiles',
    how: 'Tap Till, then drag over the grass beside the road.',
    count: { done: 'till' },
    goal: 8,
    pays: 10,
    press: ['till'],
  },
  {
    job: 'Sow 8 wheat',
    how: 'Tap Sow, then drag over the soil you made.',
    count: { done: 'plant' },
    goal: 8,
    pays: 10,
    press: ['plant'],
  },
  {
    job: 'Let it grow',
    how: 'Wheat takes 2 days. Press Next day twice.',
    count: { done: 'day' },
    goal: 2,
    pays: 10,
    press: ['day'],
  },
  {
    job: 'Pick 8 wheat',
    how: 'Gold means ready. Tap Pick and drag over it. It sells by itself overnight.',
    count: { done: 'harvest' },
    goal: 8,
    pays: 20,
    press: ['harvest'],
  },
  {
    job: 'Water 8 crops',
    how: 'Crops still grow dry, but give more if watered every day. Sow some, tap Water and drag.',
    count: { done: 'water' },
    goal: 8,
    pays: 30,
    press: ['water'],
  },
  {
    job: 'Learn to grow corn',
    how: 'Selling gives you ideas. Tap the light bulb to spend them.',
    count: { have: 'corn' },
    goal: 1,
    pays: 40,
    press: ['ideas'],
  },
  {
    job: 'Build a second silo',
    how: 'Silos hold what you pick until it sells. Tap Build, then Silo, then a tile touching the road.',
    count: { have: 'silos' },
    goal: 2,
    pays: 100,
    press: ['build', 'silo', 'confirm'],
  },
  {
    job: 'Dig a well',
    how: 'It waters 2 tiles all round, every day, so you need not. Tap Build, then Well. Blue shows what it will water.',
    count: { have: 'wells' },
    goal: 1,
    pays: 40,
    press: ['build', 'well', 'confirm'],
  },
  {
    job: 'Lay 5 pipes from the well',
    how: 'Pipes carry the water further. Tap Build, then Pipe, and drag away from the well. Each must touch the last.',
    count: { have: 'pipes' },
    goal: 5,
    pays: 40,
    press: ['build', 'pipe', 'confirm'],
  },
  {
    job: 'Grow 12 crops in the blue',
    how: 'The blue ground is watered for you. Sow there, and every crop gives more.',
    count: { have: 'piped' },
    goal: 12,
    pays: 80,
    press: ['plant'],
  },
  {
    job: 'Move into the cottage',
    how: 'Your shack can be rebuilt. Tap the house button, or the shack itself.',
    count: { have: 'house' },
    goal: 1,
    pays: 60,
    press: ['house'],
  },
  {
    job: 'Hire a farmhand',
    how: 'A farmhand picks, then sows the same crop again. Tap the light bulb. Then press play, and the days pass by themselves.',
    count: { have: 'hands' },
    goal: 1,
    pays: 60,
    press: ['ideas'],
  },
  {
    job: 'Plant 2 hedges',
    how: 'Storms and frost ruin crops. A hedge shelters 2 tiles all round. Tap Build, then Hedge.',
    count: { have: 'hedges' },
    goal: 2,
    pays: 100,
    press: ['build', 'hedge', 'confirm'],
  },
  {
    job: 'Grow 6 apple trees',
    how: 'They only grow where it is wet, so plant them in the blue. They fruit again and again. Learn them from the light bulb.',
    count: { have: 'apples' },
    goal: 6,
    pays: 150,
    press: ['plant', 'apples'],
  },
  {
    job: 'Rebuild the farmhouse',
    how: 'Each new house gives you longer days and more beds. Tap the house button to see what is next.',
    count: { have: 'house' },
    goal: 4,
    pays: 0,
    press: ['house'],
  },
];
