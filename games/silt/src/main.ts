import { attachDrag } from './input/drag';
import { parseLevel } from './levels/loader';
import firstPour from './levels/01-first-pour.json';
import { Renderer } from './render/renderer';
import { History, Sim, TICKS_PER_SECOND } from './sim';

const TICK = 1 / TICKS_PER_SECOND;
/** After a stall, slow down rather than try to catch up on everything missed. */
const MAX_FRAME = 0.1;

const element = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = element<HTMLCanvasElement>('board');
const stage = element('stage');
const won = element('won');

const level = parseLevel(firstPour);
const sim = new Sim(level);
const start = sim.snapshot();
const history = new History(sim);
const renderer = new Renderer(canvas, sim);
element('level-name').textContent = level.name;

let dirty = true;
let last = 0;
let owed = 0;

attachDrag({
  canvas,
  sim,
  history,
  toBoard: (x, y) => renderer.toBoard(x, y),
  onChange: () => (dirty = true),
});

function restart(): void {
  sim.restore(start);
  renderer.reset();
  won.hidden = true;
  dirty = true;
}
element('restart').addEventListener('click', restart);
element('again').addEventListener('click', restart);

new ResizeObserver(() => {
  renderer.resize(stage.clientWidth, stage.clientHeight);
  dirty = true;
}).observe(stage);

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(MAX_FRAME, (now - last) / 1000);
  last = now;
  owed += dt;
  while (owed >= TICK) {
    owed -= TICK;
    if (sim.step(renderer.listener)) dirty = true;
  }
  if (!dirty && !renderer.animating) return;
  renderer.draw(dt);
  dirty = false;
  if (sim.isWon() && !renderer.animating) won.hidden = false;
}
requestAnimationFrame(frame);

// For poking at the game from the browser console during development.
if (import.meta.env.DEV) Object.assign(window, { silt: { sim, renderer } });
