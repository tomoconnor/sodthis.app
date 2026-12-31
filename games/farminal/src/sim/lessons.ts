/** What a lesson counts. `done` counts things as they happen; the rest look at the farm as it is. */
export type Counts =
  | { done: 'till' | 'plant' | 'harvest' | 'water' | 'day' }
  | { have: 'corn' | 'silos' | 'wells' | 'pipes' | 'piped' | 'house' | 'hands' | 'hedges' | 'apples' }
  | { have: 'drones' | 'plots' | 'plans' | 'depots' | 'thinkers' }
  | { have: 'factories' | 'making' | 'paddocks' | 'animals' | 'filled' | 'fancy' };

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
    how: 'Tap Till, then tap the grass beside the road, one tile at a time.',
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
    how: 'Crops still grow dry, but give more if watered every day. Sow some, tap Water, then tap each one.',
    count: { done: 'water' },
    goal: 8,
    pays: 30,
    press: ['water'],
  },
  {
    job: 'Learn to grow corn',
    how: 'Selling gives you ideas. Tap the light bulb to spend them. One lets you drag to till.',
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
    how: 'Pipes carry the water further. Tap Build, then Pipe, and drag away from the well. Each must touch the last. They can go under roads.',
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
    how: 'Your shack can be rebuilt. When you have the money, tap it.',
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
    job: 'Hedge a field',
    how: 'Hedges keep off storms and frost, and take up no room. Tap Build, then Hedge, and drag a box round your crops.',
    count: { have: 'hedges' },
    goal: 12,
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
    how: 'Each new house gives you longer days and more beds. Tap your house to see what is next.',
    count: { have: 'house' },
    goal: 4,
    pays: 700,
    press: ['house'],
  },
  {
    job: 'Build a factory',
    how: 'It turns what you grow into something dearer. It must touch a road. Tap Build, then Factory.',
    count: { have: 'factories' },
    goal: 1,
    pays: 100,
    press: ['build', 'factory', 'confirm'],
  },
  {
    job: 'Set the factory to work',
    how: 'Tap it and choose what to make. What it needs is kept back each night, and the rest still sells.',
    count: { have: 'making' },
    goal: 1,
    pays: 200,
    press: ['move'],
  },
  {
    job: 'Build a paddock',
    how: 'Animals need no picking or sowing. A paddock must touch a road. Tap Build, then Paddock.',
    count: { have: 'paddocks' },
    goal: 1,
    pays: 200,
    press: ['build', 'paddock', 'confirm'],
  },
  {
    job: 'Buy 4 hens',
    how: 'Tap the paddock. Hens eat one wheat a day each and give two eggs. Hungry hens give none.',
    count: { have: 'animals' },
    goal: 4,
    pays: 200,
    press: ['move'],
  },
  {
    job: 'Fill an order',
    how: 'Shops pay far more for what they ask for. When some come in, a clipboard appears. Tap it and take one you can make in time.',
    count: { have: 'filled' },
    goal: 1,
    pays: 500,
    press: ['orders'],
  },
  {
    job: 'Run 4 factories',
    how: 'Selling lots of one thing makes it cheap. Make different things, and all of them sell well.',
    count: { have: 'making' },
    goal: 4,
    pays: 800,
    press: ['build', 'factory', 'confirm'],
  },
  {
    job: 'Make cake, jumpers or pizza',
    how: 'These use what your other factories make, and are worth the most. Learn one from the light bulb.',
    count: { have: 'fancy' },
    goal: 1,
    pays: 1500,
    press: ['ideas'],
  },
  {
    job: 'Build the headquarters',
    how: 'Tap your house to see what comes next.',
    count: { have: 'house' },
    goal: 7,
    pays: 0,
    press: ['house'],
  },
  {
    job: 'Buy 2 drones',
    how: 'Tap the drone button beside Next day. Drones do farm work anywhere, with no road.',
    count: { have: 'drones' },
    goal: 2,
    pays: 500,
    press: ['valley'],
  },
  {
    job: 'Give the drones a field',
    how: 'Tap the drone button, then a square on the map, then a crop. Drones till, sow and pick all of it.',
    count: { have: 'plans' },
    goal: 1,
    pays: 500,
    press: ['valley'],
  },
  {
    job: 'Buy some land',
    how: 'Each square on the map is different. Riverside is always wet, and rich soil gives more.',
    count: { have: 'plots' },
    goal: 5,
    pays: 1500,
    press: ['valley'],
  },
  {
    job: 'Put a drone on ideas',
    how: 'Drones in the field need work to do. When there is not enough, move some to seeds or ideas.',
    count: { have: 'thinkers' },
    goal: 1,
    pays: 1000,
    press: ['valley'],
  },
  {
    job: 'Build a depot',
    how: 'Whole fields fill silos fast, and then the picking stops. A depot holds as much as 12.',
    count: { have: 'depots' },
    goal: 1,
    pays: 2000,
    press: ['build', 'depot', 'confirm'],
  },
  {
    job: 'Own 10 plots',
    how: 'More land needs more drones. Grow different things in different fields, or prices sink.',
    count: { have: 'plots' },
    goal: 10,
    pays: 6000,
    press: ['valley'],
  },
  {
    job: 'Own the whole valley',
    how: 'Every square on the map. Nobody else was using it.',
    count: { have: 'plots' },
    goal: 16,
    pays: 15000,
    press: ['valley'],
  },
  {
    job: 'Build the tower',
    how: 'Tap your house. It would be nice to see all of this at once.',
    count: { have: 'house' },
    goal: 8,
    pays: 0,
    press: ['house'],
  },
];

/** Where the third phase starts. Jobs left over from before are dropped then, or they would hide it. */
export const VALLEY_LESSON = LESSONS.findIndex((l) => 'have' in l.count && l.count.have === 'drones');
