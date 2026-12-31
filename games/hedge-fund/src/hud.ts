import { siteLinks } from '@sodthis/links';
import type { Level } from './sim/level';
import { TICK_RATE } from './sim/constants';
import type { Sim } from './sim/sim';
import type { EndlessRun, Save } from './save';

export interface HudActions {
  play(index: number): void;
  endless(): void;
  restart(): void;
  pause(): void;
  resume(): void;
  menu(): void;
  toggleMute(): void;
  toggleMotion(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  parent: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] {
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

  constructor(
    host: HTMLElement,
    private readonly actions: HudActions,
  ) {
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

  start(sim: Sim, heading: string): void {
    this.panel.hidden = true;
    this.root.hidden = false;
    this.hint.replaceChildren();
    el('strong', '', this.hint, heading);
    if (sim.level.intro) this.hint.append(`${sim.level.intro} `);
    el('em', '', this.hint, 'Drag to aim and start.');
    this.hint.classList.remove('gone');
    this.update(sim);
  }

  update(sim: Sim): void {
    this.total(this.blue, sim.blueTotal);
    this.total(this.red, sim.redTotal);
    const left = sim.health / sim.level.player.health;
    this.bar.style.transform = `scaleX(${left})`;
    this.bar.classList.toggle('low', left < 0.35);
    this.health.textContent = `Health ${count(sim.health)}`;
    if (sim.tick > 0) this.hint.classList.add('gone');
  }

  /** Totals are always shown in full, so the longest ones need smaller type. */
  private total(node: Text, n: number): void {
    node.data = count(n);
    const size =
      node.length > 19
        ? 'minute'
        : node.length > 16
          ? 'tiny'
          : node.length > 13
            ? 'small'
            : node.length > 11
              ? 'medium'
              : '';
    if (node.parentElement!.dataset.size !== size) node.parentElement!.dataset.size = size;
  }

  showMenu(levels: readonly Level[], { won, muted, bestRounds, run }: Save, reduced: boolean): void {
    this.root.hidden = true;
    const actions = this.open('Hedge Fund', 'Grow your bankers. Cut your losses. Stop the gnomes.');
    actions.className = 'levels';
    const endless = this.button(actions, '', this.actions.endless, 'endless');
    el('b', '', endless, '∞');
    el('span', '', endless, run ? `Endless: continue at round ${run.round}` : 'Endless');
    if (bestRounds > 0) el('small', '', endless, `Best: ${bestRounds} cleared`);
    levels.forEach((level, i) => {
      const done = won.includes(level.id);
      const b = this.button(actions, '', () => this.actions.play(i), done ? 'done' : '');
      el('b', '', b, String(i + 1));
      el('span', '', b, level.name);
      el('i', '', b, done ? '✓' : '');
      b.setAttribute('aria-label', `Level ${i + 1}, ${level.name}${done ? ', won' : ''}`);
    });
    this.settings(muted, reduced);
    this.panel.append(siteLinks());
  }

  showPause(muted: boolean, reduced: boolean, endless: boolean): void {
    const actions = this.open('Paused', '');
    this.button(actions, 'Resume', this.actions.resume);
    this.button(actions, endless ? 'Start a new run' : 'Restart', this.actions.restart);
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

  /** After a round: `next` is the run as it goes on, or null if it has ended. */
  finishRound(ended: EndlessRun, next: EndlessRun | null, best: number, record: boolean, hint: string): void {
    const cleared = next ? ended.round : ended.round - 1;
    const rounds = `${cleared} round${cleared === 1 ? '' : 's'} cleared`;
    const killed = `${count((next ?? ended).killed)} gnomes liquidated`;
    const actions = this.open(
      next ? `Round ${ended.round} cleared` : 'Fund closed',
      next
        ? `${killed}. Health for the next round: ${Math.round(next.health * 100)}%.`
        : `${rounds}, ${killed}. ${record ? 'That is your best run yet.' : `Your best is ${best}.`} ${hint}`,
    );
    if (next) this.button(actions, `Round ${next.round}`, this.actions.endless);
    else this.button(actions, 'New run', this.actions.restart);
    this.button(actions, 'Levels', this.actions.menu);
  }
}
