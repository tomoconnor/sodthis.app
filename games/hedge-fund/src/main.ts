import './style.css';
import { Hud } from './hud';
import { trackDrag } from './input/pointer';
import { LEVELS } from './levels';
import { View } from './render/view';
import { DT } from './sim/constants';
import { Sim } from './sim/sim';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

const level = LEVELS[0];
/** On a phone that cannot keep up, slow the game down rather than fall further behind. */
const MAX_STEPS_PER_FRAME = 3;

let sim = new Sim(level);
let owed = 0;
/** The clock waits for the first touch, so there is time to read the hint and the gates. */
let started = false;
let last = 0;

function restart(): void {
  sim = new Sim(level);
  owed = 0;
  started = false;
  view.load(sim);
  hud.start(sim);
}

const view = new View(app, sim);
const hud = new Hud(app, restart);
hud.start(sim);
trackDrag(view.canvas, (clientX) => {
  started = true;
  sim.aim(view.fieldX(clientX));
});
new ResizeObserver(() => view.resize()).observe(app);

function frame(now: number): void {
  requestAnimationFrame(frame);
  // Returning from a hidden tab must not fast-forward the game.
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (started) owed += dt;
  let steps = 0;
  while (owed >= DT && steps < MAX_STEPS_PER_FRAME) {
    owed -= DT;
    steps++;
    if (sim.status !== 'playing') continue;
    sim.step();
    view.consumeEvents();
    if (sim.status !== 'playing') hud.finish(sim);
  }
  if (steps === MAX_STEPS_PER_FRAME) owed = Math.min(owed, DT);
  if (steps > 0) hud.update(sim);
  view.draw(started && sim.status === 'playing' ? owed / DT : 1, dt);
}
requestAnimationFrame(frame);
