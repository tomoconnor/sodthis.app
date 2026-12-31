import './style.css';
import { trackAim } from './input/aim';
import { Steering } from './input/steer';
import { LEVELS } from './levels';
import { Renderer } from './render/renderer';
import { aimTowards, History, Sim, TICK_RATE } from './sim';

const FAST = 3;
/** Longest gap made up after a stall, so a paused tab does not jump ahead. */
const MAX_FRAME_MS = 100;

const sim = new Sim(LEVELS[0]);
const history = new History(sim);

document.querySelector('#app')!.innerHTML = `
  <header>
    <div class="line"><b id="name"></b><span id="volleys"></span></div>
    <div class="meter" role="img" id="meter"><i class="there"></i><i class="used"></i><i class="need"></i></div>
    <div class="key">The fire needs water up to the white line</div>
  </header>
  <main id="stage">
    <canvas aria-label="Game board"></canvas>
    <p class="hint"></p>
    <section class="panel" role="status" hidden><h1></h1><p></p><button type="button">Play again</button></section>
  </main>
  <footer>
    <button type="button" id="restart">Restart</button>
    <button type="button" id="recall">Recall</button>
    <button type="button" id="fast" aria-pressed="false">Fast</button>
  </footer>`;
const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const stage = $('#stage');
const hint = $('.hint');
const panel = $('.panel');
const recall = $<HTMLButtonElement>('#recall');
const restart = $<HTMLButtonElement>('#restart');
const fast = $<HTMLButtonElement>('#fast');

const renderer = new Renderer($<HTMLCanvasElement>('canvas'), sim);
sim.listener = { hit: (brick) => renderer.flash(brick) };

let aim: number | null = null;
let speed = 1;

/** A mouse is precise and hides nothing, so it simply points. Thumbs steer. */
let steering: Steering | null = null;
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
    if (at === null) return;
    history.fire(at);
    hint.hidden = true;
  },
  cancel: () => {
    aim = null;
    steering = null;
  },
});

const startAgain = () => {
  // Keep the last aim: the next try is often a small correction to it.
  const last = sim.aim;
  history.restart();
  sim.aim = last;
  aim = null;
  steering = null;
};
restart.addEventListener('click', startAgain);
$('.panel button').addEventListener('click', startAgain);
$('.panel').addEventListener('pointerdown', (e) => e.stopPropagation());
recall.addEventListener('click', () => sim.recall());
fast.addEventListener('click', () => {
  speed = speed === 1 ? FAST : 1;
  fast.setAttribute('aria-pressed', String(speed !== 1));
});

$('#name').textContent = sim.level.name;
hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Slide sideways to aim, let go to fire' : sim.level.hint;
const need = sim.level.fire.need / sim.totalWater;
$('.meter .need').style.left = `${need * 100}%`;

let shown = '';
function updateHud(): void {
  const there = 1 - sim.water.drained / sim.totalWater;
  const used = sim.water.used / sim.totalWater;
  const flying = sim.balls.length + sim.toLaunch > 0;
  const key = [sim.phase, sim.volleysLeft, there, used, flying].join();
  if (key === shown) return;
  shown = key;
  $('.meter .there').style.transform = `scaleX(${there})`;
  $('.meter .used').style.transform = `scaleX(${used})`;
  $('#meter').setAttribute('aria-label', `Water left ${Math.round(there * 100)}%, needed ${Math.round(need * 100)}%`);
  $('#volleys').textContent = `${sim.volleysLeft} ${sim.volleysLeft === 1 ? 'volley' : 'volleys'} left`;
  recall.disabled = !(flying && sim.phase === 'volley');
  restart.disabled = !history.canUndo;
  panel.hidden = !sim.over;
  if (!sim.over) return;
  const won = sim.phase === 'won';
  const wasted = sim.totalWater - sim.water.drained < sim.level.fire.need;
  $('.panel h1').textContent = won ? 'Fire’s out!' : wasted ? 'Not enough water left' : 'Out of volleys';
  $('.panel p').textContent = won
    ? 'It will need a new interior.'
    : wasted ? 'That door sent the water the wrong way.' : 'The fire is still going.';
}

let last = performance.now();
let owed = 0;
function frame(now: number): void {
  owed += Math.min(MAX_FRAME_MS, Math.max(0, now - last)) * speed;
  last = now;
  const tick = 1000 / TICK_RATE;
  for (; owed >= tick; owed -= tick) sim.step();
  updateHud();
  renderer.draw(now, owed / tick, aim);
  requestAnimationFrame(frame);
}

new ResizeObserver(() => renderer.resize()).observe(stage);
renderer.resize();
requestAnimationFrame(frame);
