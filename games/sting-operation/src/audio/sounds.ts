import type { Happening } from '../sim';

const VOLUME = 0.5;

/** Every sound is synthesised; nothing is downloaded. Silent until unlock() is called from a touch. */
export class Sounds {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private hiss!: AudioBuffer;
  private buzz!: { notes: OscillatorNode[]; gain: GainNode; filter: BiquadFilterNode };
  private readonly last = new Map<string, number>();
  private run = 0;
  /** Set when a touch failed to bring the sound back, or its clock has stopped. */
  private stuck = false;
  private clock = { sound: -1, real: 0 };
  private nextBuzz = 0;

  constructor(private muted: boolean) {}

  /**
   * Browsers only allow audio to start inside a touch or key press. Call it on every one, when the finger lifts.
   * Phones cut the sound off for calls, locking and switching apps, and do not always let it start again: so if one
   * touch does not bring it back, the next starts afresh.
   */
  unlock(): void {
    try {
      const real = performance.now();
      const { ctx } = this;
      if (ctx) {
        const waited = real - this.clock.real > 400;
        // Some phones say it is running when nothing is coming out: then its clock does not move.
        const frozen = ctx.state === 'running' && waited && ctx.currentTime === this.clock.sound;
        if (frozen || (this.stuck && waited && ctx.state !== 'running')) {
          void ctx.close().catch(() => undefined);
          this.ctx = null;
          this.last.clear();
        }
      }
      if (!this.ctx) this.build(new AudioContext());
      this.stuck = this.ctx?.state !== 'running';
      if (this.stuck) void this.ctx?.resume().catch(() => undefined);
      this.clock = { sound: this.ctx?.currentTime ?? -1, real };
    } catch {
      this.ctx = null; // No audio on this device: play on in silence.
    }
  }

  private build(ctx: AudioContext): void {
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : VOLUME;
    this.out.connect(ctx.destination);
    this.hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(this.out);
    // Three wings slightly out of tune with each other.
    const notes = [171, 178, 263].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(filter);
      o.start();
      return o;
    });
    this.buzz = { notes, gain, filter };
    this.ctx = ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.out.gain.setTargetAtTime(muted ? 0 : VOLUME, this.ctx.currentTime, 0.01);
  }

  /** How many wasps are about, and how many have cake. Call every frame, with 0 while paused. */
  swarm(count: number, carrying: number): void {
    const real = performance.now();
    // Every change is remembered until it is over, so do not make 60 of them a second.
    if (!this.ctx || (real < this.nextBuzz && count > 0)) return;
    this.nextBuzz = real + 90;
    const at = this.ctx.currentTime;
    this.buzz.gain.gain.setTargetAtTime(count === 0 ? 0 : 0.03 + 0.09 * Math.min(1, count / 24), at, 0.15);
    // Wasps with cake are smug about it.
    const lift = 1 + 0.12 * Math.min(1, carrying / 3) + 0.03 * Math.sin(at * 5);
    [171, 178, 263].forEach((f, i) => this.buzz.notes[i].frequency.setTargetAtTime(f * lift, at, 0.1));
    this.buzz.filter.frequency.setTargetAtTime(420 + 20 * Math.min(20, count), at, 0.2);
  }

  happen(h: Happening): void {
    switch (h.is) {
      case 'shot':
        if (!this.ready(h.item, 0.05)) break;
        if (h.item === 'shotgun') {
          this.puff(700, 0.2, 0.5);
          this.tone('square', 150, 45, 0.12, 0.12);
        } else if (h.item === 'spud') {
          this.tone('sine', 170, 50, 0.22, 0.45);
          this.puff(420, 0.16, 0.3);
        } else if (h.item === 'toaster') {
          this.tone('square', 240, 620, 0.08, 0.1);
          this.puff(1800, 0.06, 0.2);
        } else if (h.item === 'pin') {
          this.tone('sine', 95, 60, 0.7, 0.4);
          this.puff(260, 0.6, 0.35);
        } else this.tone('triangle', 620 + Math.random() * 90, 210, 0.07, 0.1);
        break;
      case 'spray':
        if (this.ready('spray', 0.1)) this.puff(5200, 0.18, 0.2);
        break;
      case 'dodged':
        if (this.ready('dodged', 0.08)) this.tone('sine', 900, 1500, 0.06, 0.05);
        break;
      case 'burst':
        if (!this.ready('burst', 0.05)) break;
        this.puff(380, 0.2, 0.5);
        this.tone('sine', 120, 45, 0.18, 0.35);
        break;
      case 'zap':
        if (!this.ready('zap', 0.09)) break;
        this.tone('sawtooth', 1900, 700, 0.05, 0.06);
        this.puff(4200, 0.05, 0.2);
        break;
      case 'pop':
        if (this.ready('pop', 0.03)) this.tone('sine', 300, 1300, 0.07, 0.35);
        break;
      case 'ping':
        this.tone('sine', 2093, 2093, 1.1, 0.24);
        break;
      case 'boil':
        if (this.ready('boil', 0.3)) this.puff(3000, 0.7, 0.14);
        break;
      case 'whistle':
        this.tone('sine', 1500, 2500, 0.75, 0.16);
        this.tone('sine', 1540, 2560, 0.75, 0.1);
        break;
      case 'strain':
        [0, 0.22, 0.44].forEach((d) => this.tone('square', 196, 196, 0.13, 0.1, d));
        break;
      case 'tripped':
        this.puff(900, 0.12, 0.5);
        this.tone('sawtooth', 420, 28, 0.9, 0.2);
        break;
      case 'fused':
        this.puff(1500, 0.05, 0.45);
        break;
      case 'powered':
        this.tone('sawtooth', 60, 240, 0.45, 0.13);
        this.tone('triangle', 784, 784, 0.25, 0.18, 0.35);
        break;
      case 'upgraded':
        [523, 659, 988].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.2, i * 0.06));
        break;
      case 'swing':
        if (this.ready('swing', 0.08)) this.puff(900, 0.12, 0.12);
        break;
      case 'hit':
        if (this.ready('hit', 0.05)) this.puff(2400, 0.05, 0.12);
        break;
      case 'death':
        if (!this.ready('death', 0.05)) break;
        if (h.trapped) this.tone('sine', 260, 520, 0.16, 0.24);
        else {
          this.puff(1300, 0.09, 0.28);
          this.tone('square', 330, 70, 0.14, 0.07);
        }
        this.coin();
        break;
      case 'placed':
        this.tone('sine', 190, 80, 0.14, 0.4);
        this.tone('triangle', 523, 523, 0.12, 0.12, 0.05);
        break;
      case 'emptied':
        this.tone('sine', 200, 640, 0.2, 0.3);
        break;
      case 'grabbed':
        this.tone('triangle', 740, 880, 0.1, 0.22);
        this.tone('triangle', 740, 880, 0.1, 0.22, 0.12);
        break;
      case 'dropped':
        this.tone('sine', 520, 150, 0.2, 0.3);
        break;
      case 'rescued':
        [659, 880, 1175].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.2, i * 0.05));
        break;
      case 'stolen':
        [392, 330, 247].forEach((f, i) => this.tone('sawtooth', f, f * 0.97, 0.22, 0.1, i * 0.13));
        break;
      case 'told':
        [988, 988, 1319].forEach((f, i) => this.tone('square', f, f, 0.07, 0.06, i * 0.1));
        break;
      case 'cleared':
        [392, 523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.26, 0.24, i * 0.08));
        break;
      case 'won':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone('triangle', f, f, 0.5, 0.28, i * 0.15));
        break;
      case 'lost':
        [330, 311, 294, 220].forEach((f, i) => this.tone('sawtooth', f, f * 0.96, 0.5, 0.12, i * 0.26));
        break;
    }
  }

  /** Kills close together climb a scale. */
  private coin(): void {
    const now = this.ctx?.currentTime ?? 0;
    this.run = now - (this.last.get('coin') ?? 0) > 0.9 ? 0 : Math.min(9, this.run + 1);
    this.last.set('coin', now);
    const f = [523, 587, 659, 784, 880][this.run % 5] * (this.run > 4 ? 2 : 1);
    this.tone('sine', f, f, 0.14, 0.12, 0.04);
  }

  /** Stops one kind of sound from piling up on itself. */
  private ready(name: string, gap: number): boolean {
    const now = this.ctx?.currentTime ?? 0;
    if (now - (this.last.get(name) ?? -1) < gap) return false;
    this.last.set(name, now);
    return true;
  }

  private envelope(length: number, volume: number, delay: number): { gain: GainNode; at: number } | null {
    if (this.ctx?.state !== 'running' || this.muted) return null;
    const at = this.ctx.currentTime + delay;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    gain.connect(this.out);
    return { gain, at };
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, volume: number, delay = 0): void {
    const e = this.envelope(length, volume, delay);
    if (!e || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, e.at);
    osc.frequency.exponentialRampToValueAtTime(to, e.at + length);
    osc.connect(e.gain);
    osc.start(e.at);
    osc.stop(e.at + length);
    osc.onended = () => e.gain.disconnect();
  }

  /** A short burst of filtered noise. */
  private puff(pitch: number, length: number, volume: number): void {
    const e = this.envelope(length, volume, 0);
    if (!e || !this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.hiss;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = pitch;
    src.connect(band).connect(e.gain);
    src.start(e.at, Math.random() * 0.8, length);
    src.onended = () => e.gain.disconnect();
  }
}
