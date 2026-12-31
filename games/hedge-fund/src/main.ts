import './style.css';
import { Sounds } from './audio/audio';
import { Hud } from './hud';
import { trackDrag } from './input/pointer';
import { LEVELS } from './levels';
import { endlessRound, ROUND_HEAL } from './levels/endless';
import { View } from './render/view';
import { SaveFile, type EndlessRun } from './save';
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
/** The endless run being played, or null in a numbered level. */
let run: EndlessRun | null = null;
let sim = new Sim(LEVELS[index]);
let mode: Mode = 'menu';
/** Whether the clock had started when the game was paused. */
let resumeTo: Mode = 'ready';
let owed = 0;
let last = 0;

const view = new View(app, sim);

const heading = () => `${run ? `Round ${run.round}` : index + 1}. ${sim.level.name}`;

function begin(next: Sim): void {
  sim = next;
  owed = 0;
  mode = 'ready'; // The clock waits for the first touch, so there is time to read the field.
  view.load(sim);
  hud.start(sim, heading());
}

function play(i: number): void {
  index = i;
  run = null;
  begin(new Sim(LEVELS[i]));
}

/** Carry on with the saved run, or start one. */
function endless(): void {
  run = save.data.run ??= { seed: Math.floor(Math.random() * 0x100000000), round: 1, health: 1, killed: 0 };
  save.write();
  const level = endlessRound(run.seed, run.round);
  begin(new Sim(level, { health: Math.max(1, Math.round(run.health * level.player.health)) }));
}

function restart(): void {
  if (!run) {
    play(index);
    return;
  }
  save.data.run = null;
  endless();
}

function pause(): void {
  if (mode !== 'playing' && mode !== 'ready') return;
  resumeTo = mode;
  mode = 'paused';
  hud.showPause(save.data.muted, reduced(), run !== null);
}

function menu(): void {
  mode = 'menu';
  hud.showMenu(LEVELS, save.data, reduced());
}

function refreshPanel(): void {
  save.write();
  view.reducedMotion = reduced();
  document.documentElement.classList.toggle('still', reduced());
  if (mode === 'paused') hud.showPause(save.data.muted, reduced(), run !== null);
  else menu();
}

const hud = new Hud(app, {
  play,
  pause,
  menu,
  endless,
  restart,
  resume: () => {
    mode = resumeTo;
    hud.start(sim, heading());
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
      case EventType.Fire:
        sounds.fire();
        break;
      case EventType.Gate:
        sounds.gate(sim.gates[e.a[i]].multiplier);
        break;
      case EventType.Hit:
        sounds.hit();
        break;
      case EventType.HedgeBreak:
        sounds.snip();
        break;
      case EventType.Breach:
        sounds.breach();
        break;
    }
  }
}

function finish(): void {
  mode = 'over';
  const won = sim.status === 'won';
  sounds.end(won);
  if (run) {
    finishRound(run, won);
    return;
  }
  if (won) save.win(sim.level.id);
  hud.finish(sim, index + 1 < LEVELS.length ? index + 1 : null);
}

function finishRound(ended: EndlessRun, won: boolean): void {
  const cleared = won ? ended.round : ended.round - 1;
  const record = cleared > save.data.bestRounds;
  save.data.bestRounds = Math.max(save.data.bestRounds, cleared);
  const killed = ended.killed + sim.ledger.cancelled;
  const next = won
    ? {
        ...ended,
        round: ended.round + 1,
        killed,
        health: Math.min(1, sim.health / sim.level.player.health + ROUND_HEAL),
      }
    : null;
  save.data.run = next;
  save.write();
  hud.finishRound({ ...ended, killed }, next, save.data.bestRounds, record, sim.level.hint);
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
