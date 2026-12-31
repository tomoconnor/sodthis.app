import type { LastField } from './render/stars';
import { button, element } from './ui';

/** Seconds the seed takes to fill the dark and ripen, and to be picked. */
const GROWS = 13;
const PICKS = 5;
/** Once this much is tilled, the rest goes by itself. */
const ENOUGH = 0.86;

type Step = 'words' | 'till' | 'sow' | 'grow' | 'choose' | 'pick';

/** The seventh phase: one last field, tilled and sown by hand. It is only shown, apart from the choice at the end. */
export class Last {
  field: LastField | null = null;
  private box: HTMLElement | null = null;
  private step: Step = 'words';
  private clock = 0;
  private line = 0;
  private done: (leave: boolean) => void = () => {};

  constructor(
    private readonly root: HTMLElement,
    private readonly sound: (what: 'till' | 'sow' | 'grow' | 'ripe' | 'pick') => void,
  ) {}

  get on(): boolean {
    return this.box !== null;
  }
  /** `done` is called once everything has been picked, or everything but one. */
  start(width: number, height: number, done: (leave: boolean) => void): void {
    this.stop();
    this.done = done;
    this.root.classList.add('is-ending');
    this.box = element('div', 'last-field', this.root);
    this.field = this.blank(width, height);
    this.line = 0;
    this.go('words');
  }
  private blank(width: number, height: number): LastField {
    const size = Math.max(26, Math.min(width, height) / 13);
    const [across, down] = [Math.ceil(width / size), Math.ceil(height / size)];
    const tilled = new Uint8Array(across * down);
    return { size, across, down, tilled, seed: -1, grown: 0, picking: -1, leave: false };
  }
  /** The screen has changed shape. What was done stays done. */
  resize(width: number, height: number): void {
    const was = this.field;
    if (!was) return;
    const next = this.blank(width, height);
    if (next.across === was.across && next.down === was.down) return;
    if (this.step !== 'words' && this.step !== 'till') next.tilled.fill(1);
    const [x, y] = [(was.seed % was.across) / was.across, Math.floor(was.seed / was.across) / was.down];
    if (was.seed >= 0) next.seed = Math.floor(y * next.down) * next.across + Math.floor(x * next.across);
    this.field = { ...next, grown: was.grown, picking: was.picking, leave: was.leave };
  }

  private say(text: string): HTMLElement {
    this.box?.replaceChildren();
    const p = element('p', 'line', this.box!, text);
    p.setAttribute('role', 'status');
    return p;
  }
  private go(step: Step): void {
    this.step = step;
    this.clock = 0;
    if (step === 'words') this.say(['Everything is farm now.', 'Except the dark in between.'][this.line]);
    if (step === 'till') this.say('Drag across it to till it.');
    if (step === 'sow') this.say('You have one seed left. Tap to sow it.');
    if (step === 'grow') this.say('It is wheat.');
    if (step === 'choose') {
      this.sound('ripe');
      this.say('It is ready. There is nobody left to sell it to.');
      const row = element('div', 'last', this.box!);
      for (const [text, leave] of [
        ['Pick all of it', false],
        ['Leave one', true],
      ] as const)
        button('main', row, () => this.pick(leave), text);
    }
  }
  private pick(leave: boolean): void {
    if (!this.field || this.step !== 'choose') return;
    this.field.leave = leave;
    this.field.picking = 0;
    this.box?.replaceChildren();
    this.go('pick');
    this.sound('pick');
  }

  /** A finger at a point on the screen, from where it was before. */
  touch(x: number, y: number, fromX: number, fromY: number): void {
    const f = this.field;
    if (!f) return;
    if (this.step === 'till') {
      const steps = Math.max(1, Math.ceil(Math.hypot(x - fromX, y - fromY) / (f.size / 2)));
      let fresh = false;
      for (let n = 0; n <= steps; n++) {
        const i = ((fromX + ((x - fromX) * n) / steps) / f.size) | 0;
        const j = ((fromY + ((y - fromY) * n) / steps) / f.size) | 0;
        // Three wide: it is a big field.
        for (let b = j - 1; b <= j + 1; b++)
          for (let a = i - 1; a <= i + 1; a++)
            if (a >= 0 && b >= 0 && a < f.across && b < f.down && !f.tilled[b * f.across + a]) {
              f.tilled[b * f.across + a] = 1;
              fresh = true;
            }
      }
      if (fresh) this.sound('till');
      if (f.tilled.reduce((n, t) => n + t, 0) >= f.tilled.length * ENOUGH) {
        f.tilled.fill(1);
        this.go('sow');
      }
    }
  }
  /** A finger lifted without moving. */
  tap(x: number, y: number): void {
    const f = this.field;
    if (!f || this.step !== 'sow' || this.clock < 0.4) return;
    f.seed = Math.min(f.down - 1, Math.floor(y / f.size)) * f.across + Math.min(f.across - 1, Math.floor(x / f.size));
    this.sound('sow');
    this.go('grow');
  }

  tick(dt: number): void {
    const f = this.field;
    if (!this.box || !f) return;
    const was = this.clock;
    this.clock += dt;
    if (this.step === 'words' && this.clock > 3.4) {
      this.line++;
      this.go(this.line < 2 ? 'words' : 'till');
    } else if (this.step === 'grow') {
      f.grown += dt;
      if (Math.floor(was / 1.5) !== Math.floor(this.clock / 1.5)) this.sound('grow');
      if (was < 5 && this.clock >= 5) this.say('It was always going to be wheat.');
      if (this.clock > GROWS) this.go('choose');
    } else if (this.step === 'choose') f.grown += dt;
    else if (this.step === 'pick') {
      f.picking += dt;
      if (this.clock > PICKS) {
        this.box.remove();
        this.box = null;
        this.done(f.leave);
      }
    }
  }
  /** Puts everything back as it was. */
  stop(): void {
    this.box?.remove();
    this.box = null;
    this.field = null;
    this.root.classList.remove('is-ending');
  }
}
