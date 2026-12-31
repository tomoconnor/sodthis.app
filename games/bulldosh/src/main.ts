import './style.css';
import { siteLinks } from '@sodthis/links';
import { LEVEL } from './content';
import { Stick } from './input/stick';
import { View } from './render/view';
import { DT, Sim } from './sim';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

/** On a phone that cannot keep up, slow the game down rather than fall further behind. */
const MAX_STEPS_PER_FRAME = 4;

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  name: string,
  parent: HTMLElement,
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = name;
  parent.append(e);
  return e;
};

function start(root: HTMLElement): void {
  let sim = new Sim(LEVEL);
  const view = new View(root, sim);
  const hud = element('div', 'hud', root);
  const money = element('div', 'money', hud);
  const restart = element('button', 'restart', hud);
  restart.textContent = 'Restart';
  hud.append(siteLinks());
  const hint = element('div', 'hint', hud);
  const debug = new URLSearchParams(location.search).has('debug') ? element('div', 'debug', hud) : null;
  // For poking at the game from the console, with ?debug only.
  if (debug) Object.defineProperty(window, 'sim', { get: () => sim });
  const stick = new Stick(view.canvas, hud);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');

  let owed = 0;
  let last = performance.now();
  let hintUntil = Infinity;
  const say = (text: string, seconds = Infinity): void => {
    hint.textContent = text;
    hint.classList.remove('off');
    hintUntil = performance.now() + seconds * 1000;
  };
  const welcome = (): void => say('Drag anywhere to drive. Push gems into the striped pit.');
  welcome();

  restart.addEventListener('click', () => {
    sim = new Sim(LEVEL);
    view.load(sim);
    owed = 0;
    welcome();
  });
  new ResizeObserver(() => view.resize()).observe(root);
  document.addEventListener('visibilitychange', () => stick.release());

  let shown = -1;
  let frames = 0;
  let simMs = 0;
  let steps = 0;
  let since = last;

  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    owed = Math.min(owed + elapsed, DT * MAX_STEPS_PER_FRAME);
    const input = stick.read();
    if (hintUntil === Infinity && sim.money > 0) say('Park on a painted pad to spend your money.', 6);
    while (owed >= DT) {
      owed -= DT;
      const t = performance.now();
      sim.step(input);
      simMs += performance.now() - t;
      steps++;
      view.stepped();
      for (const i of sim.bought) {
        if (sim.level.pads[i].buy.kind === 'gate')
          say('Gate open. That is all there is in this test build: keep pushing, or restart.', 9);
        else say(`${sim.level.pads[i].label} fitted.`, 3);
      }
    }
    if (now > hintUntil) hint.classList.add('off');
    if (sim.money !== shown) money.textContent = String((shown = sim.money));
    view.draw(owed / DT, elapsed, still.matches);

    frames++;
    if (debug && now - since > 500) {
      debug.textContent = `${Math.round((frames * 1000) / (now - since))} fps, sim ${(simMs / Math.max(1, steps)).toFixed(2)} ms\n${view.stats}\nload ${Math.round(sim.load)} / ${sim.stats.power}, speed ${sim.speed.toFixed(1)}`;
      frames = simMs = steps = 0;
      since = now;
    }
  };
  requestAnimationFrame(frame);
}

try {
  start(app);
} catch (e) {
  element('div', 'fatal', app).textContent = `Bulldosh could not start: ${e instanceof Error ? e.message : String(e)}`;
  throw e;
}
