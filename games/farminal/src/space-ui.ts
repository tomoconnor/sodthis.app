import {
  ALONE,
  ATTACKS,
  type Farm,
  FARM,
  HOME_STAR,
  KINDS,
  RIPE,
  type Space,
  type SpaceAct,
  STARS,
  STRAY,
} from './sim';
import { button, element, ICON, type Ui } from './ui';

export interface SpaceActions {
  space(act: SpaceAct): boolean;
  play(): void;
  speed(): void;
  menu(): void;
}
const PROBE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff6e6" d="M12 2c4 3 5 7 5 11l-2 3H9l-2-3c0-4 1-8 5-11z"/><circle cx="12" cy="9.5" r="2.2" fill="#4796b4"/><path fill="#ff9a3d" d="M9.5 17h5L12 22z"/></svg>';
const years = (n: number): string => `${n} ${n === 1 ? 'year' : 'years'}`;

/** The panels over the starfield, in the sixth phase. */
export class SpaceUi {
  readonly top: HTMLElement;
  readonly dock: HTMLElement;
  picked: number | null = null;
  /** One end of a gate, while the other is being chosen. */
  linking: number | null = null;
  private readonly probes: HTMLElement;
  private readonly share: HTMLElement;
  private readonly line: HTMLElement;
  private readonly block: HTMLElement;
  private readonly playing: HTMLButtonElement;
  private readonly speed: HTMLButtonElement;
  private readonly alone: HTMLButtonElement;
  private readonly shown: Record<string, string> = {};
  private asked = -1;

  constructor(
    root: HTMLElement,
    private readonly ui: Ui,
    private readonly act: SpaceActions,
    /** What the last button does once everything is farm. */
    private readonly finish: () => void,
  ) {
    this.top = element('div', 'top world space', root);
    const bar = element('div', 'bar', this.top);
    const probes = element('div', 'feed', bar);
    probes.innerHTML = PROBE;
    this.probes = element('span', 'both', probes);
    this.share = element('b', 'share', bar);
    const menu = button('menu', bar, () => act.menu());
    menu.setAttribute('aria-label', 'Menu');
    this.line = element('p', 'line', this.top);
    this.line.setAttribute('role', 'status');
    this.dock = element('div', 'dock world space', root);
    this.block = element('div', 'block', this.dock);
    const days = element('div', 'days', this.dock);
    this.playing = button('play', days, () => act.play());
    this.speed = button('speed', days, () => act.speed());
    this.alone = button('next hire', days, () => (this.over ? this.finish() : void act.space({ act: 'alone' })));
    this.top.hidden = this.dock.hidden = true;
  }
  private over = false;

  private put(key: string, value: string, change: () => void): void {
    if (this.shown[key] === value) return;
    this.shown[key] = value;
    change();
  }
  /** A tap on a star, or on nothing. */
  tap(star: number | null): void {
    const { linking } = this;
    this.linking = null;
    if (linking !== null && star !== null && this.act.space({ act: 'gate', from: linking, to: star })) {
      this.picked = star;
      return;
    }
    if (linking !== null) return;
    this.picked = star === this.picked ? null : star;
  }

  show(farm: Farm, on: boolean, playing: boolean, speed: number): void {
    const { space } = farm;
    const open = on && space !== null;
    this.put('open', String(open), () => {
      this.top.hidden = this.dock.hidden = !open;
    });
    if (!open) return;
    this.over = space.whole;
    const { income } = space;
    const more = `+${income < 10 ? income.toFixed(1) : Math.floor(income)}<i> a year</i>`;
    this.put('probes', `${Math.floor(space.probes)} ${more}`, () => {
      this.probes.innerHTML = `<b>${Math.floor(space.probes).toLocaleString('en-GB')}</b><small>${more}</small>`;
      this.probes.parentElement?.setAttribute('aria-label', `Probes: ${Math.floor(space.probes)}`);
    });
    const share = `${space.count} of ${STARS.length}`;
    this.put('share', share, () => {
      this.share.textContent = share;
      this.share.setAttribute('aria-label', `${share} stars farmed`);
    });
    const line = this.lineFor(space, playing);
    this.put('line', line, () => {
      this.line.textContent = line;
    });
    this.put('playing', String(playing), () => {
      this.playing.innerHTML = playing ? ICON.pause : ICON.play;
      this.playing.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    });
    const pulse = !playing && !space.whole && space.flights.length > 0;
    this.put('pulse', String(pulse), () => this.playing.classList.toggle('pulse', pulse));
    this.put('speed', String(speed), () => {
      this.speed.textContent = `${speed}x`;
      this.speed.setAttribute('aria-label', `Speed: ${speed} times`);
    });
    const can = space.most >= ALONE;
    this.put('alone', `${can} ${space.alone} ${space.whole}`, () => {
      this.alone.textContent = space.whole
        ? 'One last field'
        : can
          ? `By themselves: ${space.alone ? 'on' : 'off'}`
          : `${ALONE} farms: more help`;
      this.alone.disabled = !can && !space.whole;
      this.alone.classList.toggle('main', space.whole || space.alone);
      this.alone.setAttribute('aria-pressed', String(space.alone));
    });
    this.showStar(space);
    if (space.choice && this.asked !== space.picks.length && !this.ui.open) this.ask(space);
    if (!space.choice) this.asked = -1;
  }

  /** The one thing most worth knowing. */
  private lineFor(space: Space, playing: boolean): string {
    if (space.whole) return space.end ? 'Everything was farm.' : 'Everything is farm.';
    if (this.linking !== null) return 'Tap the farm at the other end of the gate.';
    if (space.choice) return 'There is something to decide.';
    const { strays } = space;
    if (strays > 0)
      return `${strays === 1 ? '1 star has' : `${strays} stars have`} gone astray. Tap ${strays === 1 ? 'it to bring it' : 'one to bring it'} back.`;
    const touch = space.touch();
    const out = space.state.filter((s, i) => s === FARM && !touch[i] && space.sorry[i] === 0).length;
    if (out > 0)
      return `${out === 1 ? '1 farm has' : `${out} farms have`} no signal. Tap ${out === 1 ? 'it' : 'one'} to see how to fix it.`;
    if (space.spare > 0 && space.count > 7)
      return `You have ${space.spare === 1 ? 'a warp gate' : `${space.spare} warp gates`}. Tap a farm to put one up.`;
    if (space.flights.length === 0 && !space.alone) {
      const near = STARS.some((_, i) => !space.refusal({ act: 'send', star: i }));
      return near
        ? 'Tap a star near your farms, then Send.'
        : playing
          ? 'Making probes.'
          : 'Press Play to make more probes.';
    }
    return playing ? `Year ${space.year}.` : 'Paused.';
  }

  private showStar(space: Space): void {
    const i = this.picked;
    if (i === null) {
      this.put('block', 'none', () => {
        this.block.replaceChildren();
        element('p', 'quiet', this.block, space.whole ? 'There are no more stars.' : 'Tap a star.');
      });
      return;
    }
    const { kind, name } = STARS[i];
    const state = space.state[i];
    const farm = state === FARM;
    const going = space.flights.find((f) => f.to === i);
    const touch = space.touch(i)[i];
    const no = space.refusal({ act: 'send', star: i });
    const from = space.from(i);
    const cost = from === null ? 0 : space.cost(i);
    const prey = space.prey(i);
    const gate = space.gateOf(i);
    const make = Number(space.makes(i).toFixed(1));
    const gain = space.relayGain(i);
    const way = space.wayTo(i);
    // With every gate used, one can be moved to a farm that nothing else can reach.
    const idle = farm && !touch && !way && space.spare < 1 && gate === null ? space.idlest : null;
    const could = space.spare > 0 && gate === null && space.count > 1;
    let about: string;
    if (space.whole) about = 'Farm.';
    else if (farm) {
      const left = space.turns - space.doubt[i];
      const how =
        space.relaysFor(i).length > 0
          ? 'Make a ringed farm a relay.'
          : way?.wait
            ? 'Wait for the ringed relay to start.'
            : way
              ? 'It needs a few relays in a row. Start with the ringed farm.'
              : 'Too far for relays: it needs a warp gate.';
      const settling = space.age[i] < RIPE;
      const job = space.checks[i]
        ? settling
          ? `Relay, ready in ${years(RIPE - space.age[i])}.`
          : 'Relay. Passes the signal on, and makes no probes.'
        : settling
          ? `Getting started: ${years(RIPE - space.age[i])}.`
          : `Makes ${make} a year.`;
      about =
        i === HOME_STAR
          ? `Home. The signal comes from here. Makes ${make} a year.`
          : space.sorry[i] > 0
            ? `${job} Very sorry, so safe for ${years(space.sorry[i])}.`
            : touch
              ? `${job} Has signal.`
              : `No signal: goes astray in ${years(left)}. ${how}`;
    } else if (state === STRAY)
      about =
        prey === null
          ? 'Gone astray. It has nothing left to take.'
          : `Gone astray. Takes ${STARS[prey].name} in ${years(ATTACKS - space.wrath[i])}.`;
    else about = `${KINDS[kind].about} ${touch ? 'It would have signal.' : 'It would have no signal.'}`;
    if (going) about = `A probe gets there in ${years(going.left)}.`;
    else if (!farm && from === null) about = 'Too far away for now.';
    this.put(
      'block',
      [
        i,
        state,
        about,
        no,
        cost,
        gate,
        could,
        gain,
        touch,
        idle?.star,
        idle?.loses,
        space.checks[i],
        this.linking,
      ].join(),
      () => {
        this.block.replaceChildren();
        const head = element('div', 'head', this.block);
        const words = element('div', 'words', head);
        element('b', '', words, `${name}${i === HOME_STAR ? '' : `, ${KINDS[kind].name.toLowerCase()}`}`);
        element('span', '', words, about);
        if (space.whole) return;
        if (!farm && !going && from !== null) {
          const send = button(
            'main',
            head,
            () => this.act.space({ act: 'send', star: i }),
            `${state === STRAY ? 'Bring back' : 'Send'}: ${cost}`,
          );
          send.disabled = no !== null;
        }
        if (!farm || i < 0) return;
        const row = element('div', 'uses two', this.block);
        // With no signal there is nothing to pass on.
        if (i !== HOME_STAR && (touch || space.checks[i]))
          button(
            'use',
            row,
            () => this.act.space({ act: 'check', star: i }),
            space.checks[i]
              ? 'Back to making probes'
              : gain > 0
                ? `Make it a relay: +${gain} signal`
                : 'Make it a relay',
          );
        if (gate !== null) button('use', row, () => this.act.space({ act: 'close', star: i }), 'Remove warp gate');
        else if (idle)
          button(
            'use',
            row,
            () => {
              if (this.act.space({ act: 'close', star: idle.star })) this.linking = i;
            },
            idle.loses > 0 ? `Move a gate here (${idle.loses} lose signal)` : 'Move a gate here',
          );
        else if (could)
          button(
            `use${this.linking === i ? ' on' : ''}`,
            row,
            () => {
              this.linking = this.linking === i ? null : i;
            },
            this.linking === i ? 'Never mind' : 'Start a warp gate',
          );
      },
    );
  }

  private ask(space: Space): void {
    const { choice } = space;
    if (!choice) return;
    this.asked = space.picks.length;
    const card = this.ui.card(choice.title, 'list');
    element('p', '', card, 'You can only have one.');
    choice.options.forEach((o, i) => {
      const b = button('item', card, () => {
        if (this.act.space({ act: 'choose', option: i === 0 ? 0 : 1 })) this.ui.close();
      });
      const words = element('div', 'words', b);
      element('b', '', words, o.name);
      element('span', '', words, o.about);
    });
  }
  /** What everything on the map means. */
  key(): void {
    const card = this.ui.card('How the stars work', 'key');
    for (const [mark, name, about] of [
      [
        'ok',
        'Green ring: has signal',
        'Home sends out a signal. It passes from farm to farm along the green lines, but fades with distance.',
      ],
      ['no', 'Orange ring: no signal', 'Too far from home. It goes astray when the number runs out.'],
      [
        'relay',
        'White tick: relay',
        'Passes the signal on at full strength, but makes no probes. It needs signal itself.',
      ],
      [
        'gate',
        'Purple line: warp gate',
        'Joins two farms, however far apart. The signal goes through, and so do strays.',
      ],
      [
        'stray',
        'Pink spikes: gone astray',
        'Takes a neighbour each time its number runs out. Send a probe to bring it back.',
      ],
    ]) {
      const row = element('div', 'row-key', card);
      element(
        'span',
        `mark ${mark}`,
        row,
        mark === 'relay' ? '\u2713' : mark === 'no' ? '6' : mark === 'stray' ? '8' : '',
      );
      const words = element('div', 'words', row);
      element('b', '', words, name);
      element('span', '', words, about);
    }
    button('main', card, () => this.ui.close(), 'Got it');
  }
  askAgain(): void {
    this.asked = -1;
  }
}
