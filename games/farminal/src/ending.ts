import { type Farm, LAND_SQUARES, TOWNS } from './sim';
import { button, element } from './ui';

/** Two endings. The fifth phase is the first, about a minute long, and is not the end. The seventh has the other. */

interface Step {
  /** Seconds before the next one. 0 waits for a button. */
  readonly lasts: number;
  readonly show: (box: HTMLElement) => void;
}
const count = (n: number): string => n.toLocaleString('en-GB');
const plural = (n: number, one: string, many = `${one}s`): string => `${count(n)} ${n === 1 ? one : many}`;

/** The numbers of a whole game, for the credits and for the file. */
export function numbers(farm: Farm): readonly (readonly [string, string])[] {
  const { world, space } = farm;
  return [
    ['Days on the farm', count(farm.day)],
    ['Months on the map', count(world?.month ?? 0)],
    ['Goods sold', `$${count(farm.earned)}`],
    ['Orders sent', count(farm.filled)],
    ['Farmhands', count(farm.hands.length)],
    ['Drones', count(farm.droneCount)],
    ['Letters from Gran', count(farm.rescued)],
    ['Towns that moved away', count(TOWNS.size - (world?.townsLeft ?? 0))],
    ['Crews', count(world?.crews ?? 0)],
    ['Squares of the world farmed', `${count(world?.count ?? 0)} of ${count(LAND_SQUARES)}`],
    ...(space
      ? ([
          ['Years among the stars', count(space.year)],
          ['Stars farmed', count(space.count)],
          ['Farms that went astray', count(space.lost)],
        ] as const)
      : []),
  ];
}

const line = (text: string, lasts = 3.6): Step => ({ lasts, show: (box) => void element('p', 'line', box, text) });
const title = (under: string): Step => ({
  lasts: 5,
  show: (box) => {
    element('h2', '', box, 'Farminal');
    element('p', 'small', box, under);
  },
});
const page = (name: string, rows: readonly (readonly [string, string])[]): Step => ({
  lasts: 8,
  show: (box) => {
    const roll = element('div', 'roll', box);
    element('h3', '', roll, name);
    for (const [what, value] of rows) {
      const row = element('p', '', roll);
      element('span', '', row, what);
      element('b', '', row, value);
    }
  },
});
const inNumbers = (farm: Farm): Step[] => {
  const list = numbers(farm);
  const half = Math.ceil(list.length / 2);
  return [page('In numbers', list.slice(0, half)), page('And', list.slice(half))];
};

export class Ending {
  private box: HTMLElement | null = null;
  private steps: Step[] = [];
  private at = -1;
  private left = 0;

  constructor(
    private readonly root: HTMLElement,
    /** A quiet chord for each step, counted from the start. */
    private readonly chord: (step: number) => void,
  ) {}

  get on(): boolean {
    return this.box !== null;
  }
  private begin(still: boolean, steps: Step[]): void {
    this.stop();
    this.box = element('div', `ending${still ? ' still' : ''}`, this.root);
    this.root.classList.add('is-ending');
    // A tap hurries it along, but never past the last page.
    this.box.addEventListener('click', (e) => {
      if (!(e.target instanceof HTMLButtonElement) && this.steps[this.at]?.lasts > 0) this.next();
    });
    this.steps = steps;
    this.at = -1;
    this.next();
  }
  /** The false one, once the world is farmed. `done` is called when it has been closed. */
  play(farm: Farm, still: boolean, done: () => void): void {
    this.begin(still, [
      line('There is nothing left to farm.'),
      line('You began with a shed, a silo and some wheat.'),
      line(`It took ${plural(farm.day, 'day')}, and then ${plural(farm.world?.month ?? 0, 'month')}.`),
      line('Nobody asked you to stop.'),
      line('It is very tidy.'),
      title('The end'),
      page('With', [
        ['Farmer', 'You'],
        ['Bank', 'You'],
        ['Weather', 'Itself'],
        ['Gran', 'Gran'],
        ['Everyone else', 'Moved away'],
      ]),
      ...inNumbers(farm),
      page('A Sod This game', [
        ['Inspired by', 'Farminal, for the terminal'],
        ['Hens harmed', 'None'],
        ['Hens asked', 'None'],
      ]),
      this.lastPage('The farm waits for the player.', [
        ['', () => save(farm), 'Save the numbers', false],
        ['main', done, 'Carry on', true],
      ]),
    ]);
  }
  /** The real one. */
  finish(farm: Farm, still: boolean, again: () => void, stay: () => void): void {
    const { space } = farm;
    const left = space?.end === 2;
    this.begin(still, [
      ...(left
        ? [
            line('You left one.'),
            line('Nobody tilled round it. Nobody asked it for anything.'),
            line('It dropped its seeds where it liked.'),
            line('After a while there was grass, and then a hen.'),
          ]
        : [
            line('You picked all of it.'),
            line('There was rather a lot.'),
            line('You looked for something else to do.'),
            line('For the first time, there was nothing.'),
          ]),
      line(left ? 'Nobody knows where the hen came from.' : 'It was very quiet. You could hear yourself farm.', 4.4),
      title('The end. Really, this time.'),
      ...inNumbers(farm),
      page('With thanks to', [
        ['The hens', 'All of them'],
        ['Gran', 'For the seeds'],
        ['The other farms', 'Mostly'],
        ['You', 'For stopping'],
      ]),
      this.lastPage(
        left ? 'It looks like a good spot for a farm.' : 'There is always another shed, another silo and some wheat.',
        [
          ['main', again, 'Start a new farm', true],
          ['', () => save(farm), 'Save the numbers', false],
          ['', stay, 'Stay here', true],
        ],
      ),
    ]);
    this.box?.classList.add('clear');
  }
  private lastPage(
    text: string,
    buttons: readonly (readonly [className: string, act: () => void, text: string, closes: boolean])[],
  ): Step {
    return {
      lasts: 0,
      show: (box) => {
        element('p', 'line', box, text);
        const row = element('div', 'last', box);
        for (const [className, act, words, closes] of buttons)
          button(
            className,
            row,
            () => {
              if (closes) this.stop();
              act();
            },
            words,
          );
      },
    };
  }
  private next(): void {
    const { box } = this;
    const step = this.steps[++this.at];
    if (!box || !step) return;
    this.left = step.lasts;
    box.replaceChildren();
    const page = element('div', 'page', box);
    step.show(page);
    this.chord(this.at);
  }
  tick(dt: number): void {
    if (!this.box || this.left <= 0) return;
    this.left -= dt;
    if (this.left <= 0) this.next();
  }
  stop(): void {
    this.box?.remove();
    this.box = null;
    this.root.classList.remove('is-ending');
  }
}

/** Puts the numbers in a file. Nothing leaves the device. */
function save(farm: Farm): void {
  const text = ['Farminal', '', ...numbers(farm).map(([name, value]) => `${name}: ${value}`), ''].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = 'farminal.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
