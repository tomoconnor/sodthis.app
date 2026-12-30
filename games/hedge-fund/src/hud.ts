import type { Level } from './sim/level';
import { TICK_RATE } from './sim/constants';
import type { Sim } from './sim/sim';

export interface HudActions {
  play(index: number): void;
  restart(): void;
  pause(): void;
  resume(): void;
  menu(): void;
  toggleMute(): void;
  toggleMotion(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  e.textContent = text;
  parent.append(e);
  return e;
}

const count = (n: number) => n.toLocaleString('en-GB');

export class Hud {
  private readonly root: HTMLElement;
  private readonly blue: Text;
  private readonly red: Text;
  private readonly bar: HTMLElement;
  private readonly health: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly panel: HTMLElement;

  constructor(host: HTMLElement, private readonly actions: HudActions) {
    this.root = el('div', 'hud', host);
    const head = el('div', 'stack', this.root);
    const top = el('div', 'top', head);
    const total = (side: string, label: string): Text => {
      const box = el('div', `total ${side}`, top);
      el('small', '', box, label);
      return box.appendChild(document.createTextNode('0'));
    };
    this.blue = total('blue', 'Your bankers');
    const pause = this.button(top, 'II', actions.pause);
    pause.setAttribute('aria-label', 'Pause');
    this.red = total('red', 'Gnome horde');
    this.hint = el('div', 'hint', head);
    const health = el('div', 'health', this.root);
    this.bar = el('i', '', health);
    this.health = el('span', '', health);
    this.panel = el('div', 'panel', host);
  }

  private button(parent: HTMLElement, text: string, onClick: () => void, className = ''): HTMLButtonElement {
    const b = el('button', className, parent, text);
    b.type = 'button';
    b.onclick = onClick;
    return b;
  }

  private open(title: string, detail: string): HTMLElement {
    this.panel.replaceChildren();
    this.panel.hidden = false;
    el('h1', '', this.panel, title);
    if (detail) el('p', '', this.panel, detail);
    return el('div', 'actions', this.panel);
  }

  private settings(muted: boolean, reduced: boolean): void {
    const row = el('div', 'row', this.panel);
    this.button(row, `Sound: ${muted ? 'off' : 'on'}`, this.actions.toggleMute, 'quiet');
    this.button(row, `Motion: ${reduced ? 'reduced' : 'full'}`, this.actions.toggleMotion, 'quiet');
  }

  start(sim: Sim, index: number): void {
    this.panel.hidden = true;
    this.root.hidden = false;
    this.hint.replaceChildren();
    el('strong', '', this.hint, `${index + 1}. ${sim.level.name}`);
    this.hint.append(` ${sim.level.hint} `);
    el('em', '', this.hint, 'Drag to aim and start.');
    this.hint.classList.remove('gone');
    this.update(sim);
  }

  update(sim: Sim): void {
    this.blue.data = count(sim.blueTotal);
    this.red.data = count(sim.redTotal);
    const left = sim.health / sim.level.player.health;
    this.bar.style.transform = `scaleX(${left})`;
    this.bar.classList.toggle('low', left < 0.35);
    this.health.textContent = `Health ${count(sim.health)}`;
    if (sim.tick > 0) this.hint.classList.add('gone');
  }

  showMenu(levels: readonly Level[], won: readonly string[], muted: boolean, reduced: boolean): void {
    this.root.hidden = true;
    const actions = this.open('Hedge Fund', 'Grow your bankers. Cut your losses. Stop the gnomes.');
    actions.className = 'levels';
    levels.forEach((level, i) => {
      const done = won.includes(level.id);
      const b = this.button(actions, '', () => this.actions.play(i), done ? 'done' : '');
      el('b', '', b, String(i + 1));
      el('span', '', b, level.name);
      el('i', '', b, done ? '✓' : '');
      b.setAttribute('aria-label', `Level ${i + 1}, ${level.name}${done ? ', won' : ''}`);
    });
    this.settings(muted, reduced);
  }

  showPause(muted: boolean, reduced: boolean): void {
    const actions = this.open('Paused', '');
    this.button(actions, 'Resume', this.actions.resume);
    this.button(actions, 'Restart', this.actions.restart);
    this.button(actions, 'Levels', this.actions.menu);
    this.settings(muted, reduced);
  }

  finish(sim: Sim, next: number | null): void {
    const won = sim.status === 'won';
    const seconds = Math.round(sim.tick / TICK_RATE);
    const actions = this.open(
      won ? 'Horde liquidated' : 'The gnomes got through',
      won
        ? `${seconds} seconds, ${count(sim.health)} health left`
        : `${count(sim.redTotal)} gnomes were left after ${seconds} seconds. ${sim.level.hint}`,
    );
    if (won && next !== null) this.button(actions, 'Next level', () => this.actions.play(next));
    this.button(actions, won ? 'Play again' : 'Try again', this.actions.restart);
    this.button(actions, 'Levels', this.actions.menu);
  }
}
