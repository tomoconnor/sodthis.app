import './style.css';
import { Sounds } from './audio/sounds';
import { vibrate } from './audio/vibrate';
import { LEVEL } from './content';
import { Stick } from './input/stick';
import { element, Panel } from './panel';
import { Pointer } from './pointer';
import { View } from './render/view';
import { Saves } from './save';
import { DT, MoveLog, Sim } from './sim';

const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('Missing #app');

/** On a phone that cannot keep up, slow the game down rather than fall further behind. */
const MAX_STEPS_PER_FRAME = 4;
const SAVE_EVERY_MS = 5000;
/** How long to go on drawing after pausing, so that anything still moving can settle. Then stop, to save battery. */
const SETTLE_MS = 1000;

function start(root: HTMLElement): void {
  const saves = new Saves(LEVEL);
  const loaded = saves.load();
  let { sim, muted } = loaded;
  let paused = true;
  const sounds = new Sounds(muted);
  const view = new View(root, sim);
  const hud = element('div', 'hud', root);
  const money = element('div', 'money', hud);
  const menu = element('button', 'menu', hud);
  menu.setAttribute('aria-label', 'Pause');
  const hint = element('div', 'hint off', hud);
  hint.setAttribute('role', 'status');
  const pitArrow = new Pointer(hud, 'pit', 'PIT');
  const padArrow = new Pointer(hud, 'pad', 'BUY');
  const debug = new URLSearchParams(location.search).has('debug') ? element('div', 'debug', hud) : null;
  // For poking at the game from the console, with ?debug only.
  if (debug) Object.defineProperty(window, 'sim', { get: () => sim });
  const stick = new Stick(view.canvas, hud);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');

  let owed = 0;
  let last = performance.now();
  let hintUntil = 0;
  let drawUntil = last + SETTLE_MS;
  const say = (text: string, seconds = Infinity): void => {
    hint.textContent = text;
    hint.classList.remove('off');
    hintUntil = performance.now() + seconds * 1000;
  };
  /** First steps, shown until each has been done once. */
  let lesson = loaded.sim.money > 0 || loaded.sim.owned.some(Boolean) ? 2 : 0;

  let savedTick = -1;
  let nextSave = 0;
  const save = (): void => {
    if (savedTick === sim.tick) return;
    savedTick = sim.tick;
    nextSave = performance.now() + SAVE_EVERY_MS;
    saves.write(sim, muted);
  };
  const setPaused = (on: boolean): void => {
    paused = on;
    drawUntil = performance.now() + SETTLE_MS;
    owed = 0;
    stick.release();
    menu.hidden = on;
    if (on) {
      sounds.drive(null);
      save();
    } else panel.close();
  };
  const toggleMute = (): boolean => {
    muted = !muted;
    sounds.setMuted(muted);
    saves.write(sim, muted);
    return muted;
  };
  const panel = new Panel(root, {
    play: () => {
      sounds.unlock();
      setPaused(false);
      if (lesson === 0) say('Push the gems into the striped pit.');
    },
    restart: () => {
      sounds.unlock();
      sim = new Sim(LEVEL);
      view.load(sim);
      savedTick = -1;
      lesson = 0;
      setPaused(false);
      save();
      say('Push the gems into the striped pit.');
    },
    mute: toggleMute,
  });
  panel.setMuted(muted);
  menu.hidden = true;
  panel.welcome(loaded.resumed, loaded.lost);

  const pause = (): void => {
    if (paused) return;
    setPaused(true);
    panel.pause(sim);
  };
  menu.addEventListener('click', pause);
  window.addEventListener('pointerdown', () => sounds.unlock());
  window.addEventListener('keydown', (e) => {
    sounds.unlock();
    if (e.repeat) return;
    if (e.code === 'KeyM') panel.setMuted(toggleMute());
    if (e.code !== 'Escape' && e.code !== 'KeyP') return;
    if (paused) setPaused(false);
    else pause();
  });
  new ResizeObserver(() => {
    view.resize();
    drawUntil = performance.now() + SETTLE_MS;
  }).observe(root);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else drawUntil = performance.now() + SETTLE_MS;
  });
  window.addEventListener('pagehide', save);

  const bought = (pad: number): void => {
    const { buy, label } = sim.level.pads[pad];
    lesson = 2;
    vibrate(buy.kind === 'dozer' ? 30 : [30, 40, 60]);
    if (buy.kind === 'finish') {
      sounds.finish();
      setPaused(true);
      panel.results(sim);
      return;
    }
    if (buy.kind === 'gate') {
      sounds.gate();
      say(`${sim.level.gates[buy.gate].opens} is open!`, 4);
    } else {
      sounds.purchase();
      say(buy.kind === 'pit' ? 'New pit open!' : `${label} fitted!`, 3);
    }
    save();
  };

  let rattle = 0;
  /** What the last tick moved, for the sounds. */
  const listen = (): void => {
    const { log, pit } = sim.field;
    let pushed = 0;
    for (let i = 0; i < log.count; i++) {
      const at = i * MoveLog.STRIDE;
      if (pit[log.data[at + 1]]) sounds.coin(log.data[at + 2]);
      else pushed++;
    }
    rattle += (Math.min(1, pushed / 60) - rattle) * 0.2;
  };

  /** Points at the nearest open pit when there is a load to sell, and the cheapest thing there is money for. */
  const point = (): void => {
    const { level, field } = sim;
    const near = (r: { x: number; z: number; w: number; d: number }) =>
      (r.x + r.w / 2 - sim.x) ** 2 + (r.z + r.d / 2 - sim.z) ** 2;
    const pits = level.pits.filter((p) => field.pit[p.z * level.w + p.x] && sim.reachable(p));
    const pit = sim.load > 40 ? pits.sort((a, b) => near(a) - near(b))[0] : undefined;
    const pads = level.pads.filter((p, i) => !sim.owned[i] && p.price - sim.paid[i] <= sim.money && sim.reachable(p));
    const pad = pads.sort((a, b) => near(a) - near(b))[0];
    for (const [arrow, r] of [
      [pitArrow, paused ? undefined : pit],
      [padArrow, paused ? undefined : pad],
    ] as const)
      arrow.show(r ? view.locate(r.x + r.w / 2, r.z + r.d / 2) : null, root.clientWidth, root.clientHeight);
  };

  let shown = -1;
  let frames = 0;
  let simMs = 0;
  let steps = 0;
  let since = last;

  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!paused) owed = Math.min(owed + elapsed, DT * MAX_STEPS_PER_FRAME);
    const input = stick.read();
    while (!paused && owed >= DT) {
      owed -= DT;
      const t = performance.now();
      sim.step(input);
      simMs += performance.now() - t;
      steps++;
      view.stepped(still.matches);
      listen();
      for (const i of sim.bought) bought(i);
    }
    if (!paused) {
      if (lesson === 0 && sim.money > 0) {
        lesson = 1;
        say('Stop on a painted pad to buy what it says.', 8);
      }
      sounds.drive({
        speed: Math.min(1, Math.abs(sim.speed) / 36),
        strain: Math.min(1, sim.load / sim.stats.power),
        rattle,
      });
      if (now > nextSave) save();
    }
    if (now > hintUntil) hint.classList.add('off');
    if (sim.money !== shown) money.textContent = (shown = sim.money).toLocaleString();
    if (!paused || now < drawUntil) {
      view.draw(owed / DT, elapsed, still.matches);
      point();
    }

    frames++;
    if (debug && now - since > 500) {
      debug.textContent = `${Math.round((frames * 1000) / (now - since))} fps, sim ${(simMs / Math.max(1, steps)).toFixed(2)} ms\n${view.stats}\nload ${Math.round(sim.load)} / ${sim.stats.power}, speed ${sim.speed.toFixed(1)}`;
      frames = simMs = steps = 0;
      since = now;
    }
  };
  requestAnimationFrame(frame);
}

start(app);
