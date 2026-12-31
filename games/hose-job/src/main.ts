import './style.css';
import { siteLinks } from '@sodthis/links';
import { Sound } from './audio/sound';
import { trackAim } from './input/aim';
import { Steering } from './input/steer';
import { LEVELS } from './levels';
import { LOOKS } from './render/burning';
import { Renderer } from './render/renderer';
import { SaveFile } from './save';
import { aimTowards, History, Sim, TICK_RATE } from './sim';

const FAST = 3;
/** Longest gap made up after a stall, so a paused tab does not jump ahead. */
const MAX_FRAME_MS = 100;

const icon = (path: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
document.querySelector('#app')!.innerHTML = `
  <header>
    <div class="line">
      <button type="button" id="menu" aria-haspopup="dialog"><b id="name"></b>${icon('<path d="M6 9l6 6 6-6"/>')}</button>
      <span id="volleys"></span>
      <button type="button" id="mute" class="icon" aria-label="Mute sound">${icon(
        '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="on" d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11"/><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/>',
      )}</button>
    </div>
    <div class="meter" role="img" id="meter"><i class="there"></i><i class="used"></i><i class="need"></i></div>
    <div class="key" role="status"></div>
  </header>
  <main id="stage">
    <canvas aria-label="Game board"></canvas>
    <section class="panel" role="status" hidden>
      <h1></h1><p></p>
      <div><button type="button" id="again" class="quiet"></button><button type="button" id="next"></button></div>
    </section>
  </main>
  <footer>
    <button type="button" id="undo">Undo</button>
    <button type="button" id="restart">Restart</button>
    <button type="button" id="recall">Recall</button>
    <button type="button" id="fast" aria-pressed="false">Fast</button>
  </footer>
  <dialog aria-labelledby="title">
    <div class="line"><h1 id="title">Hose Job</h1><button type="button" id="close">Close</button></div>
    <div id="levels"></div>
    <label><span><b>Reduced motion</b><small>Still flames, and no flashes, shards or steam</small></span><input type="checkbox" id="calm"></label>
    <p>Part of Sod This: playable versions of games that adverts only pretend to offer.</p>
  </dialog>`;
const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const button = (id: string): HTMLButtonElement => $<HTMLButtonElement>(`#${id}`);
const stage = $('#stage');
const panel = $('.panel');
const dialog = $<HTMLDialogElement>('dialog');
dialog.append(siteLinks());

const save = new SaveFile(() => localStorage);
const sound = new Sound(save.data.muted);
const wantsCalm = matchMedia('(prefers-reduced-motion: reduce)');
const isCalm = (): boolean => save.data.reducedMotion ?? wantsCalm.matches;
const thumbs = matchMedia('(pointer: coarse)');

let index = 0;
let sim: Sim;
let history: History;
let renderer: Renderer;
let aim: number | null = null;
let steering: Steering | null = null;
let speed = 1;
let shown = '';
let announced = false;

// For driving the game from a browser console or test; stripped from the build.
if (import.meta.env.DEV) Object.assign(window, { __phase: () => sim.phase });

function open(i: number): void {
  index = i;
  const level = LEVELS[i];
  sim = new Sim(level);
  history = new History(sim);
  renderer = new Renderer($<HTMLCanvasElement>('canvas'), sim);
  renderer.calm = isCalm();
  renderer.resize();
  sim.listener = {
    hit: (brick) => {
      renderer.flash(brick);
      sound.hit(sim.hp[brick] / level.bricks[brick].hp, false);
    },
    clank: () => sound.hit(1, true),
    broke: (brick) => {
      renderer.shatter(brick);
      if (level.bricks[brick].kind === 'bomb') sound.boom();
      else sound.smash();
    },
    pickup: () => sound.pickup(),
  };
  $('#name').textContent = `${i + 1}. ${level.name}`;
  $('.meter .need').style.left = `${(level.fire.need / sim.totalWater) * 100}%`;
  save.set({ last: level.id });
  refresh();
}

/** After anything that jumps the game to another state. */
function refresh(): void {
  renderer.settle();
  aim = null;
  steering = null;
  announced = false;
  shown = '';
}

/** Goes back, but keeps the last aim: the next try is often a small correction to it. */
function goBack(how: () => void): void {
  const last = sim.aim;
  how();
  sim.aim = last;
  refresh();
}
const undo = (): void => goBack(() => history.undo());
const restart = (): void => goBack(() => history.restart());

/** A mouse is precise and hides nothing, so it simply points. Thumbs steer. */
const pointAt = (e: PointerEvent): number | null => {
  const { x, y } = renderer.toBoard(e.clientX, e.clientY);
  return aimTowards(x - sim.level.launcher.x, y - sim.level.launcher.y);
};
/** Sliding down onto the buttons takes the shot back. */
const offBoard = (e: PointerEvent): boolean => e.clientY > stage.getBoundingClientRect().bottom;
const drag = (e: PointerEvent): void => {
  if (sim.phase !== 'aim') aim = null;
  else if (e.pointerType === 'mouse') aim = pointAt(e);
  else {
    const at = steering?.slide(e.clientX, e.timeStamp) ?? null;
    aim = offBoard(e) ? null : at;
  }
};
trackAim(stage, {
  press: (e) => {
    steering = e.pointerType === 'mouse' || sim.phase !== 'aim' ? null : new Steering(sim.aim, e.clientX, e.timeStamp);
    drag(e);
  },
  drag,
  release: (e) => {
    drag(e);
    const at = aim !== null && steering ? steering.release(e.timeStamp) : aim;
    aim = null;
    steering = null;
    if (at !== null) history.fire(at);
  },
  cancel: () => {
    aim = null;
    steering = null;
  },
});

panel.addEventListener('pointerdown', (e) => e.stopPropagation());
button('undo').addEventListener('click', undo);
button('restart').addEventListener('click', restart);
button('recall').addEventListener('click', () => sim.recall());
button('fast').addEventListener('click', () => {
  speed = speed === 1 ? FAST : 1;
  button('fast').setAttribute('aria-pressed', String(speed !== 1));
});
button('again').addEventListener('click', restart);
button('next').addEventListener('click', () => {
  if (sim.phase === 'lost') undo();
  else if (index + 1 < LEVELS.length) open(index + 1);
  else showMenu();
});

const showMute = (): void => button('mute').setAttribute('aria-pressed', String(sound.muted));
button('mute').addEventListener('click', () => {
  sound.muted = !sound.muted;
  save.set({ muted: sound.muted });
  showMute();
});

function showMenu(): void {
  $('#levels').replaceChildren(
    ...LEVELS.map((level, i) => {
      const b = document.createElement('button');
      const won = save.data.won.includes(level.id);
      b.type = 'button';
      b.innerHTML = `<b>${i + 1}</b><span>${level.name}</span>${won ? '<i aria-label="done">✓</i>' : ''}`;
      if (i === index) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => {
        dialog.close();
        open(i);
      });
      return b;
    }),
  );
  $<HTMLInputElement>('#calm').checked = isCalm();
  dialog.showModal();
}
button('menu').addEventListener('click', showMenu);
button('close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close();
});
$<HTMLInputElement>('#calm').addEventListener('change', (e) => {
  save.set({ reducedMotion: (e.target as HTMLInputElement).checked });
  renderer.calm = isCalm();
  renderer.settle();
});
wantsCalm.addEventListener('change', () => (renderer.calm = isCalm()));

function updateHud(): void {
  const there = 1 - sim.water.drained / sim.totalWater;
  const used = sim.water.used / sim.totalWater;
  const flying = sim.balls.length + sim.toLaunch > 0;
  const key = [sim.phase, sim.volleysLeft, there, used, flying, history.canUndo].join();
  if (key === shown) return;
  shown = key;
  $('.meter .there').style.transform = `scaleX(${there})`;
  $('.meter .used').style.transform = `scaleX(${used})`;
  $('#meter').setAttribute(
    'aria-label',
    `Water left ${Math.round(there * 100)}%, needed ${Math.round((sim.level.fire.need / sim.totalWater) * 100)}%`,
  );
  $('#volleys').textContent = `${sim.volleysLeft} ${sim.volleysLeft === 1 ? 'volley' : 'volleys'} left`;
  const hint = index === 0 && thumbs.matches ? 'Slide sideways to aim, let go to fire' : sim.level.hint;
  const text = history.canUndo ? 'The fire needs water up to the white line' : hint;
  if ($('.key').textContent !== text) $('.key').textContent = text;
  button('recall').disabled = !(flying && sim.phase === 'volley');
  button('undo').disabled = button('restart').disabled = !history.canUndo;
  panel.hidden = !sim.over;
  if (!sim.over || announced) return;
  announced = true;
  const won = sim.phase === 'won';
  const last = index + 1 === LEVELS.length;
  if (won) {
    save.win(sim.level.id);
    sound.won();
  } else sound.lost();
  const wasted = sim.totalWater - sim.water.drained < sim.level.fire.need;
  $('.panel h1').textContent = won ? 'Fire’s out!' : wasted ? 'Not enough water left' : 'Out of volleys';
  $('.panel p').textContent = won
    ? (LOOKS[sim.level.fire.look]?.after ?? '')
    : wasted
      ? 'It went the wrong way.'
      : 'The fire is still going.';
  button('again').textContent = won ? 'Play again' : 'Restart';
  button('next').textContent = !won ? 'Undo last volley' : last ? 'All levels' : 'Next level';
}

let lastFrame = performance.now();
let owed = 0;
function frame(now: number): void {
  owed += Math.min(MAX_FRAME_MS, Math.max(0, now - lastFrame)) * speed;
  lastFrame = now;
  const tick = 1000 / TICK_RATE;
  for (; owed >= tick; owed -= tick) sim.step();
  updateHud();
  renderer.draw(now, owed / tick, aim);
  sound.flow(renderer.rush, renderer.hiss);
  requestAnimationFrame(frame);
}

showMute();
open(
  Math.max(
    0,
    LEVELS.findIndex((l) => l.id === save.data.last),
  ),
);
new ResizeObserver(() => renderer.resize()).observe(stage);
requestAnimationFrame(frame);
