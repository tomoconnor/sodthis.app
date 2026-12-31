import { siteLinks } from '@sodthis/links';
import { DT, type Sim } from './sim';

export const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  name: string,
  parent: HTMLElement,
  text = '',
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = name;
  e.textContent = text;
  parent.append(e);
  return e;
};

export const clock = (ticks: number): string => {
  const s = Math.floor(ticks * DT);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

interface Actions {
  readonly play: () => void;
  readonly restart: () => void;
  readonly mute: () => boolean;
}

/** The one panel that covers the game: the welcome, the pause menu and the results. */
export class Panel {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly body: HTMLElement;
  private readonly play: HTMLButtonElement;
  private readonly again: HTMLButtonElement;
  private readonly sound: HTMLButtonElement;
  private sure = false;

  constructor(parent: HTMLElement, actions: Actions) {
    this.root = element('div', 'cover', parent);
    this.root.hidden = true;
    const card = element('div', 'card', this.root);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    this.title = element('h1', '', card);
    this.body = element('div', 'body', card);
    this.play = element('button', 'main', card);
    this.sound = element('button', '', card);
    this.again = element('button', '', card);
    card.append(siteLinks());
    this.play.addEventListener('click', actions.play);
    this.sound.addEventListener('click', () => this.setMuted(actions.mute()));
    this.again.addEventListener('click', () => {
      // Starting again throws the save away, so ask first.
      if (!this.sure) {
        this.sure = true;
        this.again.textContent = 'Lose this game and start again?';
        return;
      }
      actions.restart();
    });
  }

  setMuted(muted: boolean): void {
    this.sound.textContent = muted ? 'Sound: off' : 'Sound: on';
    this.sound.setAttribute('aria-pressed', String(!muted));
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  close(): void {
    this.root.hidden = true;
  }

  private show(title: string, play: string, again: boolean): void {
    this.title.textContent = title;
    this.body.textContent = '';
    this.play.textContent = play;
    this.sure = false;
    this.again.hidden = !again;
    this.again.textContent = 'Start again';
    this.root.hidden = false;
    this.play.focus({ preventScroll: true });
  }

  welcome(resumed: boolean, lost: boolean): void {
    this.show('Bulldosh', resumed ? 'Carry on' : 'Play', resumed);
    const say = (text: string) => element('p', '', this.body, text);
    if (lost) say('Your saved game was damaged or from an older version, so this is a new one.');
    if (resumed) say('Your quarry is just as you left it.');
    else {
      say('Push gems into the pit. Spend the money on a better bulldozer, or on opening the next part of the quarry.');
      say('Drag anywhere to drive.');
    }
  }

  pause(sim: Sim): void {
    this.show('Paused', 'Carry on', true);
    element('p', '', this.body, `${clock(sim.tick)} played. The game saves itself.`);
  }

  results(sim: Sim): void {
    const { level, field } = sim;
    this.show('Retired!', 'Keep pushing', true);
    const end = level.pads.findIndex((p) => p.buy.kind === 'finish');
    element('p', '', this.body, `You sold up in ${clock(sim.boughtAt[end])}.`);
    const table = (rows: readonly (readonly [string, string])[]): void => {
      const list = element('dl', '', this.body);
      for (const [name, value] of rows) {
        element('dt', '', list, name);
        element('dd', '', list, value);
      }
    };
    table(
      level.pads.flatMap((p, i) =>
        p.buy.kind === 'gate' ? [[`Opened ${level.gates[p.buy.gate].opens}`, clock(sim.boughtAt[i])] as const] : [],
      ),
    );
    table(
      level.gems.map((g, t) => [g.name, `${field.sold[t].toLocaleString()} of ${sim.started[t].toLocaleString()}`]),
    );
    const left = level.pads.length - sim.owned.filter(Boolean).length;
    if (left > 0) element('p', '', this.body, `${left} upgrade${left > 1 ? 's' : ''} never bought.`);
  }
}
