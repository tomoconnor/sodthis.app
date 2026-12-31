import { type Farm, LAND_SQUARES, TOWNS } from './sim';
import { button, element } from './ui';

/** The fifth phase: an ending, about a minute long. It is not the end. */

interface Step {
  /** Seconds before the next one. 0 waits for a button. */
  readonly lasts: number;
  readonly show: (box: HTMLElement) => void;
}
const count = (n: number): string => n.toLocaleString('en-GB');
const plural = (n: number, one: string, many = `${one}s`): string => `${count(n)} ${n === 1 ? one : many}`;

/** The numbers of a whole game, for the credits and for the file. */
export function numbers(farm: Farm): readonly (readonly [string, string])[] {
  const { world } = farm;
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
  ];
}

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
  /** `done` is called once it has been closed. */
  play(farm: Farm, still: boolean, done: () => void): void {
    this.stop();
    this.box = element('div', `ending${still ? ' still' : ''}`, this.root);
    this.root.classList.add('is-ending');
    // A tap hurries it along, but never past the last page.
    this.box.addEventListener('click', (e) => {
      if (!(e.target instanceof HTMLButtonElement) && this.steps[this.at]?.lasts > 0) this.next();
    });
    const line = (text: string, lasts = 3.6): Step => ({ lasts, show: (box) => void element('p', 'line', box, text) });
    const list = numbers(farm);
    const half = Math.ceil(list.length / 2);
    const page = (title: string, rows: readonly (readonly [string, string])[]): Step => ({
      lasts: 8,
      show: (box) => {
        const roll = element('div', 'roll', box);
        element('h3', '', roll, title);
        for (const [name, value] of rows) {
          const row = element('p', '', roll);
          element('span', '', row, name);
          element('b', '', row, value);
        }
      },
    });
    this.steps = [
      line('There is nothing left to farm.'),
      line('You began with a shed, a silo and some wheat.'),
      line(`It took ${plural(farm.day, 'day')}, and then ${plural(farm.world?.month ?? 0, 'month')}.`),
      line('Nobody asked you to stop.'),
      line('It is very tidy.'),
      {
        lasts: 5,
        show: (box) => {
          element('h2', '', box, 'Farminal');
          element('p', 'small', box, 'The end');
        },
      },
      page('With', [
        ['Farmer', 'You'],
        ['Bank', 'You'],
        ['Weather', 'Itself'],
        ['Gran', 'Gran'],
        ['Everyone else', 'Moved away'],
      ]),
      page('In numbers', list.slice(0, half)),
      page('And', list.slice(half)),
      page('A Sod This game', [
        ['Inspired by', 'Farminal, for the terminal'],
        ['Hens harmed', 'None'],
        ['Hens asked', 'None'],
      ]),
      {
        lasts: 0,
        show: (box) => {
          element('p', 'line', box, 'The farm waits for the player.');
          const row = element('div', 'last', box);
          button('', row, () => save(farm), 'Save the numbers');
          button(
            'main',
            row,
            () => {
              this.stop();
              done();
            },
            'Carry on',
          );
        },
      },
    ];
    this.at = -1;
    this.next();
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
