import { siteLinks } from '@sodthis/links';
import { goodPicture, picture } from './render/sprites';
import {
  DEPOT_SILOS,
  DRONE_IDEAS,
  DRONE_MORE,
  DRONE_SEEDS,
  DRONES_MOST,
  type Duty,
  isCrop,
  LIE,
  NATURE,
  type Plan,
  PLANS,
  ANIMAL,
  ANIMALS,
  type Animal,
  GOOD,
  GOODS,
  type Good,
  RECIPES,
  BUILD,
  BUILDS,
  type Build,
  CROP,
  CROPS,
  type Crop,
  type Farm,
  HOUSES,
  UPGRADE,
  UPGRADES,
  type Upgrade,
  type Weather,
} from './sim';

export type Tool = 'move' | 'till' | 'plant' | 'water' | 'harvest' | 'clear' | 'build';

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  parent?: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  parent?.append(e);
  return e;
}
export function button(className: string, parent: HTMLElement, act: () => void, text = ''): HTMLButtonElement {
  const b = element('button', className, parent, text);
  b.type = 'button';
  b.addEventListener('click', act);
  return b;
}
const svg = (body: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const line = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';

/** Small pictures for buttons, drawn here. */
export const ICON = {
  move: svg(
    `<path ${line} stroke="#fff6e6" stroke-width="2.4" d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>`,
  ),
  till: svg(
    `<path ${line} stroke="#b98350" stroke-width="3" d="M6 21 17 5"/><path fill="#c9d3d8" d="M13 2.5 21.5 8l-3.6 5.4-2-1.3 1-2.6-5-3.300z"/>`,
  ),
  water: svg(
    `<path ${line} stroke="#4f9fc0" stroke-width="2.2" d="M8 9c0-6 9-6 9 0"/><rect x="6" y="9" width="11" height="11" rx="2.500" fill="#6fd0ec"/><path ${line} stroke="#6fd0ec" stroke-width="2.600" d="M7 16 2.500 10"/><path fill="#2b7391" d="M6 16h11v2a2.500 2.500 0 0 1-2.500 2.500h-6A2.500 2.500 0 0 1 6 18z"/>`,
  ),
  harvest: svg(
    `<path ${line} stroke="#e0a458" stroke-width="2.2" d="M6 11c0-9 12-9 12 0"/><path fill="#c98f4b" d="M3 11h18l-2.500 9.500h-13z"/><path fill="#e0b070" d="M3 11h18l-.5 2.400H3.500z"/><circle cx="9" cy="9.500" r="2.300" fill="#ec4a3f"/><circle cx="14" cy="9" r="2.300" fill="#ffcf4a"/>`,
  ),
  build: svg(
    `<path ${line} stroke="#b98350" stroke-width="3" d="M5 21 14 9"/><path fill="#f2643d" d="m9.500 4 8.500 6.300-2.600 3.500L6.900 7.500z"/><path fill="#ffa07f" d="m9.500 4 8.500 6.300-.8 1.100-8.500-6.300z"/>`,
  ),
  clear: svg(
    `<path ${line} stroke="#fff6e6" stroke-width="2.200" d="M4 7h16M9.500 7V4h5v3M6.500 7l1 13h9l1-13M10.500 11v5M13.500 11v5"/>`,
  ),
  boots: svg(
    `<path fill="#b9743c" d="M8 3h7v10l5 3v4H8z"/><path fill="#7b4a26" d="M7 19h14v3H7z"/><path fill="#e0a064" d="M8 3h7v2.4H8z"/>`,
  ),
  idea: svg(
    `<path fill="#ffc94d" d="M12 2a7 7 0 0 0-4 12.700V17h8v-2.300A7 7 0 0 0 12 2z"/><path fill="#fff6e6" d="M8.500 18.200h7v1.600h-7zM10 21h4v1.400h-4z"/>`,
  ),
  orders: svg(
    `<rect x="4.500" y="4" width="15" height="18" rx="2.500" fill="#c98f55"/><rect x="6.500" y="6.500" width="11" height="13.500" rx="1" fill="#fff6e6"/><rect x="8.500" y="2" width="7" height="4.500" rx="1.500" fill="#8fa3ad"/><path ${line} stroke="#26343f" stroke-width="1.600" d="M9 11h6M9 14h6M9 17h3.500"/>`,
  ),
  machine: svg(
    `<path fill="#a9bac2" d="m10.500 2-.5 3-2 .9-2.600-1.700-2 2L5 8.800l-.8 2-3 .6v2.900l3 .6.8 2-1.600 2.600 2 2L8 19.800l2 .8.500 3h3l.5-3 2-.8 2.600 1.700 2-2L19 16.900l.8-2 3-.6v-2.900l-3-.6-.8-2 1.600-2.600-2-2L16 5.900 14 5l-.5-3z"/><circle cx="12" cy="12.800" r="3.500" fill="#26343f"/>`,
  ),
  tractor: svg(
    `<path fill="#ec4a3f" d="M9 6h7v5h5v6H4v-5h5z"/><path fill="#8fd0e8" d="M10.500 7.500h4V11h-4z"/><circle cx="7.500" cy="16.500" r="5" fill="#26343f"/><circle cx="7.500" cy="16.500" r="2.200" fill="#ffcf4a"/><circle cx="18.500" cy="18.500" r="3" fill="#26343f"/><circle cx="18.500" cy="18.500" r="1.200" fill="#ffcf4a"/>`,
  ),
  clear_sky: svg(
    `<circle cx="12" cy="12" r="5.500" fill="#ffc94d"/><path ${line} stroke="#ffc94d" stroke-width="2" d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600 19 19M19 5l-1.400 1.400M6.400 17.600 5 19"/>`,
  ),
  rain: svg(
    `<path fill="#dfeaf0" d="M7 14a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1A3.600 3.600 0 0 1 17 14z"/><path ${line} stroke="#5fd0e8" stroke-width="2" d="m8 17-1 3M12.500 17l-1 3M17 17l-1 3"/>`,
  ),
  drought: svg(
    `<circle cx="12" cy="8.500" r="5" fill="#ff8a3d"/><path ${line} stroke="#e0b070" stroke-width="2.200" d="M3 17h6l2 3 3-3h7M7 21l2-4"/>`,
  ),
  storm: svg(
    `<path fill="#9fb0c0" d="M7 13a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1A3.600 3.600 0 0 1 17 13z"/><path fill="#ffc94d" d="m13 11-5 6h3.500L10 22l6-7h-3.500z"/>`,
  ),
  frost: svg(
    `<path ${line} stroke="#bfe6ff" stroke-width="2.200" d="M12 2.500v19M3.800 7.200l16.400 9.600M20.200 7.200 3.800 16.800M9.500 4 12 6.500 14.500 4M9.500 20l2.500-2.500 2.500 2.500"/>`,
  ),
  sack: svg(
    `<path fill="#c98bd9" d="M7 7h10c3 4 4 8 3.500 12.500a2 2 0 0 1-2 1.500h-13a2 2 0 0 1-2-1.500C3 15 4 11 7 7z"/><path fill="#8a4f9c" d="M8 2.500 12 4l4-1.500L15.500 7h-7z"/><path ${line} stroke="#fff6e6" stroke-width="1.800" d="M12 18v-6M12 15c-2.500 0-3-1.500-3-3M12 14c2.500 0 3-1.500 3-3"/>`,
  ),
  sprayer: svg(
    `<path ${line} stroke="#6fd0ec" stroke-width="2.200" d="M12 20v-8M12 12C10 6 5 6 3.500 10M12 12c2-6 7-6 8.500-2M12 11V4"/><path fill="#2b7391" d="M8 19h8v3H8z"/>`,
  ),
  ship: svg(
    `<path fill="#ec4a3f" d="M2.500 14h19l-3 6.500h-13z"/><path fill="#ffcf4a" d="M6 9h5v5H6z"/><path fill="#8fd0e8" d="M12 9h5v5h-5z"/><path fill="#fff6e6" d="M9 4h5v5H9z"/>`,
  ),
  phone: svg(
    `<rect x="7" y="2" width="10" height="20" rx="2.500" fill="#8fa3ad"/><rect x="8.500" y="5" width="7" height="12" rx=".8" fill="#26343f"/><circle cx="12" cy="19.500" r="1.200" fill="#26343f"/>`,
  ),
  chart: svg(
    `<path fill="#4f9fc0" d="M4 14h4v7H4z"/><path fill="#8fd163" d="M10 10h4v11h-4z"/><path fill="#ffc94d" d="M16 5h4v16h-4z"/>`,
  ),
  earth: svg(
    `<path fill="#9a6440" d="M3 13h18v8H3z"/><path fill="#5f3a26" d="M3 17h18v4H3z"/><path fill="#8fd163" d="M11 13c0-5-3-7-6-7 0 4 2 7 6 7zM12.500 13c0-6 3-9 7-9 0 5-3 9-7 9z"/>`,
  ),
  fold: svg(`<path ${line} stroke="#fff6e6" stroke-width="3" d="m5 15 7-7 7 7"/>`),
  play: svg('<path fill="currentColor" d="M7 4.500v15l13-7.500z"/>'),
  pause: svg('<path fill="currentColor" d="M6 4.500h4v15H6zM14 4.500h4v15h-4z"/>'),
} as const;

const SKY: Record<Weather, { icon: string; name: string }> = {
  clear: { icon: ICON.clear_sky, name: 'Clear' },
  rain: { icon: ICON.rain, name: 'Rain' },
  drought: { icon: ICON.drought, name: 'Drought' },
  storm: { icon: ICON.storm, name: 'Storm' },
  frost: { icon: ICON.frost, name: 'Frost' },
};
const cash = (n: number): string => `$${n.toLocaleString('en-GB')}`;

/** Short enough for the top bar. */
const brief = (n: number): string =>
  n < 100_000
    ? cash(n)
    : n >= 1_000_000
      ? `$${(Math.floor(n / 10_000) / 100).toFixed(2)}m`
      : `$${Math.floor(n / 1000).toLocaleString('en-GB')}k`;

/** What to press next, for the lesson being learnt. */
export type Press = string | null;

export interface Actions {
  tool(tool: Tool): void;
  crop(crop: Crop): void;
  build(build: Build): void;
  confirm(): void;
  cancel(): void;
  undo(): void;
  day(): void;
  play(): void;
  speed(): void;
  sell(good: Good): void;
  hold(good: Good, on: boolean): void;
  make(at: number, recipe: number): void;
  label(at: number, good: Good | null): void;
  buy(at: number, animal: Animal, count: number): void;
  demolish(at: number): void;
  take(order: number): void;
  skip(): void;
  learn(what: Upgrade): void;
  house(): void;
  land(plot: number): void;
  plan(plot: number, plan: Plan): void;
  drone(count: number): void;
  duty(from: Duty, to: Duty): void;
  menu(): void;
  shrink(panel: 'top' | 'dock'): void;
}

/** What the row above the tools is for. */
export type Row =
  | { show: 'none' }
  | { show: 'crops' }
  | { show: 'builds' }
  | { show: 'confirm'; text: string; note: string; ok: boolean }
  | { show: 'tile'; title: string; note: string; actions: { text: string; icon: string; act: () => void }[] };

export interface State {
  farm: Farm;
  tool: Tool;
  crop: Crop;
  build: Build | null;
  row: Row;
  playing: boolean;
  speed: number;
  press: Press;
}

/** Everything that is not the farm itself. It shows the state it is given, and reports taps. */
export class Ui {
  private readonly money: HTMLElement;
  private readonly ideas: HTMLElement;
  private readonly goal: HTMLElement;
  private readonly lesson: HTMLButtonElement;
  private folded = false;
  private readonly date: HTMLElement;
  private readonly sun: HTMLElement;
  private readonly sky: HTMLElement;
  private readonly market: HTMLElement;
  private readonly said: HTMLElement;
  private readonly measured: HTMLElement;
  private readonly row: HTMLElement;
  private readonly tools = new Map<Tool, HTMLButtonElement>();
  private readonly undo: HTMLButtonElement;
  private readonly orders: HTMLButtonElement;
  private readonly day: HTMLButtonElement;
  private readonly playing: HTMLButtonElement;
  private readonly speed: HTMLButtonElement;
  private readonly valley: HTMLButtonElement;
  /** The plot picked on the map. */
  private plot: number | null = null;
  private readonly topHandle: HTMLButtonElement;
  private readonly dockHandle: HTMLButtonElement;
  readonly dock: HTMLElement;
  readonly top: HTMLElement;
  private readonly goods: Record<Good, string>;
  private readonly builds: Record<Build, string>;
  private shown: Record<string, string> = {};
  private quietAt = 0;
  private sheet: HTMLElement | null = null;
  private refresh: (() => void) | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly act: Actions,
  ) {
    this.goods = Object.fromEntries(GOODS.map((g) => [g, goodPicture(g)])) as Record<Good, string>;
    this.builds = {
      road: '',
      silo: picture('silo'),
      well: picture('well'),
      pipe: '',
      hedge: picture('hedge'),
      factory: picture('factory'),
      paddock: picture('cows'),
      depot: picture('depot'),
    };
    this.top = element('div', 'top', root);
    const bar = element('div', 'bar', this.top);
    const money = element('div', 'money', bar);
    this.money = element('span', '', money);
    this.goal = element('i', '', element('span', 'goal', money));
    const ideas = button('ideas', bar, () => this.openIdeas());
    ideas.innerHTML = ICON.idea;
    ideas.setAttribute('aria-label', 'Ideas');
    this.ideas = element('b', '', ideas);
    const today = button('today', bar, () => this.openAlmanac());
    today.setAttribute('aria-label', 'Weather');
    this.sun = element('span', 'sun', today);
    this.sky = element('span', 'sky', this.sun);
    const date = element('span', 'date', today, 'Day');
    this.date = element('b', '', date);
    const menu = button('menu', bar, () => act.menu());
    menu.setAttribute('aria-label', 'Menu');
    this.market = element('div', 'market', this.top);
    this.lesson = button('lesson', this.top, () => this.openLesson());

    this.topHandle = button('handle', this.top, () => act.shrink('top'));
    this.topHandle.innerHTML = ICON.fold;

    this.dock = element('div', 'dock', root);
    this.dockHandle = button('handle', this.dock, () => act.shrink('dock'));
    this.dockHandle.innerHTML = ICON.fold;
    const side = element('div', 'side', this.dock);
    this.said = element('p', 'said', this.dock);
    this.measured = element('p', 'measured', root);
    this.measured.hidden = true;
    this.orders = button('round orders', side, () => this.openOrders());
    this.orders.innerHTML = ICON.orders;
    this.orders.dataset.press = 'orders';
    this.orders.setAttribute('aria-label', 'Orders');
    this.undo = button('round undo', side, () => act.undo(), 'Undo');

    this.said.setAttribute('role', 'status');
    this.row = element('div', 'row', this.dock);
    const strip = element('div', 'tools', this.dock);
    for (const [tool, name] of [
      ['move', 'Look'],
      ['till', 'Till'],
      ['plant', 'Sow'],
      ['water', 'Water'],
      ['harvest', 'Pick'],
      ['build', 'Build'],
    ] as const) {
      const b = button('tool', strip, () => act.tool(tool));
      b.dataset.press = tool;
      b.innerHTML = tool === 'plant' ? '' : ICON[tool];
      element('span', '', b, name);
      this.tools.set(tool, b);
    }
    const days = element('div', 'days', this.dock);
    this.playing = button('play', days, () => act.play());
    this.speed = button('speed', days, () => act.speed());
    this.valley = button('valley', days, () => this.openValley());
    this.valley.append(image(picture('drone')));
    this.valley.dataset.press = 'valley';
    this.valley.setAttribute('aria-label', 'Land and drones');
    this.valley.hidden = true;
    this.day = button('main next', days, () => act.day(), 'Next day');
    this.day.dataset.press = 'day';
    ideas.dataset.press = 'ideas';
  }

  /** Leaves the money and the days, and hides the rest. */
  shrink(top: boolean, dock: boolean): void {
    this.top.classList.toggle('small', top);
    this.dock.classList.toggle('small', dock);
    this.topHandle.setAttribute('aria-label', top ? 'Show prices and jobs' : 'Hide prices and jobs');
    this.dockHandle.setAttribute('aria-label', dock ? 'Show tools' : 'Hide tools');
    this.topHandle.setAttribute('aria-expanded', String(!top));
    this.dockHandle.setAttribute('aria-expanded', String(!dock));
    // Find the button to press again: it may have gone, or come back.
    this.shown.press = '';
  }

  /** Changes the page only where something is different. */
  private put(key: string, value: string, change: () => void): void {
    if (this.shown[key] === value) return;
    this.shown[key] = value;
    change();
  }

  show(s: State): void {
    const { farm } = s;
    this.put('money', cash(farm.money), () => {
      this.money.textContent = brief(farm.money);
    });
    const next = HOUSES[farm.house + 1];
    const saved = next ? Math.min(1, farm.money / next.price) : 0;
    this.put('goal', saved.toFixed(2), () => {
      this.goal.style.width = `${saved * 100}%`;
    });
    this.showLesson(farm, s.press);
    this.put('ideas', String(farm.ideas), () => {
      this.ideas.textContent = farm.ideas.toLocaleString('en-GB');
    });
    const can = UPGRADES.some((u) => farm.refusal({ do: 'learn', what: u }) === null);
    this.put('can', String(can), () => this.ideas.parentElement?.classList.toggle('ready', can));
    this.put('day', String(farm.day), () => {
      this.date.textContent = String(farm.day);
    });
    const light = Math.max(farm.jobs / farm.jobsADay, farm.hour / 12);
    this.put('sun', light.toFixed(2), () => this.sun.style.setProperty('--light', String(light)));
    this.put('sky', farm.weather, () => {
      this.sky.innerHTML = SKY[farm.weather].icon;
    });
    this.showMarket(farm);

    for (const [tool, b] of this.tools)
      this.put(`tool-${tool}`, String(s.tool === tool), () => b.setAttribute('aria-pressed', String(s.tool === tool)));
    this.put('sowing', s.crop, () => {
      const b = this.tools.get('plant');
      b?.querySelector('img')?.remove();
      b?.prepend(image(this.goods[s.crop]));
    });
    this.put('undo', String(farm.canUndo), () => {
      this.undo.hidden = !farm.canUndo;
    });
    const dark = farm.jobsLeft === 0;
    this.put('dark', String(dark), () => this.day.classList.toggle('glow', dark));
    this.put('valley', String(farm.phase >= 3), () => {
      this.valley.hidden = farm.phase < 3;
    });
    const auto = farm.hands.length > 0;
    this.put('auto', String(auto), () => {
      this.playing.hidden = this.speed.hidden = !auto;
    });
    this.put('playing', String(s.playing), () => {
      this.playing.innerHTML = s.playing ? ICON.pause : ICON.play;
      this.playing.setAttribute('aria-label', s.playing ? 'Pause' : 'Play');
      this.day.disabled = s.playing;
    });
    this.put('speed', String(s.speed), () => {
      this.speed.textContent = `${s.speed}x`;
      this.speed.setAttribute('aria-label', `Speed: ${s.speed} times`);
    });
    const offers = farm.orders.filter((o) => !o.taken).length;
    this.put('orders', `${farm.phase} ${offers} ${farm.orders.length}`, () => {
      this.orders.hidden = farm.orders.length === 0;
      this.orders.dataset.count = offers > 0 ? String(offers) : '';
    });
    this.showRow(s);
    if (this.quietAt > 0 && performance.now() > this.quietAt) this.quiet();
  }

  /** The job in hand, how to do it, and a pulse on the button to press. */
  private showLesson(farm: Farm, press: Press): void {
    const l = farm.lessonNow;
    let have = farm.lessonCount;
    let goal = l?.goal ?? 0;
    let unit = '';
    const wants = l && 'have' in l.count ? l.count.have : '';
    // For things to be bought, how much is saved says more than none out of one.
    if (wants === 'corn' || (wants === 'hands' && farm.home.beds > 0)) {
      goal = farm.priceNext(wants === 'corn' ? 'corn' : 'hand') ?? 0;
      have = Math.min(goal, farm.ideas);
      unit = ' ideas';
    } else if (wants === 'house') {
      goal = HOUSES[farm.house + 1]?.price ?? 0;
      have = Math.min(goal, farm.money);
      unit = '$';
    }
    const done = unit === '$' ? `${brief(have)} of ${brief(goal)}` : `${have} of ${goal}${unit}`;
    this.put('lesson', `${farm.lesson} ${done}`, () => {
      this.lesson.hidden = !l;
      if (!l) return;
      this.lesson.replaceChildren();
      const head = element('span', 'head', this.lesson);
      element('b', '', head, l.job);
      element('span', 'count', head, done);
      element('span', 'how', this.lesson, l.how);
      element('i', 'done', this.lesson).style.width = `${goal > 0 ? (have / goal) * 100 : 0}%`;
    });
    const row = [...this.row.children].map((b) => b.getAttribute('data-press')).join();
    this.put('press', `${press} ${row} ${this.shown.known}`, () => {
      for (const b of this.root.querySelectorAll('.pulse')) b.classList.remove('pulse');
      const at = press ? this.root.querySelector<HTMLElement>(`[data-press="${press}"]`) : null;
      // Out of sight in the small panel: point at what brings it back.
      const b = at && at.offsetParent === null && this.dock.contains(at) ? this.dockHandle : at;
      b?.classList.add('pulse');
      b?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  private showMarket(farm: Farm): void {
    const known = GOODS.filter((g) => farm.trades(g));
    this.put('known', known.join(), () => {
      this.market.replaceChildren();
      for (const c of known) {
        const b = button('price', this.market, () => this.openMarket(c));
        b.append(image(this.goods[c]));
        const text = element('span', 'text', b);
        element('b', '', text);
        element('span', 'stock', text);
        this.shown[`price-${c}`] = '';
      }
    });
    known.forEach((c, i) => {
      const n = GOODS.indexOf(c);
      const level = farm.price[n];
      const trend = level > 1.12 ? 'high' : level < 0.85 ? 'low' : 'fair';
      const count = farm.stock[n];
      const wanted = farm.ordered(c);
      this.put(`price-${c}`, `${farm.priceOf(c)} ${trend} ${count} ${farm.hold[n]} ${wanted}`, () => {
        const b = this.market.children[i];
        b.className = `price ${trend}${farm.hold[n] || wanted > 0 ? ' held' : ''}`;
        b.querySelector('b')!.textContent = `$${farm.priceOf(c)}`;
        b.querySelector('.stock')!.textContent =
          wanted > 0 ? `${count}/${wanted}` : `${count}${farm.hold[n] ? ' kept' : ''}`;
        const words = { high: 'high', low: 'low', fair: 'fair' }[trend];
        b.setAttribute(
          'aria-label',
          `${GOOD[c].name}: $${farm.priceOf(c)} each, ${words}. ${count} stored.${wanted > 0 ? ` Saving ${wanted} for an order.` : ''}`,
        );
      });
    });
  }

  private showRow({ farm, row, crop, build }: State): void {
    const key =
      row.show === 'crops'
        ? `crops ${crop} ${farm.seeds} ${CROPS.filter((c) => farm.knows(c)).join()}`
        : row.show === 'builds'
          ? `builds ${farm.phase} ${build} ${BUILDS.map((b) => farm.money >= BUILD[b].price).join()}`
          : JSON.stringify(row);
    this.put('row', key, () => {
      const r = this.row;
      r.replaceChildren();
      r.className = `row ${row.show}`;
      r.hidden = row.show === 'none';
      if (row.show === 'crops')
        for (const c of CROPS) {
          if (!farm.knows(c)) continue;
          const b = button('choice', r, () => this.act.crop(c));
          b.dataset.press = c;
          b.setAttribute('aria-pressed', String(c === crop));
          b.append(image(this.goods[c]));
          element('b', '', b, CROP[c].name);
          const { days } = { days: farm.daysFor(c) };
          const price = c === 'wheat' && farm.seeds > 0 ? `${farm.seeds} left` : `$${CROP[c].seed}`;
          element('span', '', b, `${price}, ${days} ${days === 1 ? 'day' : 'days'}`);
        }
      if (row.show === 'builds') {
        for (const k of BUILDS) {
          if (farm.phase < 2 && (k === 'factory' || k === 'paddock')) continue;
          if (farm.phase < 3 && k === 'depot') continue;
          const b = button('choice', r, () => this.act.build(k));
          b.dataset.press = k;
          b.setAttribute('aria-pressed', String(k === build));
          if (this.builds[k]) b.append(image(this.builds[k]));
          else element('i', `swatch ${k}`, b);
          element('b', '', b, BUILD[k].name);
          element('span', farm.money < BUILD[k].price ? 'dear' : '', b, `$${BUILD[k].price}`);
        }
        const b = button('choice', r, () => this.act.tool('clear'));
        b.insertAdjacentHTML('beforeend', ICON.clear);
        element('b', '', b, 'Clear');
        element('span', '', b, 'Free');
      }
      if (row.show === 'confirm') {
        const words = element('div', 'words', r);
        element('b', '', words, row.text);
        element('span', '', words, row.note);
        button('', r, () => this.act.cancel(), 'Cancel');
        const ok = button('main', r, () => this.act.confirm(), 'Build');
        ok.disabled = !row.ok;
        ok.dataset.press = 'confirm';
      }
      if (row.show === 'tile') {
        const words = element('div', 'words', r);
        element('b', '', words, row.title);
        element('span', '', words, row.note);
        for (const a of row.actions) {
          const b = button('choice', r, a.act);
          if (a.icon.startsWith('<')) b.insertAdjacentHTML('beforeend', a.icon);
          else b.append(image(a.icon));
          element('b', '', b, a.text);
        }
      }
    });
  }
  goodIcon(good: Good): string {
    return this.goods[good];
  }
  get siloIcon(): string {
    return this.builds.silo;
  }
  readonly droneIcon = picture('drone');
  get hedgeIcon(): string {
    return this.builds.hedge;
  }
  cropIcon(c: Crop): string {
    return this.goods[c];
  }

  /** One short line above the tools. */
  /** Puts messages over whichever panel is on the screen. */
  speakFrom(dock: HTMLElement): void {
    if (this.said.parentElement !== dock) dock.append(this.said);
  }
  say(text: string, seconds = 4): void {
    this.said.textContent = text;
    this.said.classList.add('on');
    this.quietAt = performance.now() + seconds * 1000;
  }
  quiet(): void {
    this.quietAt = 0;
    this.said.classList.remove('on');
  }

  /** What a box being dragged will do. Up by the prices, so it never hides the box. */
  measure(text: string | null): void {
    this.measured.hidden = text === null;
    if (text === null) return;
    this.quiet();
    this.measured.textContent = text;
    this.measured.style.top = `${this.market.getBoundingClientRect().bottom + 6}px`;
  }

  // Sheets that slide over the farm. Time stops behind them.

  get open(): boolean {
    return this.sheet !== null;
  }
  close(): void {
    this.sheet?.remove();
    this.sheet = null;
    this.refresh = null;
  }
  /** Shows a sheet again after something in it changed. */
  update(): void {
    this.refresh?.();
  }
  card(title: string, className = ''): HTMLElement {
    const at = this.sheet?.querySelector('.card')?.scrollTop ?? 0;
    this.close();
    this.sheet = element('div', 'sheet', this.root);
    // The tap that opened this ends in a click, which lands here. Only a press that began here may close it.
    const { sheet } = this;
    let pressed = false;
    sheet.addEventListener('pointerdown', (e) => {
      pressed = e.target === sheet;
    });
    sheet.addEventListener('click', (e) => {
      if (pressed && e.target === sheet) this.close();
    });
    const card = element('div', `card ${className}`, this.sheet);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', title);
    const head = element('header', '', card);
    element('h2', '', head, title);
    button('close', head, () => this.close(), 'Close');
    requestAnimationFrame(() => {
      card.scrollTop = at;
    });
    return card;
  }
  farm: Farm | null = null;

  private openLesson(): void {
    const l = this.farm?.lessonNow;
    if (!l) return;
    const card = this.card(l.job);
    element('p', '', card, l.how);
    if (l.pays > 0) element('p', 'quiet', card, `Pays $${l.pays}.`);
    button('main', card, () => this.close(), 'Got it');
    const fold = (): void => {
      this.folded = !this.folded;
      this.lesson.classList.toggle('folded', this.folded);
      this.close();
    };
    button('', card, fold, this.folded ? 'Show how on the farm' : 'Show only the title on the farm');
    const skip = (): void => {
      this.act.skip();
      this.close();
    };
    button('quiet-button', card, skip, 'Skip this job');
  }

  openIdeas(): void {
    const { farm } = this;
    if (!farm) return;
    const card = this.card('Ideas', 'list');
    this.refresh = () => this.openIdeas();
    element(
      'p',
      '',
      card,
      `You have ${farm.ideas.toLocaleString('en-GB')}. ${farm.phase < 3 ? 'Every $10 you sell makes one.' : 'Only drones have ideas now.'}`,
    );
    const first: readonly Upgrade[] = ['dragTill', 'dragWater'];
    const known = [...first, ...UPGRADES.filter((u) => !first.includes(u))].filter((u) => farm.priceNext(u) !== null);
    for (const u of known) {
      const price = farm.priceNext(u)!;
      const item = button('item', card, () => this.act.learn(u));
      const full = u === 'hand' && farm.hands.length >= farm.home.beds;
      item.disabled = farm.ideas < price || full;
      const art: Record<Upgrade, string> = {
        corn: this.goods.corn,
        berries: this.goods.berries,
        apples: this.goods.apples,
        silos: this.builds.silo,
        hand: picture('hand'),
        sheep: picture('sheep'),
        cows: picture('cows'),
        pigs: picture('pigs'),
        baking: this.goods.cake,
        knitting: this.goods.jumper,
        pizza: this.goods.pizza,
        foreman: this.builds.factory,
        almanac: ICON.rain,
        boots: ICON.boots,
        compost: ICON.till,
        machines: ICON.machine,
        tractor: ICON.tractor,
        dragTill: ICON.till,
        dragWater: ICON.water,
        spray: ICON.sprayer,
        rotors: picture('drone'),
        export: ICON.ship,
        agent: ICON.phone,
        broker: ICON.chart,
        soil: ICON.earth,
      };
      if (art[u].startsWith('<')) item.insertAdjacentHTML('beforeend', art[u]);
      else item.append(image(art[u]));
      const words = element('div', 'words', item);
      element('b', '', words, UPGRADE[u].name + (farm.has(u) > 0 ? ` ${farm.has(u) + 1}` : ''));
      element('span', '', words, full ? 'Needs a bed. Build a bigger house first.' : UPGRADE[u].about);
      element('strong', '', item, String(price));
    }
  }

  openHouse(): void {
    const { farm } = this;
    if (!farm) return;
    const card = this.card(farm.home.name, 'house-card');
    this.refresh = () => this.openHouse();
    const next = HOUSES[farm.house + 1];
    const row = element('div', 'houses', card);
    row.append(image(picture(`house${farm.house}`)));
    if (next) {
      element('span', '', row, '→');
      row.append(image(picture(`house${farm.house + 1}`)));
    }
    element(
      'p',
      'quiet',
      card,
      `Now: ${farm.home.jobs} jobs a day, ${farm.home.beds} ${farm.home.beds === 1 ? 'bed' : 'beds'} for farmhands.`,
    );
    if (!next) {
      element('p', '', card, 'There is nothing bigger to build yet.');
      return;
    }
    element('p', '', card, `${next.name}: ${next.about}`);
    const short = next.price - farm.money;
    const b = button(
      'main',
      card,
      () => this.act.house(),
      short > 0 ? `${cash(short)} more needed` : `Build it for ${cash(next.price)}`,
    );
    const land = farm.refusal({ do: 'house' });
    if (short <= 0 && land) element('p', 'warn', card, land);
    b.disabled = short > 0 || land !== null;
  }

  /** Land and drones. */
  openValley(plot: number | null = this.plot): void {
    const { farm } = this;
    if (!farm) return;
    this.plot = plot;
    const card = this.card('The valley', 'list');
    this.refresh = () => this.openValley();
    const map = element('div', 'map', card);
    LIE.forEach((nature, i) => {
      const plan = PLANS[farm.plans[i]];
      const own = farm.owned[i] === 1;
      const b = button(`plot ${nature}${own ? ' own' : ''}`, map, () => this.openValley(i));
      b.setAttribute('aria-pressed', String(i === plot));
      if (own && isCrop(plan)) b.append(image(this.goods[plan]));
      else if (own && plan === 'best') b.insertAdjacentHTML('beforeend', ICON.chart);
      else element('b', '', b, own ? 'Yours' : brief(farm.landPrice(i)));
      const says = own ? `yours, ${plan === 'none' ? 'no plan' : plan}` : `for sale, ${cash(farm.landPrice(i))}`;
      b.setAttribute('aria-label', `${NATURE[nature].name}, ${says}`);
      if (!own) b.classList.toggle('far', farm.refusal({ do: 'land', plot: i })?.startsWith('It must') === true);
    });
    if (plot === null) element('p', 'quiet', card, 'Tap a square to buy it, or to say what drones should grow there.');
    else {
      const { name, about } = NATURE[LIE[plot]];
      const words = element('p', '', card);
      element('b', '', words, name);
      words.append(`. ${about}`);
      if (farm.owned[plot]) {
        const row = element('div', 'plans', card);
        for (const plan of PLANS) {
          if (isCrop(plan) && !farm.knows(plan)) continue;
          if (plan === 'best' && !farm.has('broker')) continue;
          const text = plan === 'none' ? 'By hand' : plan === 'best' ? 'Best price' : CROP[plan].name;
          const b = button('', row, () => this.act.plan(plot, plan), text);
          if (isCrop(plan)) b.prepend(image(this.goods[plan]));
          b.setAttribute('aria-pressed', String(PLANS[farm.plans[plot]] === plan));
          b.disabled = farm.droneCount === 0;
        }
        if (farm.droneCount === 0) element('p', 'quiet', card, 'Buy a drone, then choose what it grows here.');
        else if (PLANS[farm.plans[plot]] === 'apples' && LIE[plot] !== 'river')
          element('p', 'quiet', card, 'Apples are only planted where pipes reach.');
      } else {
        const why = farm.refusal({ do: 'land', plot });
        const b = button('main', card, () => this.act.land(plot), why ?? `Buy it for ${cash(farm.landPrice(plot))}`);
        b.disabled = why !== null;
      }
    }

    element('h3', '', card, farm.droneCount === 1 ? '1 drone' : `${farm.droneCount} drones`);
    const seen = farm.yesterday;
    if (seen && farm.drones[0] > 0) {
      const told = [`Yesterday they did ${seen.did} jobs, of the ${farm.droneJobs} they can do.`];
      if (seen.left > 0) told.push(`${seen.left} were left undone: more drones would help.`);
      else if (seen.did < farm.droneJobs * 0.8) told.push('There was not enough to do.');
      if (seen.bought > 0) told.push(`Seed cost ${cash(seen.bought)}.`);
      element('p', 'quiet', card, told.join(' '));
      if (seen.full > 0)
        element('p', 'warn', card, `${seen.full} crops were not picked, as there was no room for them. Build a depot.`);
    }
    const row = element('div', 'item shop', card);
    row.append(image(picture('drone')));
    const words = element('div', 'words', row);
    element('b', '', words, `Drone, ${cash(farm.dronePrice)}`);
    element(
      'span',
      '',
      words,
      farm.droneCount === 0 ? 'Farms anywhere, with no road.' : 'Each one costs a little more.',
    );
    const five = 5 * farm.dronePrice + 10 * DRONE_MORE;
    if (farm.droneCount > 0 && farm.droneCount + 5 <= DRONES_MOST && farm.money >= five)
      button('', row, () => this.act.drone(5), 'Buy 5');
    const buy = button('main', row, () => this.act.drone(1), farm.droneCount >= DRONES_MOST ? 'Full' : 'Buy 1');
    buy.disabled = farm.refusal({ do: 'drone' }) !== null;
    if (farm.droneCount > 0) {
      const duty = (name: string, about: string, count: number, to: Duty | null): void => {
        const line = element('div', 'item duty', card);
        const text = element('div', 'words', line);
        element('b', '', text, name);
        element('span', '', text, about);
        const step = (sign: string, says: string, a: Duty, b: Duty): void => {
          const s = button('step', line, () => this.act.duty(a, b), sign);
          s.setAttribute('aria-label', says);
          s.disabled = farm.refusal({ do: 'duty', from: a, to: b }) !== null;
        };
        if (to) step('−', `One fewer on ${name.toLowerCase()}`, to, 'field');
        element('strong', '', line, String(count));
        if (to) step('+', `One more on ${name.toLowerCase()}`, 'field', to);
      };
      const [field, seeds, ideas] = farm.drones;
      duty('Fields', 'Till, sow and pick. Everyone not busy below.', field, null);
      duty('Seeds', `Each makes ${cash(DRONE_SEEDS)} of seed a day. ${cash(farm.seedStore)} in store.`, seeds, 'seeds');
      duty('Ideas', `Each has ${DRONE_IDEAS} ideas a day.`, ideas, 'ideas');
    }
    const next = HOUSES[farm.house + 1];
    if (next) button('', card, () => this.openHouse(), `Next building: ${next.name}`);
  }

  /** A factory or paddock. */
  openPlace(at: number): void {
    const { farm } = this;
    const p = farm?.placeAt(at);
    if (!farm || !p) return;
    const card = this.card(BUILD[p.kind].name, 'list');
    this.refresh = () => this.openPlace(at);
    if (!farm.joined(p)) element('p', 'warn', card, 'It is not touching a road, so nothing can get in or out.');
    const waits = farm.waitsFor(p);
    if (waits)
      element(
        'p',
        'warn',
        card,
        `Waiting: ${GOOD[waits].name.toLowerCase()} is being saved for ${farm.ordered(waits) > 0 ? 'an order' : 'the animals'}.`,
      );
    if (p.kind === 'factory' && farm.jammed(p))
      element(
        'p',
        'warn',
        card,
        `There is no room for the ${GOOD[RECIPES[p.makes].makes].name.toLowerCase()} it makes.`,
      );
    if (p.kind === 'factory') {
      element('p', '', card, `Makes ${farm.batches} a day, if there is enough to make them from.`);
      if (farm.has('foreman') > 0) {
        const b = button('item', card, () => this.act.make(at, -1));
        b.setAttribute('aria-pressed', String(p.auto));
        b.append(image(picture('hand')));
        const words = element('div', 'words', b);
        element('b', '', words, 'Let the foreman choose');
        element('span', '', words, 'Whatever pays best each morning.');
      }
      RECIPES.forEach(({ makes, needs }, i) => {
        if (!farm.knowsRecipe(i)) return;
        const b = button('item', card, () => this.act.make(at, i));
        b.setAttribute('aria-pressed', String(!p.auto && p.makes === i));
        b.append(image(this.goods[makes]));
        const words = element('div', 'words', b);
        const same = farm.places.filter((o) => o !== p && o.makes === i).length;
        element('b', '', words, GOOD[makes].name + (same > 0 ? ` (${same} other${same > 1 ? 's' : ''})` : ''));
        const list = element('span', 'needs', words);
        for (const [g, n] of needs) {
          const have = farm.stock[GOODS.indexOf(g)];
          const need = element('em', '', list);
          need.append(image(this.goods[g]), `${n} ${GOOD[g].name.toLowerCase()} (${have})`);
        }
        const adds = farm.priceOf(makes) - needs.reduce((n, [g, k]) => n + farm.priceOf(g) * k, 0);
        const money = element('div', 'adds', b);
        element('strong', '', money, `$${farm.priceOf(makes)}`);
        element('span', adds < 0 ? 'dear' : '', money, `${adds < 0 ? '−' : '+'}$${Math.abs(adds)}`);
      });
      element(
        'p',
        'quiet',
        card,
        'In brackets is how many you have. The small sum is what it adds, over selling what goes in.',
      );
    } else if (p.kind === 'depot') {
      element('p', '', card, `Holds ${farm.siloSize * DEPOT_SILOS} of anything.`);
      element('p', 'quiet', card, `Shared room: ${farm.spilled} of ${farm.roomShared} full.`);
    } else {
      const kind = p.animal >= 0 ? ANIMALS[p.animal] : null;
      if (kind && p.count > 0) {
        const { name, fits } = ANIMAL[kind];
        element('p', '', card, `${name}: ${p.count} of ${fits}.`);
      } else element('p', '', card, 'Choose what to keep. One kind to a paddock.');
      for (const a of ANIMALS) {
        if (!farm.knowsAnimal(a) || (kind && p.count > 0 && a !== kind)) continue;
        const { name, one, price, eats, gives, fits } = ANIMAL[a];
        const room = fits - p.count;
        const row = element('div', 'item', card);
        row.append(image(picture(a)));
        const words = element('div', 'words', row);
        element('b', '', words, `${name}, $${price} each`);
        const food = eats ? `Each eats ${eats[1]} ${GOOD[eats[0]].name.toLowerCase()} a day` : 'Each eats grass';
        element('span', '', words, `${food} and gives ${gives[1]} ${GOOD[gives[0]].name.toLowerCase()}. ${fits} fit.`);
        if (room === 0) {
          element('strong', '', row, 'Full');
          continue;
        }
        const count = Math.max(1, Math.min(room, Math.floor(farm.money / price)));
        if (count > 1) {
          const lots = button('main', row, () => this.act.buy(at, a, count), `Buy ${count}`);
          lots.setAttribute('aria-label', `Buy ${count} ${name.toLowerCase()} for $${count * price}`);
        }
        const b = button(count > 1 ? '' : 'main', row, () => this.act.buy(at, a, 1), 'Buy 1');
        b.setAttribute('aria-label', `Buy one ${one} for $${price}`);
        b.disabled = farm.money < price;
      }
    }
    button('quiet-button', card, () => this.act.demolish(at), 'Knock it down, for half its cost back');
  }

  /** What a silo is for. */
  openSilo(at: number): void {
    const { farm } = this;
    if (!farm) return;
    const now = farm.holds[at] ? GOODS[farm.holds[at] - 1] : null;
    const card = this.card(now ? `Silo for ${GOOD[now].name.toLowerCase()}` : 'Silo', 'list');
    this.refresh = () => this.openSilo(at);
    if (!farm.byRoad(at)) element('p', 'warn', card, 'It is not touching a road, so it is not used.');
    element(
      'p',
      '',
      card,
      `Holds ${farm.siloSize}. Set it aside for one thing and there is always room for that. It stays full overnight, and only what does not fit is sold.`,
    );
    const size = farm.siloSize;
    const add = (good: Good | null, art: string, name: string, about: string): void => {
      const b = button('item', card, () => this.act.label(at, good));
      b.setAttribute('aria-pressed', String(now === good));
      b.append(image(art));
      const words = element('div', 'words', b);
      element('b', '', words, name);
      element('span', '', words, about);
    };
    add(null, this.builds.silo, 'Anything', `Shared silos: ${farm.spilled} of ${farm.roomShared} full.`);
    for (const g of GOODS) {
      if (!farm.trades(g) && now !== g) continue;
      const silos = Math.round(farm.roomOwn(g) / size);
      const has = silos > 0 ? ` ${silos} ${silos === 1 ? 'silo' : 'silos'} for it now.` : '';
      add(g, this.goods[g], GOOD[g].name, `You have ${farm.stock[GOODS.indexOf(g)]}.${has}`);
    }
  }

  openOrders(): void {
    const { farm } = this;
    if (!farm) return;
    const card = this.card('Orders', 'list');
    this.refresh = () => this.openOrders();
    const taken = farm.orders.filter((o) => o.taken).length;
    element(
      'p',
      '',
      card,
      `You can take ${farm.home.orders} at once, and have ${taken}. What they need is saved up, and sent off as soon as there is enough.`,
    );
    if (farm.orders.length === 0) element('p', 'quiet', card, 'Nobody wants anything today.');
    farm.orders.forEach((o, i) => {
      const good = GOODS[o.good];
      const row = element('div', 'item', card);
      row.append(image(this.goods[good]));
      const words = element('div', 'words', row);
      element('b', '', words, `${o.count} ${GOOD[good].name.toLowerCase()} for ${cash(o.pays)}`);
      const left = o.until - farm.day;
      const when = left <= 0 ? 'Last day.' : left === 1 ? '1 more day.' : `${left} more days.`;
      const usual = `Usually ${cash(Math.round(o.count * GOOD[good].price * farm.home.fame))}.`;
      element('span', '', words, `You have ${farm.stock[o.good]}. ${when} ${o.taken ? '' : usual}`);
      if (o.taken) {
        element('strong', '', row, 'Taken');
        return;
      }
      const b = button('main', row, () => this.act.take(i), 'Take');
      b.disabled = farm.refusal({ do: 'take', order: i }) !== null;
    });
  }

  openMarket(c: Good): void {
    const { farm } = this;
    if (!farm) return;
    const n = GOODS.indexOf(c);
    const card = this.card(GOOD[c].name, 'market-card');
    this.refresh = () => this.openMarket(c);
    const level = farm.price[n];
    const mood = level > 1.12 ? 'Prices are high.' : level < 0.85 ? 'Prices are low.' : 'Prices are fair.';
    element(
      'p',
      '',
      card,
      `${mood} Usually about $${GOOD[c].price} each. Selling a lot at once pushes the price down.`,
    );
    const days = farm.has('almanac');
    const chart = element('div', 'chart', card);
    for (let d = 0; d <= days; d++) {
      const price = farm.priceIn(c, d);
      const col = element('div', d === 0 ? 'now' : '', chart);
      element('b', '', col, `$${price}`);
      element('i', '', col).style.height = `${Math.round((price / (GOOD[c].price * farm.home.fame * 1.6)) * 70)}px`;
      element('span', '', col, d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `Day ${farm.day + d}`);
    }
    if (days === 0) element('p', 'quiet', chart, 'An almanac would show what is coming.');
    const count = farm.stock[n];
    const wanted = farm.ordered(c);
    if (wanted > 0)
      element(
        'p',
        '',
        card,
        `Saving for an order: ${count} of ${wanted}. It goes off by itself when there are enough.`,
      );
    const sell = button(
      'main',
      card,
      () => this.act.sell(c),
      count > 0 ? `Sell ${count} now for ${cash(farm.worth(c, count))}` : 'None to sell',
    );
    sell.disabled = count === 0;
    const hold = button(
      'switch',
      card,
      () => this.act.hold(c, !farm.hold[n]),
      farm.hold[n]
        ? 'Holding: keep it overnight'
        : wanted > 0
          ? 'Selling again once the order goes'
          : 'Selling: goes every night',
    );
    hold.setAttribute('aria-pressed', String(farm.hold[n]));
    const kept = farm.kept()[n];
    const own = farm.roomOwn(c);
    if (kept > 0)
      element(
        'p',
        '',
        card,
        kept > own
          ? `${kept} are kept back each night for your factories, animals and orders. The rest sell.`
          : `Up to ${kept} are kept each night in their own ${own > farm.siloSize ? 'silos' : 'silo'}. The rest sell.`,
      );
    if (own > 0) element('p', 'quiet', card, `Their own room: ${Math.min(count, own)} of ${own} full.`);
    element('p', 'quiet', card, `${own > 0 ? 'Shared silos' : 'Silos'}: ${farm.spilled} of ${farm.roomShared} full.`);
  }

  openAlmanac(): void {
    const { farm } = this;
    if (!farm) return;
    const card = this.card(`Day ${farm.day}`);
    const row = element('div', 'chart sky-chart', card);
    for (let d = 0; d <= farm.has('almanac'); d++) {
      const w = d === 0 ? farm.weather : farm.ahead[d - 1].weather;
      const col = element('div', d === 0 ? 'now' : '', row);
      col.insertAdjacentHTML('beforeend', SKY[w].icon);
      element('b', '', col, SKY[w].name);
      element('span', '', col, d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `Day ${farm.day + d}`);
    }
    if (farm.has('almanac') === 0) element('p', 'quiet', row, 'An almanac would show what is coming.');
    element('p', '', card, `${farm.jobsLeft} of ${farm.jobsADay} jobs left today.`);
    element(
      'p',
      'quiet',
      card,
      'Rain waters everything. In a drought, pipes run dry but your can still works. Storms flatten a patch. Frost kills crops, and takes the fruit off trees.',
    );
  }

  openMenu(options: { text: () => string; act: () => void }[]): void {
    const card = this.card('Farminal');
    for (const o of options) {
      const b = button(
        '',
        card,
        () => {
          o.act();
          b.textContent = o.text();
        },
        o.text(),
      );
    }
    card.append(siteLinks());
  }
  /** Something to read, with one button. */
  tell(title: string, lines: readonly string[], done = 'Carry on', then?: () => void): void {
    const card = this.card(title);
    for (const l of lines) element('p', '', card, l);
    button(
      'main',
      card,
      () => {
        this.close();
        then?.();
      },
      done,
    );
  }
}

function image(src: string): HTMLImageElement {
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.draggable = false;
  return img;
}
