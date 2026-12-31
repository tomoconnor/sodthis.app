import { siteLinks } from '@sodthis/links';
import { cropPicture, picture } from './render/sprites';
import {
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
function button(className: string, parent: HTMLElement, act: () => void, text = ''): HTMLButtonElement {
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
  centre: svg(
    `<circle cx="12" cy="12" r="6.5" ${line} stroke="#fff6e6" stroke-width="2.2"/><circle cx="12" cy="12" r="2.2" fill="#fff6e6"/><path ${line} stroke="#fff6e6" stroke-width="2.2" d="M12 2.5v3M12 18.500v3M2.500 12h3M18.500 12h3"/>`,
  ),
  house: svg(
    `<path fill="#f2643d" d="M12 3 2.500 11.500h19z"/><path fill="#fff0d8" d="M5 11h14v9.500H5z"/><path fill="#7b5233" d="M10 14.500h4v6h-4z"/>`,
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
const brief = (n: number): string => (n < 100_000 ? cash(n) : `$${Math.floor(n / 1000).toLocaleString('en-GB')}k`);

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
  home(): void;
  sell(crop: Crop): void;
  hold(crop: Crop, on: boolean): void;
  learn(what: Upgrade): void;
  house(): void;
  menu(): void;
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
  private readonly houseButton: HTMLButtonElement;
  private folded = false;
  private readonly date: HTMLElement;
  private readonly sun: HTMLElement;
  private readonly sky: HTMLElement;
  private readonly market: HTMLElement;
  private readonly said: HTMLElement;
  private readonly row: HTMLElement;
  private readonly tools = new Map<Tool, HTMLButtonElement>();
  private readonly undo: HTMLButtonElement;
  private readonly day: HTMLButtonElement;
  private readonly playing: HTMLButtonElement;
  private readonly speed: HTMLButtonElement;
  readonly dock: HTMLElement;
  readonly top: HTMLElement;
  private readonly crops: Record<Crop, string>;
  private readonly builds: Record<Build, string>;
  private shown: Record<string, string> = {};
  private quietAt = 0;
  private sheet: HTMLElement | null = null;
  private refresh: (() => void) | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly act: Actions,
  ) {
    this.crops = {
      wheat: cropPicture('wheat'),
      corn: cropPicture('corn'),
      berries: cropPicture('berries'),
      apples: cropPicture('apples'),
    };
    this.builds = { road: '', silo: picture('silo'), well: picture('well'), pipe: '', hedge: picture('hedge') };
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
    this.lesson = button('lesson', this.top, () => {
      this.folded = !this.folded;
      this.lesson.classList.toggle('folded', this.folded);
    });

    this.dock = element('div', 'dock', root);
    const side = element('div', 'side', this.dock);
    this.said = element('p', 'said', this.dock);
    this.houseButton = button('round', side, () => this.openHouse());
    this.houseButton.innerHTML = ICON.house;
    this.houseButton.setAttribute('aria-label', 'Farmhouse');
    const home = button('round', side, () => act.home());
    home.innerHTML = ICON.centre;
    home.setAttribute('aria-label', 'Back to the farm');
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
    this.day = button('main next', days, () => act.day(), 'Next day');
    this.day.dataset.press = 'day';
    ideas.dataset.press = 'ideas';
    this.houseButton.dataset.press = 'house';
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
    this.put('house', String(saved >= 1), () => this.houseButton.classList.toggle('ready', saved >= 1));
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
      b?.prepend(image(this.crops[s.crop]));
    });
    this.put('undo', String(farm.canUndo), () => {
      this.undo.hidden = !farm.canUndo;
    });
    const dark = farm.jobsLeft === 0;
    this.put('dark', String(dark), () => this.day.classList.toggle('glow', dark));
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
      if (press) this.root.querySelector(`[data-press="${press}"]`)?.classList.add('pulse');
    });
  }

  private showMarket(farm: Farm): void {
    const known = CROPS.filter((c) => farm.knows(c));
    this.put('known', known.join(), () => {
      this.market.replaceChildren();
      for (const c of known) {
        const b = button('price', this.market, () => this.openMarket(c));
        b.append(image(this.crops[c]));
        const text = element('span', 'text', b);
        element('b', '', text);
        element('span', 'stock', text);
        this.shown[`price-${c}`] = '';
      }
    });
    known.forEach((c, i) => {
      const n = CROPS.indexOf(c);
      const level = farm.price[n];
      const trend = level > 1.12 ? 'high' : level < 0.85 ? 'low' : 'fair';
      const count = farm.stock[n];
      this.put(`price-${c}`, `${farm.priceOf(c)} ${trend} ${count} ${farm.hold[n]}`, () => {
        const b = this.market.children[i];
        b.className = `price ${trend}${farm.hold[n] ? ' held' : ''}`;
        b.querySelector('b')!.textContent = `$${farm.priceOf(c)}`;
        b.querySelector('.stock')!.textContent = `${count}${farm.hold[n] ? ' kept' : ''}`;
        const words = { high: 'high', low: 'low', fair: 'fair' }[trend];
        b.setAttribute('aria-label', `${CROP[c].name}: $${farm.priceOf(c)} each, ${words}. ${count} stored.`);
      });
    });
  }

  private showRow({ farm, row, crop, build }: State): void {
    const key =
      row.show === 'crops'
        ? `crops ${crop} ${farm.seeds} ${CROPS.filter((c) => farm.knows(c)).join()}`
        : row.show === 'builds'
          ? `builds ${build} ${BUILDS.map((b) => farm.money >= BUILD[b].price).join()}`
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
          b.append(image(this.crops[c]));
          element('b', '', b, CROP[c].name);
          const { days } = { days: farm.daysFor(c) };
          const price = c === 'wheat' && farm.seeds > 0 ? `${farm.seeds} left` : `$${CROP[c].seed}`;
          element('span', '', b, `${price}, ${days} ${days === 1 ? 'day' : 'days'}`);
        }
      if (row.show === 'builds') {
        for (const k of BUILDS) {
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
  cropIcon(c: Crop): string {
    return this.crops[c];
  }

  /** One short line above the tools. */
  say(text: string, seconds = 4): void {
    this.said.textContent = text;
    this.said.classList.add('on');
    this.quietAt = performance.now() + seconds * 1000;
  }
  quiet(): void {
    this.quietAt = 0;
    this.said.classList.remove('on');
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
    this.sheet.addEventListener('click', (e) => {
      if (e.target === this.sheet) this.close();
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

  openIdeas(): void {
    const { farm } = this;
    if (!farm) return;
    const card = this.card('Ideas', 'list');
    this.refresh = () => this.openIdeas();
    element('p', '', card, `You have ${farm.ideas.toLocaleString('en-GB')}. Every $10 you sell makes one.`);
    const known = UPGRADES.filter((u) => farm.priceNext(u) !== null);
    for (const u of known) {
      const price = farm.priceNext(u)!;
      const item = button('item', card, () => this.act.learn(u));
      const full = u === 'hand' && farm.hands.length >= farm.home.beds;
      item.disabled = farm.ideas < price || full;
      if (u === 'corn' || u === 'berries' || u === 'apples') item.append(image(this.crops[u]));
      else if (u === 'silos') item.append(image(this.builds.silo));
      else if (u === 'hand') item.append(image(picture('hand')));
      else item.insertAdjacentHTML('beforeend', { almanac: ICON.rain, boots: ICON.boots, compost: ICON.till }[u]);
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
    b.disabled = short > 0;
  }

  openMarket(c: Crop): void {
    const { farm } = this;
    if (!farm) return;
    const n = CROPS.indexOf(c);
    const card = this.card(CROP[c].name, 'market-card');
    this.refresh = () => this.openMarket(c);
    const level = farm.price[n];
    const mood = level > 1.12 ? 'Prices are high.' : level < 0.85 ? 'Prices are low.' : 'Prices are fair.';
    element(
      'p',
      '',
      card,
      `${mood} Usually about $${CROP[c].price} each. Selling a lot at once pushes the price down.`,
    );
    const days = farm.has('almanac');
    const chart = element('div', 'chart', card);
    for (let d = 0; d <= days; d++) {
      const price = farm.priceIn(c, d);
      const col = element('div', d === 0 ? 'now' : '', chart);
      element('b', '', col, `$${price}`);
      element('i', '', col).style.height = `${Math.round((price / (CROP[c].price * 1.6)) * 70)}px`;
      element('span', '', col, d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `Day ${farm.day + d}`);
    }
    if (days === 0) element('p', 'quiet', chart, 'An almanac would show what is coming.');
    const count = farm.stock[n];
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
      farm.hold[n] ? 'Holding: keep it overnight' : 'Selling: goes every night',
    );
    hold.setAttribute('aria-pressed', String(farm.hold[n]));
    element('p', 'quiet', card, `Silos: ${farm.stored} of ${farm.room} full.`);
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
