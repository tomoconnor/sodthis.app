/** Every sound is synthesised; nothing is downloaded. Silent until unlock() is called from a touch. */
export class Sounds {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly lastPlayed = new Map<string, number>();

  constructor(private muted: boolean) {}

  /** Browsers only allow audio to start inside a user gesture. Safe to call on every touch. */
  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.gain.value = this.muted ? 0 : 0.5;
        this.out.connect(this.ctx.destination);
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.4, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null; // No audio on this device: play on in silence.
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.01);
  }

  fire(): void {
    this.tone('fire', 0.09, 'triangle', 210, 70, 0.09, 0.25);
  }

  gate(multiplier: number): void {
    const f = 380 + 90 * Math.log2(multiplier);
    this.tone(`gate${multiplier}`, 0.12, 'sine', f, f * 1.5, 0.16, 0.22);
  }

  hit(): void {
    this.hiss('hit', 0.06, 900, 0.07, 0.16);
  }

  snip(): void {
    this.hiss('snip', 0.09, 3200, 0.05, 0.12);
  }

  breach(): void {
    this.tone('breach', 0.15, 'sawtooth', 140, 60, 0.3, 0.3);
  }

  end(won: boolean): void {
    (won ? [392, 494, 587, 784] : [330, 277, 220, 165]).forEach((f, i) => {
      this.tone(`end${i}`, 0, 'triangle', f, f, 0.35, 0.35, i * 0.14);
    });
  }

  /** At most one of each sound per `gap` seconds, however busy the field is. */
  private ready(name: string, gap: number): boolean {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    if (gap > 0 && now - (this.lastPlayed.get(name) ?? -1) < gap) return false;
    this.lastPlayed.set(name, now);
    return true;
  }

  private envelope(length: number, volume: number, delay: number): { gain: GainNode; at: number } {
    const at = this.ctx!.currentTime + delay;
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    gain.connect(this.out!);
    return { gain, at };
  }

  private tone(
    name: string,
    gap: number,
    type: OscillatorType,
    from: number,
    to: number,
    length: number,
    volume: number,
    delay = 0,
  ): void {
    if (!this.ready(name, gap)) return;
    const { gain, at } = this.envelope(length, volume, delay);
    const osc = this.ctx!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    osc.connect(gain);
    osc.start(at);
    osc.stop(at + length);
  }

  private hiss(name: string, gap: number, frequency: number, length: number, volume: number): void {
    if (!this.ready(name, gap)) return;
    const { gain, at } = this.envelope(length, volume, 0);
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    const band = this.ctx!.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = frequency;
    src.connect(band).connect(gain);
    src.start(at, Math.random() * 0.3, length);
  }
}
