/** Short sounds playing at once. Any more are skipped, not queued. */
export const MAX_VOICES = 10;
/** Least time between two hit sounds, in seconds. */
const HIT_GAP = 0.035;
const VOLUME = 0.5;

/** Every sound is made here with WebAudio; there are no files. Silent until the first touch, as browsers require. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private rushGain!: GainNode;
  private hissGain!: GainNode;
  private voices = 0;
  private lastHit = -1;

  constructor(private quiet: boolean) {
    // On iOS only a finger lifting counts as a gesture, so listen for that as well as for presses.
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
      window.addEventListener(type, () => this.unlock(), { passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend().catch(() => {});
      else if (!this.quiet) void this.ctx?.resume().catch(() => {});
    });
  }

  get muted(): boolean {
    return this.quiet;
  }

  set muted(on: boolean) {
    this.quiet = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0 : VOLUME, this.ctx.currentTime, 0.02);
    if (!on) this.unlock();
  }

  private unlock(): void {
    if (this.quiet) return;
    try {
      this.ctx ??= this.build();
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    } catch {
      // No audio on this device: the game is fine without it.
    }
  }

  private build(): AudioContext {
    const ctx = new AudioContext();
    const limiter = ctx.createDynamicsCompressor();
    limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = VOLUME;
    this.master.connect(limiter);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const loop = ctx.createBufferSource();
    loop.buffer = this.noise;
    loop.loop = true;
    const channel = (type: BiquadFilterType, frequency: number): GainNode => {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      loop.connect(filter).connect(gain).connect(this.master);
      return gain;
    };
    this.rushGain = channel('lowpass', 700);
    this.hissGain = channel('highpass', 4200);
    loop.start();
    return ctx;
  }

  /** Runs `play` if there is a voice free. It returns the source to wait for. */
  private voice(play: (ctx: AudioContext, t: number) => AudioScheduledSourceNode): void {
    const { ctx } = this;
    if (!ctx || this.quiet || ctx.state !== 'running' || this.voices >= MAX_VOICES) return;
    this.voices++;
    play(ctx, ctx.currentTime).addEventListener('ended', () => this.voices--);
  }

  private tone(type: OscillatorType, from: number, to: number, length: number, volume: number, delay = 0): void {
    this.voice((ctx, now) => {
      const t = now + delay;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + length);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + length);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + length);
      return osc;
    });
  }

  private burst(frequency: number, length: number, volume: number): void {
    this.voice((ctx, t) => {
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(frequency, t);
      filter.frequency.exponentialRampToValueAtTime(120, t + length);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + length);
      source.connect(filter).connect(gain).connect(this.master);
      source.start(t);
      source.stop(t + length);
      return source;
    });
  }

  /** `left` is how much of the brick remains, 0 to 1: the note climbs as it weakens. */
  hit(left: number, steel: boolean): void {
    if (!this.ctx || this.ctx.currentTime - this.lastHit < HIT_GAP) return;
    this.lastHit = this.ctx.currentTime;
    if (steel) this.tone('triangle', 1500, 1300, 0.05, 0.05);
    else this.tone('triangle', 760 - 380 * left, 520 - 280 * left, 0.08, 0.2);
  }

  smash(): void {
    this.burst(3200, 0.45, 0.8);
    this.tone('sine', 190, 50, 0.35, 0.7);
  }

  boom(): void {
    this.burst(1400, 0.8, 1);
    this.tone('sine', 120, 30, 0.7, 1);
  }

  pickup(): void {
    [660, 880, 1320].forEach((f, i) => this.tone('square', f, f, 0.12, 0.08, i * 0.06));
  }

  won(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, 0.32, 0.3, i * 0.11));
  }

  lost(): void {
    [392, 330, 262].forEach((f, i) => this.tone('triangle', f, f * 0.94, 0.34, 0.26, i * 0.17));
  }

  /** Running water and steam, each 0 to 1. Called every frame. */
  flow(rush: number, hiss: number): void {
    if (!this.ctx) return;
    this.rushGain.gain.setTargetAtTime(rush * 0.35, this.ctx.currentTime, 0.08);
    this.hissGain.gain.setTargetAtTime(hiss * 0.12, this.ctx.currentTime, 0.1);
  }
}
