import type { SpaceNews, WorldNews, Happening } from '../sim';

const VOLUME = 0.5;
/** A cheerful scale, for picking crops quickly. */
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];

/** Every sound is synthesised; nothing is downloaded. Silent until unlock() is called from a touch. */
export class Sounds {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private hiss!: AudioBuffer;
  private rain!: GainNode;
  private readonly last = new Map<string, number>();
  private run = 0;
  /** Set when a touch failed to bring the sound back, or its clock has stopped. */
  private stuck = false;
  private clock = { sound: -1, real: 0 };
  private falling = false;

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

    this.rain = ctx.createGain();
    this.rain.gain.value = 0;
    this.rain.connect(this.out);
    // Two long loops, a low wash and a lighter patter, each swelling at its own pace. Their lengths
    // only line up again after about 13 minutes, which hides the repeats.
    this.shower(ctx, 7.1, 1300, 0.8, 0.043);
    this.shower(ctx, 11.3, 3200, 0.45, 0.071);
    this.falling = false;
    this.ctx = ctx;
  }

  /** One layer of rain: `seconds` of noise, softened above `tone`, swelling `pace` times a second. */
  private shower(ctx: AudioContext, seconds: number, tone: number, volume: number, pace: number): void {
    const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = tone;
    const level = ctx.createGain();
    level.gain.value = volume;
    const swell = ctx.createOscillator();
    swell.frequency.value = pace;
    const depth = ctx.createGain();
    depth.gain.value = volume * 0.25;
    swell.connect(depth).connect(level.gain);
    source.connect(soft).connect(level).connect(this.rain);
    source.start();
    swell.start();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.out.gain.setTargetAtTime(muted ? 0 : VOLUME, this.ctx.currentTime, 0.01);
  }

  /** Rain, for as long as it rains. Call every frame. */
  air(raining: boolean): void {
    if (!this.ctx || raining === this.falling) return;
    this.falling = raining;
    this.rain.gain.setTargetAtTime(raining ? 0.09 : 0, this.ctx.currentTime, 0.5);
  }

  happen(h: Happening): void {
    switch (h.is) {
      case 'tilled':
        if (this.ready('till', 0.04)) this.puff(420 + Math.random() * 160, 0.09, 0.4);
        break;
      case 'planted':
        if (this.ready('plant', 0.04)) this.tone('sine', 330 + Math.random() * 60, 620, 0.07, h.hand < 0 ? 0.26 : 0.07);
        break;
      case 'watered':
        if (this.ready('water', 0.05)) {
          this.puff(2600, 0.12, 0.13);
          this.tone('sine', 900 + Math.random() * 500, 1700, 0.05, 0.06);
        }
        break;
      case 'harvested':
        if (this.ready('pick', 0.035)) this.pluck(h.hand < 0 ? 0.24 : 0.07);
        break;
      case 'cleared':
        this.puff(600, 0.16, 0.45);
        this.tone('sine', 160, 60, 0.16, 0.3);
        break;
      case 'built':
        [0, 0.09, 0.18].forEach((d) => this.tone('sine', 230, 110, 0.09, 0.36, d));
        this.tone('triangle', 659, 659, 0.16, 0.12, 0.24);
        break;
      case 'undone':
        this.tone('triangle', 520, 330, 0.14, 0.2);
        break;
      case 'sold':
        if (!this.ready('sold', 0.1)) break;
        this.tone('square', 1319, 1319, 0.05, 0.05);
        this.tone('triangle', 1760, 1760, 0.22, 0.16, 0.06);
        break;
      case 'bought':
        if (h.animal === 'hens') [0, 0.12, 0.2].forEach((d) => this.tone('triangle', 900, 620, 0.07, 0.14, d));
        else {
          const f = { sheep: 420, cows: 170, pigs: 250 }[h.animal];
          this.tone('sawtooth', f, f * 0.8, h.animal === 'cows' ? 0.6 : 0.3, 0.09);
          this.tone('triangle', f * 1.01, f * 0.8, h.animal === 'cows' ? 0.6 : 0.3, 0.16);
        }
        break;
      case 'filled':
        [784, 988, 1175].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.18, i * 0.08));
        break;
      case 'learnt':
        [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.2, i * 0.07));
        break;
      case 'dawn':
        [392, 494, 587].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.1, 0.12 + i * 0.09));
        break;
      case 'storm':
        this.puff(120, 1.6, 1.2);
        this.tone('sine', 70, 34, 1.4, 0.5, 0.1);
        break;
      case 'frost':
        [2093, 1760, 1397, 1175].forEach((f, i) => this.tone('sine', f, f, 0.5, 0.1, i * 0.12));
        break;
      case 'gran':
        [440, 554, 659, 554].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.18, i * 0.14));
        break;
      case 'lesson':
        [659, 880].forEach((f, i) => this.tone('triangle', f, f, 0.22, 0.2, 0.1 + i * 0.1));
        break;
      case 'land':
        [0, 0.12].forEach((d) => this.tone('sine', 150, 80, 0.12, 0.4, d));
        [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.18, 0.26 + i * 0.1));
        break;
      case 'drone':
        this.tone('sawtooth', 90, 260, 0.5, 0.07);
        this.tone('triangle', 180, 520, 0.5, 0.14);
        break;
      case 'moved':
        [392, 523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.5, 0.22, i * 0.12));
        break;
    }
  }

  /** News from the world map. `share` is how much of it is farmed: everything sinks as it fills. */
  world(n: WorldNews, share: number): void {
    const low = 1 - share * 0.4;
    const chord = (notes: number[], each: number, length = 0.3): void =>
      notes.forEach((f, i) => this.tone('triangle', f * low, f * low, length, 0.17, i * each));
    if (n.is === 'square') {
      if (this.ready('square', 0.09)) this.tone('sine', 260 * low, 170 * low, 0.08, 0.16);
    } else if (n.is === 'blight') {
      if (this.ready('blight', 0.3))
        [196, 185, 147].forEach((f, i) => this.tone('sawtooth', f, f * 0.97, 0.4, 0.08, i * 0.14));
    } else if (n.is === 'burnt') this.puff(700, 0.8, 0.5);
    else if (n.is === 'over') chord([220, 175], 0.2, 0.6);
    else if (n.is === 'spared') chord([523, 784], 0.12);
    else if (n.is === 'union') chord([330, 330, 311], 0.18, 0.4);
    else if (n.is === 'block') chord([392, 523, 659], 0.08);
    else if (n.is === 'crew') {
      this.tone('sawtooth', 60, 110, 0.7, 0.08);
      chord([523, 659], 0.1);
    } else if (n.is === 'town') chord([659, 523, 440, 330], 0.16, 0.6);
    else if (n.is === 'choice') chord([330, 392, 494], 0.12, 0.7);
    else chord([262, 330, 392, 523, 659, 784], 0.22, 1.6);
  }

  /** News from the stars: thin and far off, with nothing low under it. */
  space(n: SpaceNews): void {
    const ping = (notes: number[], each: number, length = 0.6): void =>
      notes.forEach((f, i) => this.tone('sine', f, f, length, 0.13, i * each));
    if (n.is === 'sent') {
      if (this.ready('sent', 0.12)) this.tone('sine', 300, 1100, 0.5, 0.09);
    } else if (n.is === 'farm') ping(n.back ? [494, 659, 988] : [659, 988, 1319], 0.09);
    else if (n.is === 'doubt') {
      if (this.ready('doubt', 0.5)) ping([740, 698], 0.16);
    } else if (n.is === 'stray' || n.is === 'slip') {
      if (this.ready('stray', 0.3))
        [311, 294, 208].forEach((f, i) => this.tone('sawtooth', f, f * 0.94, 0.45, 0.06, i * 0.13));
    } else if (n.is === 'gate') ping([523, 784, 1175, 1568], 0.12, 0.9);
    else if (n.is === 'choice') ping([440, 659, 587], 0.16, 0.8);
    else ping([392, 523, 659, 784, 1047, 1319], 0.26, 2);
  }
  /** The last field, which sounds like the first one. */
  lastField(what: 'till' | 'sow' | 'grow' | 'ripe' | 'pick'): void {
    if (what === 'till') {
      if (this.ready('till', 0.07)) this.puff(420, 0.09, 0.35);
    } else if (what === 'sow') this.tone('sine', 330, 160, 0.2, 0.4);
    else if (what === 'grow') this.pluck(0.2);
    else if (what === 'ripe')
      [262, 330, 392, 523, 659].forEach((f, i) => this.tone('triangle', f, f, 1.8, 0.16, i * 0.16));
    else
      for (let i = 0; i < 24; i++)
        this.tone('triangle', SCALE[(i * 3) % SCALE.length], SCALE[(i * 3) % SCALE.length], 0.2, 0.12, i * 0.19);
  }

  /** One slow chord for each page of the ending. */
  ending(step: number): void {
    const root = [262, 220, 175, 196][step % 4];
    [1, 1.5, 2, 2.5, 3].forEach((k, i) =>
      this.tone(i < 2 ? 'sine' : 'triangle', root * k, root * k, 4.2, i < 2 ? 0.16 : 0.07, i * 0.28),
    );
  }

  /** The wind, and one long falling chord, on the way up. */
  soar(): void {
    this.puff(320, 1, 0.5);
    [523, 392, 330, 262, 196].forEach((f, i) => this.tone('sine', f, f * 0.98, 2.6, 0.14, i * 1.35));
  }

  /** Crops picked close together climb a scale. */
  private pluck(volume: number): void {
    const now = this.ctx?.currentTime ?? 0;
    this.run = now - (this.last.get('run') ?? 0) > 0.7 ? 0 : (this.run + 1) % (2 * SCALE.length - 2);
    this.last.set('run', now);
    const f = SCALE[this.run < SCALE.length ? this.run : 2 * SCALE.length - 2 - this.run];
    this.tone('triangle', f, f, 0.16, volume);
    this.puff(1500, 0.04, volume * 0.6);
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
