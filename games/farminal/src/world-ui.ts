import {
  BLOCK_SQUARES,
  CREW_PRICES,
  type Farm,
  HUNGER,
  LAND_SQUARES,
  BURNS,
  DIES,
  SPREADS,
  UNITED,
  type Land,
  LANDFORM,
  LANDS,
  TERRAIN,
  TOWNS,
  type Use,
  USE,
  USES,
  type World,
  type WorldAct,
} from './sim';
import { button, element, ICON, type Ui } from './ui';

export interface WorldActions {
  world(act: WorldAct): boolean;
  play(): void;
  speed(): void;
  menu(): void;
  /** Leaves for the stars. */
  up(): void;
}
/** Millions, in the fewest characters. */
export const millions = (n: number): string =>
  n >= 1000 ? `$${(Math.floor(n / 10) / 100).toFixed(2)}bn` : `$${Math.floor(n)}m`;

const USE_ICON: Record<Use, string> = { food: ICON.harvest, feed: ICON.sack, machines: ICON.tractor };

/** The panels over the world map, in the fourth phase. The farm has its own. */
export class WorldUi {
  readonly top: HTMLElement;
  readonly dock: HTMLElement;
  picked: number | null = null;
  private readonly money: HTMLElement;
  private readonly feed: HTMLElement;
  private readonly share: HTMLElement;
  private readonly line: HTMLElement;
  private readonly block: HTMLElement;
  private readonly playing: HTMLButtonElement;
  private readonly speed: HTMLButtonElement;
  private readonly crew: HTMLButtonElement;
  private readonly shown: Record<string, string> = {};
  /** There is nothing left to do here. */
  private over = false;
  /** A choice, once it has been put to the player. */
  private asked = -1;

  constructor(
    root: HTMLElement,
    private readonly ui: Ui,
    private readonly act: WorldActions,
  ) {
    this.top = element('div', 'top world', root);
    const bar = element('div', 'bar', this.top);
    const money = element('div', 'money', bar);
    this.money = element('span', 'both', money);
    const feed = element('div', 'feed', bar);
    feed.innerHTML = ICON.sack;
    this.feed = element('span', 'both', feed);
    this.share = element('b', 'share', bar);
    const menu = button('menu', bar, () => act.menu());
    menu.setAttribute('aria-label', 'Menu');
    this.line = element('p', 'line', this.top);
    this.line.setAttribute('role', 'status');

    this.dock = element('div', 'dock world', root);
    this.block = element('div', 'block', this.dock);
    const days = element('div', 'days', this.dock);
    this.playing = button('play', days, () => act.play());
    this.speed = button('speed', days, () => act.speed());
    this.crew = button('next hire', days, () => (this.over ? act.up() : void act.world({ act: 'crew' })));
    this.top.hidden = this.dock.hidden = true;
  }

  private put(key: string, value: string, change: () => void): void {
    if (this.shown[key] === value) return;
    this.shown[key] = value;
    change();
  }
  pick(block: number | null): void {
    this.picked = block === this.picked ? null : block;
  }

  show(farm: Farm, on: boolean, playing: boolean, speed: number): void {
    const { world } = farm;
    const open = on && world !== null;
    this.put('open', String(open), () => {
      this.top.hidden = this.dock.hidden = !open;
    });
    if (!open) return;
    const more = (n: number): string => `+${n > 0 && n < 10 ? n.toFixed(1) : Math.floor(n)}<i> a month</i>`;
    const { income, made, choice } = world;
    this.put('money', `${millions(world.money)} ${more(income)}`, () => {
      this.money.innerHTML = `<b>${millions(world.money)}</b><small>${more(income)}</small>`;
    });
    this.put('feed', `${Math.floor(world.feed)} ${more(made)}`, () => {
      this.feed.innerHTML = `<b>${Math.floor(world.feed).toLocaleString('en-GB')}</b><small>${more(made)}</small>`;
      this.feed.parentElement?.setAttribute('aria-label', `Fertiliser: ${Math.floor(world.feed)}`);
    });
    const share = world.whole ? '100%' : `${Math.min(99, Math.floor((world.count / LAND_SQUARES) * 100))}%`;
    this.put('share', share, () => {
      this.share.textContent = share;
      this.share.setAttribute('aria-label', `${share} of the world farmed`);
    });
    const line = this.lineFor(world, playing);
    this.put('line', line, () => {
      this.line.textContent = line;
    });
    this.put('playing', String(playing), () => {
      this.playing.innerHTML = playing ? ICON.pause : ICON.play;
      this.playing.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    });
    this.put('pulse', String(!playing && world.working.length > 0 && !this.ui.open), () =>
      this.playing.classList.toggle('pulse', !playing && world.working.length > 0),
    );
    this.put('speed', String(speed), () => {
      this.speed.textContent = `${speed}x`;
      this.speed.setAttribute('aria-label', `Speed: ${speed} times`);
    });
    const price = CREW_PRICES[world.bought];
    const can = world.refusal({ act: 'crew' }) === null;
    this.over = world.whole;
    this.put('crew', `${price} ${can} ${world.crews} ${world.whole}`, () => {
      if (world.whole) {
        this.crew.textContent = 'Look up';
        this.crew.disabled = false;
        this.crew.classList.add('main');
        return;
      }
      this.crew.textContent = price === undefined ? `${world.crews} crews` : `Crew ${world.crews + 1}: $${price}m`;
      this.crew.disabled = !can;
      this.crew.classList.toggle('main', can);
    });
    this.showBlock(world);
    if (choice && this.asked !== world.picks.length && !this.ui.open) this.ask(world);
    if (!choice) this.asked = -1;
  }

  /** The one thing most worth knowing. */
  private lineFor(world: World, playing: boolean): string {
    if (world.whole) return 'There is nothing left to farm down here.';
    if (world.choice) return 'There is something to decide.';
    const sick = world.blight.map((n, b) => (n > 0 && !world.burning.includes(b) ? b : -1)).filter((b) => b >= 0);
    const near = sick.filter((b) => world.blight[b] <= SPREADS && world.threatens(b).length > 0);
    if (near.length > 0) {
      const months = Math.min(...near.map((b) => SPREADS + 1 - world.blight[b]));
      return `Blight spreads in ${months} ${months === 1 ? 'month' : 'months'}. Tap it to burn it out.`;
    }
    const { working } = world;
    const { spare } = world;
    if (spare > 0 && working.length === 0)
      return `${spare === 1 ? 'A crew has' : `${spare} crews have`} nothing to do. Tap land beside yours, then Send.`;
    const short = working.map((b) => (world.done[b] === 0 ? world.short(b) : null));
    if (short.includes('feed')) return 'A crew is waiting for fertiliser. Give some land over to making it.';
    if (short.includes('money')) return 'A crew is waiting for money. More land for food would help.';
    if (world.yieldOf('food') > HUNGER * 1.15) return 'Everyone is full. Extra food sells for a third.';
    if (spare > 0)
      return `${spare === 1 ? 'A spare crew is' : `${spare} spare crews are`} helping out. New land would be quicker.`;
    if (!playing) return world.month === 0 ? 'The farm is one square now. Press Play.' : 'Paused.';
    return `${world.count} of ${LAND_SQUARES} squares farmed.`;
  }

  private showBlock(world: World): void {
    const b = this.picked;
    if (b === null) {
      this.put('block', `none ${world.whole}`, () => {
        this.block.replaceChildren();
        element(
          'p',
          'quiet',
          this.block,
          world.whole ? 'It is all farm.' : 'Tap the map to choose where to go next, and what land is for.',
        );
      });
      return;
    }
    const all = BLOCK_SQUARES[b];
    const done = world.countIn(b);
    const town = world.towns[b] ? TOWNS.get(b) : undefined;
    const sent = world.list.includes(b);
    const place = world.list.indexOf(b);
    const busy = world.working.includes(b);
    const reach = world.next(b) !== null;
    const no = town ? world.refusal({ act: 'town', block: b }) : null;
    const ill = world.blight[b];
    const fire = world.burning.includes(b);
    const canBurn = world.refusal({ act: 'burn', block: b }) === null;
    const next = world.threatens(b).length;
    const key = [
      ill,
      fire,
      world.burnt[b],
      canBurn,
      next,
      world.united,
      town && world.townPrice(b),
      b,
      done,
      town?.name,
      sent,
      place,
      busy,
      reach,
      no,
      world.uses[b],
      world.rest[b],
      world.picks.join(''),
    ];
    this.put('block', key.join(), () => {
      this.block.replaceChildren();
      const of = (l: Land): number => all.filter((i) => TERRAIN[i] === l).length;
      const main = LANDS.filter((l) => of(l) > 0).sort((x, y) => of(y) - of(x));
      const head = element('div', 'head', this.block);
      const words = element('div', 'words', head);
      element('b', '', words, town ? town.name : main.map((l) => LANDFORM[l].name).join(', '));
      // Say what is special about it, if anything is.
      const odd = main.find((l) => l !== 'plain') ?? 'plain';
      const about =
        odd === 'desert'
          ? `Each desert square needs ${world.costOf('desert').feed} fertiliser.`
          : odd === 'hill' && world.costOf('hill').work === LANDFORM.plain.work
            ? 'The hills are flat now.'
            : LANDFORM[odd].about;
      const months = SPREADS + 1 - ill;
      const dies = DIES + 1 - ill;
      const state = fire
        ? `Burning. ${BURNS - world.burnt[b]} months to go.`
        : ill
          ? `Blight. ${months > 0 && next > 0 ? `Spreads to ${next} ${next === 1 ? 'neighbour' : 'neighbours'} in ${months}. ` : ''}In ${dies} months, half of this is lost.`
          : town
            ? world.united
              ? `The towns are holding out together. They will not leave while there are ${UNITED} or more.`
              : 'People live here. Buy them out, or farm all round them and they will leave.'
            : `${done} of ${all.length} farmed. ${done === all.length ? '' : sent && !busy ? (reach ? 'Waiting for a crew.' : 'Out of reach for now.') : about}`;
      element('span', '', words, state);
      if (ill) {
        const burn = button(
          fire ? '' : 'main',
          head,
          () => this.act.world({ act: 'burn', block: b }),
          fire ? 'Call back' : 'Burn it',
        );
        burn.disabled = !canBurn;
      } else if (town) {
        const price = world.townPrice(b);
        const buy = button(
          'main',
          head,
          () => this.act.world({ act: 'town', block: b }),
          price ? millions(price) : 'Take it',
        );
        buy.disabled = no !== null;
      } else if (done < all.length)
        button(sent ? '' : 'main', head, () => this.act.world({ act: 'send', block: b }), sent ? 'Call back' : 'Send');
      if (town) return;
      const row = element('div', 'uses', this.block);
      USES.forEach((use, i) => {
        const u = button('use', row, () => this.act.world({ act: 'use', block: b, use }));
        u.insertAdjacentHTML('beforeend', USE_ICON[use]);
        const text = element('span', 'words', u);
        element('b', '', text, USE[use].name);
        element('span', '', text, world.rest[b] > 0 && world.uses[b] === i ? 'Changing over.' : USE[use].about);
        u.setAttribute('aria-pressed', String(world.uses[b] === i));
      });
    });
  }

  /** One of two, for good. */
  private ask(world: World): void {
    const { choice } = world;
    if (!choice) return;
    this.asked = world.picks.length;
    const card = this.ui.card(choice.title, 'list');
    element('p', '', card, 'You can only have one.');
    choice.options.forEach((o, i) => {
      const b = button('item', card, () => {
        if (this.act.world({ act: 'choose', option: i === 0 ? 0 : 1 })) this.ui.close();
      });
      const words = element('div', 'words', b);
      element('b', '', words, o.name);
      element('span', '', words, o.about);
    });
  }
  /** After it was closed without an answer. */
  askAgain(): void {
    this.asked = -1;
  }
}
