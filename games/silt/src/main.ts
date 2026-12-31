import './style.css';
import { siteLinks } from '@sodthis/links';
import { Sound } from './audio/sound';
import { vibrate } from './audio/vibrate';
import { attachDrag } from './input/drag';
import { LEVELS } from './levels';
import { Renderer } from './render/renderer';
import { History, Sim, TICKS_PER_SECOND, TIERS, type SimListener, type Tier } from './sim';
import { load, save } from './storage';

const TICK = 1 / TICKS_PER_SECOND;
/** After a stall, slow down rather than try to catch up on everything missed. */
const MAX_FRAME = 0.1;

const element = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = element<HTMLCanvasElement>('board');
const stage = element('stage');
const won = element('won');
const sheet = element<HTMLDialogElement>('sheet');
const undoButton = element<HTMLButtonElement>('undo');
const symbolsBox = element<HTMLInputElement>('symbols');
const sweepBox = element<HTMLInputElement>('sweep');

const saved = load();
const sound = new Sound();
sound.muted = saved.muted;

let dirty = true;
let last = 0;
let owed = 0;
/** Grains that left a tray since the last frame, which sets how loud the pour is. */
let falling = 0;

function createGame(index: number) {
  const level = LEVELS[index];
  const sim = new Sim(level);
  sim.sweeping = saved.sweep;
  const renderer = new Renderer(canvas, sim);
  renderer.setSymbols(saved.symbols);
  renderer.resize(stage.clientWidth, stage.clientHeight);
  const listener: SimListener = {
    onDrain: (...args) => {
      falling++;
      renderer.listener.onDrain?.(...args);
    },
    onSweep: (...args) => {
      falling++;
      renderer.listener.onSweep?.(...args);
    },
    onPop: (block) => {
      const { w, h } = level.blocks[block];
      sound.pop(w * h);
      vibrate(sim.isWon() ? [40, 60, 90] : 35);
      renderer.listener.onPop?.(block);
    },
  };
  return { index, level, sim, start: sim.snapshot(), history: new History(sim), renderer, listener };
}

let game = createGame(
  Math.max(
    0,
    LEVELS.findIndex((l) => l.id === saved.last),
  ),
);

function open(index: number): void {
  game = createGame(index);
  saved.last = game.level.id;
  save(saved);
  element('level-name').textContent = `${index + 1}. ${game.level.name}`;
  won.hidden = true;
  dirty = true;
}

function showWon(): void {
  const next = LEVELS[game.index + 1];
  element('won-text').textContent = !next
    ? 'That was the last one'
    : next.tier === game.level.tier
      ? 'All clear'
      : `${TIER_NAMES[game.level.tier]} finished`;
  element('next').hidden = !next;
  if (next)
    element('next').textContent =
      next.tier === game.level.tier ? `Next: ${next.name}` : `On to ${TIER_NAMES[next.tier]}: ${next.name}`;
  won.hidden = false;
  if (!saved.done.includes(game.level.id)) {
    saved.done.push(game.level.id);
    save(saved);
  }
}

/** After undo or restart. */
function rewound(): void {
  game.renderer.refresh();
  won.hidden = true;
  dirty = true;
}

function restart(): void {
  game.history.restart(game.start);
  rewound();
}

const TIER_NAMES: Record<Tier, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', insane: 'Insane' };

function levelButton(index: number): HTMLElement {
  const level = LEVELS[index];
  const button = document.createElement('button');
  button.type = 'button';
  const number = document.createElement('span');
  number.className = 'number';
  number.textContent = String(index + 1);
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = level.name;
  button.append(number, name);
  if (index === game.index) button.setAttribute('aria-current', 'true');
  if (saved.done.includes(level.id)) {
    button.insertAdjacentHTML(
      'beforeend',
      '<svg viewBox="0 0 24 24" role="img" aria-label="Cleared"><path d="M5 13l4.5 4.5L19 7" /></svg>',
    );
  }
  button.addEventListener('click', () => {
    sheet.close();
    open(index);
  });
  const item = document.createElement('li');
  item.append(button);
  return item;
}

/** One collapsible group per tier, with the current level's group open. */
function buildLevelList(): void {
  element('levels').replaceChildren(
    ...TIERS.map((tier) => {
      const indexes = LEVELS.flatMap((l, i) => (l.tier === tier ? [i] : []));
      const cleared = indexes.filter((i) => saved.done.includes(LEVELS[i].id)).length;
      const group = document.createElement('details');
      group.name = 'tier';
      group.open = tier === game.level.tier;
      const heading = document.createElement('summary');
      const count = document.createElement('span');
      count.textContent = `${cleared} of ${indexes.length}`;
      heading.append(TIER_NAMES[tier], count);
      const list = document.createElement('ol');
      list.append(...indexes.map(levelButton));
      group.append(heading, list);
      return group;
    }),
  );
}

function showMuted(): void {
  element('mute').setAttribute('aria-pressed', String(saved.muted));
}

attachDrag(
  canvas,
  () => game,
  () => (dirty = true),
);

element('restart').addEventListener('click', restart);
element('again').addEventListener('click', restart);
element('next').addEventListener('click', () => open(game.index + 1));
undoButton.addEventListener('click', () => {
  if (game.history.undo()) rewound();
});
element('mute').addEventListener('click', () => {
  saved.muted = !saved.muted;
  sound.muted = saved.muted;
  save(saved);
  showMuted();
});
element('menu').addEventListener('click', () => {
  buildLevelList();
  sheet.showModal();
});
element('close').addEventListener('click', () => sheet.close());
sheet.addEventListener('click', (e) => {
  // Only the backdrop reports the dialog itself as the target from outside its box.
  const box = sheet.getBoundingClientRect();
  const inside = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom;
  if (e.target === sheet && !inside) sheet.close();
});
symbolsBox.checked = saved.symbols;
symbolsBox.addEventListener('change', () => {
  saved.symbols = symbolsBox.checked;
  save(saved);
  game.renderer.setSymbols(saved.symbols);
  dirty = true;
});
sweepBox.checked = saved.sweep;
sweepBox.addEventListener('change', () => {
  saved.sweep = sweepBox.checked;
  save(saved);
  game.sim.sweeping = saved.sweep;
});
// Touch only counts as a gesture that may start audio when the finger lifts.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) {
  document.addEventListener(type, () => sound.unlock(), { capture: true, passive: true });
}

new ResizeObserver(() => {
  game.renderer.resize(stage.clientWidth, stage.clientHeight);
  dirty = true;
}).observe(stage);

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  owed += dt;
  falling = 0;
  while (owed >= TICK) {
    owed -= TICK;
    if (game.sim.step(game.listener)) dirty = true;
  }
  sound.setPour(falling);
  undoButton.disabled = !game.history.canUndo;
  if (!dirty && !game.renderer.animating) return;
  game.renderer.draw(dt);
  dirty = false;
  if (won.hidden && game.sim.isWon() && !game.renderer.animating) showWon();
}

sheet.append(siteLinks());
showMuted();
open(game.index);
requestAnimationFrame(frame);

// For poking at the game from the browser console during development.
if (import.meta.env.DEV) {
  Object.defineProperty(window, 'silt', { get: () => game });
}
