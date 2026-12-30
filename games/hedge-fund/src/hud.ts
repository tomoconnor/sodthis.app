import type { Sim } from './sim/sim';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  parent.append(e);
  return e;
}

const count = (n: number) => n.toLocaleString('en-GB');

export class Hud {
  private readonly blue: Text;
  private readonly red: Text;
  private readonly bar: HTMLElement;
  private readonly health: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly result: HTMLElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;

  constructor(host: HTMLElement, onRestart: () => void) {
    const root = el('div', 'hud', host);
    const head = el('div', 'stack', root);
    const top = el('div', 'top', head);
    const total = (side: string, label: string): Text => {
      const box = el('div', `total ${side}`, top);
      el('small', '', box).textContent = label;
      return box.appendChild(document.createTextNode('0'));
    };
    this.blue = total('blue', 'Your bankers');
    const again = el('button', '', top);
    again.textContent = '↻';
    again.setAttribute('aria-label', 'Restart');
    again.onclick = onRestart;
    this.red = total('red', 'Gnome horde');
    this.hint = el('div', 'hint', head);
    const health = el('div', 'health', root);
    this.bar = el('i', '', health);
    this.health = el('span', '', health);

    this.result = el('div', 'result', host);
    this.title = el('h1', '', this.result);
    this.detail = el('p', '', this.result);
    const retry = el('button', '', this.result);
    retry.textContent = 'Play again';
    retry.onclick = onRestart;
  }

  start(sim: Sim): void {
    this.hint.textContent = `${sim.level.hint} Drag to aim and start.`;
    this.hint.classList.remove('gone');
    this.result.hidden = true;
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

  finish(sim: Sim): void {
    const won = sim.status === 'won';
    this.title.textContent = won ? 'Horde liquidated' : 'The gnomes got through';
    const seconds = Math.round(sim.tick / 30);
    this.detail.textContent = won
      ? `${seconds} seconds, ${count(sim.health)} health left`
      : `${count(sim.redTotal)} gnomes were left after ${seconds} seconds. ${sim.level.hint}`;
    this.result.hidden = false;
  }
}
