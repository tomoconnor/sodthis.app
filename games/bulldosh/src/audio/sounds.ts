/** What the dozer is doing, for the sounds that never stop. Each is from 0 to 1. */
export interface Drive {
  readonly speed: number;
  readonly strain: number;
  /** How many gems are being shoved about. */
  readonly rattle: number;
}

const VOLUME = 0.5;
const SCALE = [523, 587, 659, 784, 880];

/** Every sound is synthesised; nothing is downloaded. Silent until unlock() is called from a touch. */
export class Sounds {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private engine!: { low: OscillatorNode; high: OscillatorNode; gain: GainNode; filter: BiquadFilterNode };
  private rattle!: { gain: GainNode; filter: BiquadFilterNode };
  private lastCoin = 0;
  private run = 0;

  constructor(private muted: boolean) {}

  /** Browsers only allow audio to start inside a touch or key press. Safe to call on every one. */
  unlock(): void {
    try {
      if (!this.ctx) this.build(new AudioContext());
      if (this.ctx?.state !== 'running') void this.ctx?.resume().catch(() => undefined);
    } catch {
      this.ctx = null; // No audio on this device: play on in silence.
    }
  }

  private build(ctx: AudioContext): void {
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : VOLUME;
    this.out.connect(ctx.destination);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    filter.connect(gain).connect(this.out);
    const hum = (type: OscillatorType): OscillatorNode => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 45;
      o.connect(filter);
      o.start();
      return o;
    };
    this.engine = { low: hum('sawtooth'), high: hum('square'), gain, filter };

    // Clicks at random moments, so that it sounds like many small stones and not like wind.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0, ring = 0; i < data.length; i++) {
      if (Math.random() < 260 / ctx.sampleRate) ring = 0.4 + Math.random() * 0.6;
      ring *= 0.994;
      data[i] = (Math.random() * 2 - 1) * ring;
    }
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2600;
    band.Q.value = 0.8;
    const level = ctx.createGain();
    level.gain.value = 0;
    src.connect(band).connect(level).connect(this.out);
    src.start();
    this.rattle = { gain: level, filter: band };
    this.ctx = ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx) this.out.gain.setTargetAtTime(muted ? 0 : VOLUME, this.ctx.currentTime, 0.01);
  }

  /** Call every frame, or with null while paused. */
  drive(d: Drive | null): void {
    if (!this.ctx) return;
    const at = this.ctx.currentTime;
    const { engine, rattle } = this;
    // A heavy load pulls the note down and opens it up.
    const note = d ? 42 + 34 * d.speed - 12 * d.strain : 40;
    engine.low.frequency.setTargetAtTime(note, at, 0.08);
    engine.high.frequency.setTargetAtTime(note * 1.51, at, 0.08);
    engine.filter.frequency.setTargetAtTime(d ? 170 + 260 * d.speed + 420 * d.strain : 150, at, 0.08);
    engine.gain.gain.setTargetAtTime(d ? 0.1 + 0.08 * d.speed + 0.1 * d.strain : 0, at, 0.06);
    rattle.gain.gain.setTargetAtTime(d ? 0.55 * d.rattle : 0, at, 0.05);
    rattle.filter.frequency.setTargetAtTime(d ? 2200 + 1200 * d.speed : 2200, at, 0.1);
  }

  /** Climbs a scale while gems keep going in. Rarer gems ring higher. */
  coin(type: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const gap = now - this.lastCoin;
    if (gap < 0.055) return;
    this.run = gap > 0.6 ? 0 : this.run + 1;
    this.lastCoin = now;
    const step = Math.min(14, this.run >> 1);
    const f = SCALE[step % 5] * 2 ** Math.floor(step / 5) * (1 + type * 0.12);
    this.tone('sine', f, f, 0.13, 0.13);
    this.tone('triangle', f * 2, f * 2, 0.05, 0.05);
  }

  purchase(): void {
    [392, 523, 659, 1047].forEach((f, i) => {
      this.tone('triangle', f, f, 0.26, 0.26, i * 0.07);
    });
    this.tone('sine', 150, 50, 0.35, 0.4);
  }

  gate(): void {
    this.purchase();
    this.tone('sawtooth', 90, 38, 0.8, 0.22, 0.1);
  }

  finish(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
      this.tone('triangle', f, f, 0.5, 0.3, i * 0.16);
    });
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, volume: number, delay = 0): void {
    if (this.ctx?.state !== 'running' || this.muted) return;
    const at = this.ctx.currentTime + delay;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    gain.connect(this.out);
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    osc.connect(gain);
    osc.start(at);
    osc.stop(at + length);
  }
}
