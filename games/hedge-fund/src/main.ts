import './style.css';
import { Sounds } from './audio/audio';
import { Hud } from './hud';
import { trackDrag } from './input/pointer';
import { LEVELS } from './levels';
import { View } from './render/view';
import { SaveFile } from './save';
import { DT } from './sim/constants';
import { EventType } from './sim/events';
import { Sim } from './sim/sim';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

/** On a phone that cannot keep up, slow the game down rather than fall further behind. */
const MAX_STEPS_PER_FRAME = 3;

type Mode = 'menu' | 'ready' | 'playing' | 'paused' | 'over';

const save = new SaveFile(() => window.localStorage);
const sounds = new Sounds(save.data.muted);
const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const reduced = () => save.data.reducedMotion ?? prefersReduced.matches;

const firstUnwon = LEVELS.findIndex((l) => !save.data.won.includes(l.id));
let index = Math.max(0, firstUnwon);
let sim = new Sim(LEVELS[index]);
let mode: Mode = 'menu';
/** Whether the clock had started when the game was paused. */
let resumeTo: Mode = 'ready';
let owed = 0;
let last = 0;

const view = new View(app, sim);

function play(i: number): void {
  index = i;
  sim = new Sim(LEVELS[i]);
  owed = 0;
  mode = 'ready'; // The clock waits for the first touch, so there is time to read the field.
  view.load(sim);
  hud.start(sim, i);
}

function pause(): void {
  if (mode !== 'playing' && mode !== 'ready') return;
  resumeTo = mode;
  mode = 'paused';
  hud.showPause(save.data.muted, reduced());
}

function menu(): void {
  mode = 'menu';
  hud.showMenu(LEVELS, save.data.won, save.data.muted, reduced());
}

function refreshPanel(): void {
  save.write();
  view.reducedMotion = reduced();
  document.documentElement.classList.toggle('still', reduced());
  if (mode === 'paused') hud.showPause(save.data.muted, reduced());
  else menu();
}

const hud = new Hud(app, {
  play,
  pause,
  menu,
  restart: () => play(index),
  resume: () => {
    mode = resumeTo;
    hud.start(sim, index);
  },
  toggleMute: () => {
    save.data.muted = !save.data.muted;
    sounds.setMuted(save.data.muted);
    refreshPanel();
  },
  toggleMotion: () => {
    save.data.reducedMotion = !reduced();
    refreshPanel();
  },
});
refreshPanel();

trackDrag(view.canvas, (clientX) => {
  if (mode === 'ready') mode = 'playing';
  if (mode === 'playing') sim.aim(view.fieldX(clientX));
});
// Capture phase, so any touch at all unlocks audio, including one on a button.
for (const type of ['pointerdown', 'pointerup', 'touchend']) {
  window.addEventListener(type, () => sounds.unlock(), { capture: true, passive: true });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p') pause();
});
new ResizeObserver(() => view.resize()).observe(app);

function playSounds(): void {
  const e = sim.events;
  for (let i = 0; i < e.count; i++) {
    switch (e.type[i]) {
      case EventType.Fire: sounds.fire(); break;
      case EventType.Gate: sounds.gate(sim.gates[e.a[i]].multiplier); break;
      case EventType.Hit: sounds.hit(); break;
      case EventType.HedgeBreak: sounds.snip(); break;
      case EventType.Breach: sounds.breach(); break;
    }
  }
}

function finish(): void {
  mode = 'over';
  const won = sim.status === 'won';
  if (won) save.win(sim.level.id);
  sounds.end(won);
  hud.finish(sim, index + 1 < LEVELS.length ? index + 1 : null);
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (mode === 'playing') {
    // Returning from a stall must not fast-forward the game.
    owed += Math.min(0.1, elapsed);
    let steps = 0;
    while (owed >= DT && steps < MAX_STEPS_PER_FRAME && sim.status === 'playing') {
      owed -= DT;
      steps++;
      sim.step();
      view.consumeEvents();
      playSounds();
    }
    if (steps === MAX_STEPS_PER_FRAME) owed = Math.min(owed, DT);
    if (steps > 0) hud.update(sim);
    if (sim.status !== 'playing') finish();
  }
  // Hold the last interpolated position while paused; settle on the final one otherwise.
  const alpha = mode === 'over' || sim.tick === 0 ? 1 : owed / DT;
  view.draw(alpha, elapsed, mode !== 'paused');
}
requestAnimationFrame(frame);
