import { siteLinks } from '@sodthis/links';
import {
  type Aim,
  type ItemKind,
  ITEMS,
  isElectric,
  isGun,
  isPointed,
  type Placed,
  type Sim,
  SLICES,
  statsOf,
  type WaspKind,
} from './sim';

export const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  name: string,
  parent: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = name;
  e.textContent = text;
  parent.append(e);
  return e;
};

const svg = (body: string): string => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
export const ICONS: Readonly<Record<ItemKind, string>> = {
  icing: svg(
    '<path fill="#f08aa4" d="M8 15l22 5v8L8 33z"/><path fill="#fff0d8" d="M4 13h6v22H4z"/><path fill="#c9d3d8" d="M30 20l12 2v4l-12 2z"/>',
  ),
  newspaper: svg(
    '<g transform="rotate(-40 24 24)"><rect x="4" y="17" width="40" height="13" rx="6" fill="#eae4d6"/><path fill="#d8344f" d="M14 17h5v13h-5z"/><path fill="#8f8a80" d="M26 17h2v13h-2zM31 17h2v13h-2z"/></g>',
  ),
  jar: svg(
    '<path fill="#dff4fa" d="M12 10h24v31a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z"/><path fill="#d8344f" d="M15 22h18v18a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2z"/><path fill="#fff" d="M10 6h28v6H10z"/>',
  ),
  candle: svg(
    '<path fill="#8fbf6a" d="M10 25h28l-3 18H13z"/><path fill="#f4f0b8" d="M10 22h28v5H10z"/><path fill="#ffb03a" d="M24 4c6 7 6 14 0 16-6-2-6-9 0-16z"/>',
  ),
  shotgun: svg(
    '<path fill="#8a5a3c" d="M3 27l13-6 3 6-12 9z"/><path fill="#c9d3d8" d="M15 17h28v5H15zM15 23h28v5H15z"/><g fill="#fff"><circle cx="45" cy="12" r="2"/><circle cx="46" cy="33" r="2"/></g>',
  ),
  spray: svg(
    '<path fill="#5aa9e0" d="M13 22h18l3 6v16H10V28z"/><path fill="#fff" d="M17 14h10v8H17zM15 8h18v7H15zM33 9h6v4h-6z"/><g fill="#bfeaff"><circle cx="44" cy="7" r="2"/><circle cx="45" cy="15" r="2"/></g>',
  ),
  fan: svg(
    '<path fill="#8fa0a8" d="M21 32h6v9h9v4H12v-4h9z"/><circle cx="24" cy="19" r="16" fill="#c9d3d8"/><circle cx="24" cy="19" r="13" fill="#2b4a50"/><g fill="#5fd0bd"><path d="M24 19c-5-4-3-11 1-12 4 2 3 8-1 12z"/><path d="M24 19c6 0 10 5 8 9-4 1-8-4-8-9z"/><path d="M24 19c-1 6-7 9-10 6 0-4 5-7 10-6z"/></g>',
  ),
  spud: svg(
    '<path fill="#5f9a52" d="M3 20h17v16H3z"/><path fill="#eae4d6" d="M20 24h23v8H20z"/><path fill="#5f9a52" d="M40 22h5v12h-5z"/><ellipse cx="29" cy="12" rx="9" ry="6.5" fill="#b98a4e"/>',
  ),
  toaster: svg(
    '<path fill="#d9a05a" d="M12 4h10v16H12zM26 4h10v16H26z"/><rect x="5" y="17" width="38" height="25" rx="6" fill="#d9534a"/><path fill="#1d1620" d="M9 42h30v3H9z"/><path fill="#c9d3d8" d="M42 24h4v8h-4z"/>',
  ),
  kettle: svg(
    '<path fill="#c9d3d8" d="M14 18h18l5 24H10z"/><path fill="#c9d3d8" d="M33 24l10-6 1 4-9 9z"/><path fill="none" stroke="#1d1620" stroke-width="4" d="M12 38C2 34 3 16 15 19"/><circle cx="23" cy="14" r="4" fill="#d8344f"/><path fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" d="M40 12c-3-3 3-5 0-9"/>',
  ),
  microwave: svg(
    '<rect x="2" y="10" width="44" height="29" rx="4" fill="#e6e9ec"/><path fill="#1d1620" d="M6 14h26v21H6z"/><path fill="#ffb648" d="M10 18h18v13H10z"/><path fill="#8fa0a8" d="M35 14h8v21h-8z"/><path fill="#5fbf4a" d="M37 17h4v3h-4z"/>',
  ),
  zapper: svg(
    '<path fill="#1d1620" stroke="#c9d3d8" stroke-width="2" d="M10 5h28v6H10zM10 38h28v6H10z"/><path fill="#c9d3d8" d="M12 11h3v27h-3zM33 11h3v27h-3z"/><path fill="#a48bff" d="M19 11h10v27H19z"/><path fill="#fff" d="M26 14l-8 12h5l-2 9 9-13h-5z"/>',
  ),
  pin: svg(
    '<g transform="rotate(-35 24 24)"><path fill="#d8344f" d="M1 21h46v6H1z"/><rect x="8" y="15" width="32" height="18" rx="6" fill="#e0b070"/></g>',
  ),
};
const AIMS: readonly (readonly [Aim, string])[] = [
  ['nearest', 'Nearest'],
  ['strongest', 'Strongest'],
  ['carrier', 'Has cake'],
];
/** What to say about things that never kill. */
const QUIET: Partial<Record<ItemKind, string>> = {
  candle: 'Wasps go round it.',
  spray: 'Slows what it wets.',
  kettle: 'Hides the cake.',
};
const PLURAL: Readonly<Record<WaspKind, readonly [string, string]>> = {
  worker: ['worker', 'workers'],
  scout: ['scout', 'scouts'],
  drunk: ['drunk', 'drunks'],
  hornet: ['hornet', 'hornets'],
  queen: ['queen', 'queens'],
};

/** Which wave to show, from 0: the next one between waves. */
const waveOf = (sim: Sim): number =>
  Math.min(sim.phase === 'build' ? sim.wave : sim.wave - 1, sim.level.waves.length - 1);

const wasp = (coat: string, thin: number): string =>
  `<svg viewBox="0 0 120 60" aria-hidden="true"><g fill="#e8f6fa"><ellipse cx="50" cy="16" rx="11" ry="16" transform="rotate(-18 50 16)"/><ellipse cx="68" cy="16" rx="11" ry="16" transform="rotate(14 68 16)"/></g><g transform="translate(0 ${36 - 13 * thin}) scale(1 ${thin})"><path fill="#1d1620" d="M92 6l18 7-18 7z"/><rect x="30" width="66" height="26" rx="13" fill="${coat}"/><path fill="#1d1620" d="M54 0h9v26h-9zM74 0h9v26h-9z"/><circle cx="29" cy="13" r="12" fill="#1d1620"/><circle cx="24" cy="10" r="3.5" fill="#fff"/></g></svg>`;

/** What to say the first time each kind of wasp turns up. */
export const MEET: Readonly<Record<WaspKind, { title: string; text: string; picture: string }>> = {
  worker: { title: 'Workers', text: 'They take a slice each and carry it home.', picture: wasp('#ffc94d', 1) },
  scout: {
    title: 'Scouts',
    text: 'The blue ones. They take no cake, but they look at your defences. If one gets home, the whole swarm keeps away from what it saw. Kill them first. Jam does not tempt them.',
    picture: wasp('#7fe0e0', 0.75),
  },
  drunk: {
    title: 'Drunks',
    text: 'They have been at the sherry trifle. They stagger all over the place, so slow guns miss them. No drunk can resist jam.',
    picture: wasp('#ff9ad0', 1.2),
  },
  hornet: {
    title: 'Hornets',
    text: 'Big, slow and hard. Icing barely tickles them, and candles and fans do not put them off. Hit them with something heavy.',
    picture: wasp('#f0742e', 1.35),
  },
  queen: {
    title: 'The queen',
    text: 'She goes for the biggest pile of cake, takes it home, and comes back for more until there is none. Keep hitting her.',
    picture: wasp('#b77cff', 1.45),
  },
};

export interface Actions {
  readonly pick: (item: ItemKind) => void;
  readonly dragStart: (item: ItemKind) => void;
  readonly dragMove: (x: number, y: number) => void;
  readonly dragEnd: (cancelled: boolean) => void;
  readonly confirm: () => void;
  readonly cancel: () => void;
  readonly wave: () => void;
  readonly speed: () => void;
  readonly toggle: (which: 'danger' | 'smell') => void;
  readonly aim: (aim: Aim) => void;
  readonly upgrade: (to: 1 | 2 | 3) => void;
  readonly move: () => void;
  readonly sell: () => void;
  readonly empty: () => void;
  readonly turn: () => void;
  readonly plug: () => void;
  readonly fuse: () => void;
  readonly pause: () => void;
}

/** What the strip above the shop is about. */
export type Topic =
  | { readonly on: 'wave' }
  | { readonly on: 'choose'; readonly item: ItemKind; readonly moving: boolean }
  | { readonly on: 'confirm'; readonly item: ItemKind; readonly moving: boolean; readonly turned: boolean }
  | { readonly on: 'placed'; readonly spot: number };

/** The bar at the top, and the strip and shop at the bottom. */
export class Ui {
  readonly bar: HTMLElement;
  readonly dock: HTMLElement;
  private readonly cake: HTMLElement[] = [];
  private readonly slices: HTMLElement;
  private readonly crumbs: HTMLElement;
  private readonly wave: HTMLElement;
  private readonly strip: HTMLElement;
  private readonly shelf: HTMLElement;
  private readonly steps: HTMLElement;
  private readonly shop = new Map<ItemKind, HTMLButtonElement>();
  private readonly hint: HTMLElement;
  private readonly power: HTMLButtonElement;
  private hintUntil = 0;
  private drawn = '';

  constructor(
    root: HTMLElement,
    private readonly act: Actions,
  ) {
    this.bar = element('header', 'bar', root);
    this.slices = element('div', 'slices', this.bar);
    this.slices.setAttribute('role', 'img');
    for (let i = 0; i < SLICES; i++) this.cake.push(element('i', '', this.slices));
    this.crumbs = element('div', 'crumbs', this.bar);
    this.wave = element('div', 'wave', this.bar);
    const pause = element('button', 'menu', this.bar);
    pause.setAttribute('aria-label', 'Pause');
    pause.addEventListener('click', act.pause);
    this.power = element('button', 'power', root);
    this.power.addEventListener('click', act.fuse);
    this.hint = element('div', 'hint off', root);
    this.hint.setAttribute('role', 'status');
    this.dock = element('footer', 'dock', root);
    this.strip = element('div', 'strip', this.dock);
    this.shelf = element('div', 'shop', this.dock);
    this.steps = element('div', 'shop', this.dock);
  }

  /** What this level sells. */
  stock(items: readonly ItemKind[]): void {
    this.shelf.textContent = '';
    this.shelf.scrollLeft = 0;
    this.shop.clear();
    for (const item of items) this.shop.set(item, this.shopButton(this.shelf, item));
    this.drawn = '';
  }

  private shopButton(parent: HTMLElement, item: ItemKind): HTMLButtonElement {
    const b = element('button', 'item', parent);
    const { name, price } = ITEMS[item];
    b.innerHTML = ICONS[item];
    element('span', '', b, name.replace(' launcher', ''));
    element('b', '', b, String(price));
    b.setAttribute('aria-label', `${name}, ${price} crumbs`);
    let from: { x: number; y: number } | null = null;
    let dragging = false;
    b.addEventListener('pointerdown', (e) => {
      if (b.getAttribute('aria-disabled') === 'true') return;
      from = { x: e.clientX, y: e.clientY };
      dragging = false;
      b.setPointerCapture(e.pointerId);
    });
    b.addEventListener('pointermove', (e) => {
      if (!from) return;
      // Sideways scrolls the shop, so only lifting something out of it counts.
      if (!dragging && from.y - e.clientY > 14) {
        dragging = true;
        this.act.dragStart(item);
      }
      if (dragging) this.act.dragMove(e.clientX, e.clientY);
    });
    const end = (cancelled: boolean) => () => {
      if (dragging) this.act.dragEnd(cancelled);
      from = null;
    };
    b.addEventListener('pointerup', end(false));
    b.addEventListener('pointercancel', end(true));
    b.addEventListener('click', () => {
      // A drag ends in a click too.
      if (!dragging) this.act.pick(item);
      dragging = false;
    });
    return b;
  }

  say(text: string, seconds: number): void {
    this.hint.textContent = text;
    this.hint.classList.remove('off');
    this.hintUntil = performance.now() + seconds * 1000;
  }

  quiet(): void {
    this.hintUntil = 0;
  }

  update(now: number, sim: Sim, topic: Topic, fast: boolean, looks: { danger: boolean; smell: boolean }): void {
    if (now > this.hintUntil) this.hint.classList.add('off');
    const it = topic.on === 'placed' ? sim.placed.get(topic.spot) : undefined;
    // Only touch the page when something on it has changed.
    const key = JSON.stringify([
      sim.slices.map((s) => s.is),
      sim.crumbs,
      sim.phase,
      sim.wave,
      topic,
      fast,
      looks,
      it?.aim,
      it?.held,
      it?.kills,
      it?.tier,
      it?.on,
      sim.used,
      sim.demand,
      sim.strain > 0,
      sim.tripped,
      sim.waking > 0,
    ]);
    if (key === this.drawn) return;
    this.drawn = key;
    const order = { cake: 0, carried: 1, dropped: 2, stolen: 3 } as const;
    const states = sim.slices.map((s) => s.is).sort((a, b) => order[a] - order[b]);
    states.forEach((s, i) => {
      this.cake[i].className = s;
    });
    this.slices.setAttribute('aria-label', `${sim.count('cake')} slices on the cake, ${sim.count('stolen')} stolen`);
    this.crumbs.textContent = String(sim.crumbs);
    this.crumbs.setAttribute('aria-label', `${sim.crumbs} crumbs`);
    const waves = sim.level.waves.length;
    this.wave.textContent = '';
    element('span', '', this.wave, 'Wave');
    element('b', '', this.wave, `${waveOf(sim) + 1}/${waves}`);
    for (const [item, b] of this.shop) {
      b.setAttribute('aria-disabled', String(sim.crumbs < ITEMS[item].price));
      b.classList.toggle('on', (topic.on === 'choose' || topic.on === 'confirm') && topic.item === item);
    }
    this.meter(sim);
    this.fill(sim, topic, fast, looks);
  }

  /** The power meter, which turns into the fuse box when it blows. */
  private meter(sim: Sim): void {
    const { power: b } = this;
    const { power } = sim.level;
    b.hidden = power === 0;
    if (b.hidden) return;
    b.textContent = '';
    b.classList.toggle('over', sim.strain > 0);
    b.classList.toggle('blown', sim.tripped);
    b.disabled = !sim.tripped || sim.waking > 0;
    if (sim.tripped) {
      element('b', '', b, sim.waking > 0 ? 'Power coming back' : 'Fuse box: tap to reset');
      return;
    }
    const now = sim.phase === 'wave' ? sim.used : sim.demand;
    element(
      'span',
      '',
      b,
      sim.strain > 0 ? 'Too much power!' : sim.phase === 'wave' ? 'Power' : 'Power if all at once',
    );
    const cells = element('i', '', b);
    for (let i = 0; i < Math.max(power, now); i++) element('u', i >= now ? '' : i < power ? 'on' : 'on extra', cells);
    element('b', '', b, `${now}/${power}`);
    b.setAttribute('aria-label', `Power ${now} of ${power}`);
  }

  private button(text: string, act: () => void, name = ''): HTMLButtonElement {
    const b = element('button', name, this.strip, text);
    b.addEventListener('click', act);
    return b;
  }

  private words(title: string, text: string): void {
    const box = element('div', 'words', this.strip);
    element('b', '', box, title);
    element('span', '', box, text);
  }

  /** What it can become, in place of the shop. */
  private upgrades(sim: Sim, spot: number, it: Placed): void {
    const { steps } = ITEMS[it.kind];
    if (it.tier >= 2) {
      const { name, text } = steps[it.tier - 1];
      const box = element('div', 'words done', this.steps);
      element('b', '', box, name);
      element('span', '', box, `${text} Fully upgraded.`);
      return;
    }
    for (const to of it.tier === 0 ? ([1] as const) : ([2, 3] as const)) {
      const { name, text, price } = steps[to - 1];
      const b = element('button', 'step', this.steps);
      element('strong', '', b, name);
      element('span', '', b, text);
      element('b', '', b, String(price));
      b.setAttribute('aria-disabled', String(!sim.allows({ do: 'upgrade', spot, to })));
      b.addEventListener('click', () => this.act.upgrade(to));
    }
  }

  private fill(sim: Sim, topic: Topic, fast: boolean, looks: { danger: boolean; smell: boolean }): void {
    const { act } = this;
    this.strip.textContent = '';
    this.steps.textContent = '';
    this.steps.hidden = topic.on !== 'placed';
    this.shelf.hidden = topic.on === 'placed';
    if (topic.on === 'choose') {
      this.words(
        topic.moving ? 'Move it where?' : ITEMS[topic.item].name,
        topic.moving ? 'Tap a white square.' : `${ITEMS[topic.item].about} Tap a white square.`,
      );
      this.button('Cancel', act.cancel);
      return;
    }
    if (topic.on === 'confirm') {
      const effect =
        topic.item === 'candle' || topic.item === 'jar'
          ? topic.turned
            ? 'This changes their route.'
            : 'Their route stays the same.'
          : isPointed(topic.item)
            ? 'Blue is where it points. You can turn it once it is down.'
            : 'Blue is what it can hit. Tap the square again to place.';
      this.words(ITEMS[topic.item].name, effect);
      this.button('Cancel', act.cancel);
      this.button(topic.moving ? 'Move' : 'Place', act.confirm, 'main');
      return;
    }
    if (topic.on === 'placed') {
      const it = sim.placed.get(topic.spot);
      if (!it) return;
      const building = sim.phase === 'build';
      const did = `${it.kills} ${it.kind === 'jar' ? 'caught' : it.kills === 1 ? 'kill' : 'kills'}`;
      if (isGun(it.kind)) {
        const now = AIMS.findIndex(([aim]) => aim === it.aim);
        const [next] = AIMS[(now + 1) % AIMS.length];
        const b = this.button('', () => act.aim(next), 'aim');
        element('span', '', b, 'Shoot first');
        element('b', '', b, AIMS[now][1]);
        b.setAttribute('aria-label', `Shoot first: ${AIMS[now][1]}. Tap to change.`);
      } else if (isPointed(it.kind)) this.button('Turn', act.turn, 'main');
      else
        this.words(
          ITEMS[it.kind].name,
          QUIET[it.kind] ?? `${did}${it.kind === 'jar' ? `, ${it.held} of ${statsOf(it).holds} inside` : ''}`,
        );
      if (isElectric(it.kind)) {
        const b = this.button(it.on ? 'On' : 'Off', act.plug, 'plug');
        b.setAttribute('aria-pressed', String(it.on));
      }
      if (it.kind === 'jar' && it.held > 0) this.button('Empty', act.empty, 'main');
      if (building) {
        this.button('Move', act.move);
        this.button(`Sell ${it.spent}`, act.sell);
      }
      this.button('Done', act.cancel);
      this.upgrades(sim, topic.spot, it);
      return;
    }
    for (const which of ['danger', 'smell'] as const) {
      const b = this.button(which === 'danger' ? 'Danger' : 'Smell', () => act.toggle(which), `look ${which}`);
      b.setAttribute('aria-pressed', String(looks[which]));
    }
    const wave = sim.level.waves[waveOf(sim)];
    const counts = new Map<WaspKind, number>();
    for (const g of wave) counts.set(g.wasp, (counts.get(g.wasp) ?? 0) + g.count);
    const list = [...counts].map(([k, n]) => `${n} ${PLURAL[k][n === 1 ? 0 : 1]}`).join(', ');
    this.words(sim.phase === 'build' ? 'Coming next' : 'In this wave', list);
    if (sim.phase === 'build') this.button('Start', act.wave, 'main');
    else {
      const b = this.button(fast ? '2x' : '1x', act.speed, fast ? 'main' : '');
      b.setAttribute('aria-label', fast ? 'Double speed: on' : 'Double speed: off');
    }
  }
}

/** Rows with a picture, a name and what it does, for things on sale for the first time. */
export function novelties(items: readonly ItemKind[]): HTMLElement {
  const list = document.createElement('div');
  list.className = 'new';
  for (const k of items) {
    const row = element('div', '', list);
    row.innerHTML = ICONS[k];
    const words = element('p', '', row);
    element('b', '', words, `${ITEMS[k].name}. `);
    words.append(ITEMS[k].about);
  }
  return list;
}

export interface Choice {
  readonly name: string;
  readonly best: number | undefined;
  readonly open: boolean;
  readonly go: () => void;
}

/** The numbered buttons for choosing a level. */
export function chooser(levels: readonly Choice[]): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'levels';
  levels.forEach(({ name, best, open, go }, i) => {
    const b = element('button', best ? 'won' : '', grid);
    element('b', '', b, String(i + 1));
    element('span', '', b, best ? `${best}/${SLICES}` : open ? 'new' : 'shut');
    b.disabled = !open;
    b.setAttribute(
      'aria-label',
      `Level ${i + 1}, ${name}. ${best ? `Best: ${best} slices left` : open ? 'Not won yet' : 'Locked'}`,
    );
    b.addEventListener('click', go);
  });
  return grid;
}

export interface Option {
  readonly text: () => string;
  readonly act: () => void;
}

/** The one panel that covers the game: the welcome, the pause menu and the results. */
export class Panel {
  private readonly root: HTMLElement;
  private readonly card: HTMLElement;

  constructor(parent: HTMLElement) {
    this.root = element('div', 'cover', parent);
    this.root.hidden = true;
    this.card = element('div', 'card', this.root);
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-modal', 'true');
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  close(): void {
    this.root.hidden = true;
  }

  /** The first option is the main one. Labels are read again after each tap. */
  show(title: string, lines: readonly string[], options: readonly Option[], picture = '', extra?: HTMLElement): void {
    this.card.innerHTML = picture;
    this.card.setAttribute('aria-label', title);
    element('h1', '', this.card, title);
    for (const line of lines) element('p', '', this.card, line);
    if (extra) this.card.append(extra);
    const buttons = options.map(({ text, act }, i) => {
      const b = element('button', i === 0 ? 'main' : '', this.card, text());
      b.addEventListener('click', () => {
        act();
        buttons.forEach((o, k) => {
          o.textContent = options[k].text();
        });
      });
      return b;
    });
    this.card.append(siteLinks());
    this.root.hidden = false;
    this.root.scrollTop = 0;
    buttons[0]?.focus({ preventScroll: true });
  }
}
