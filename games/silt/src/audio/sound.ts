/** All sound is synthesised. Until `unlock` runs inside a tap, every call is a no-op. */
export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private pour: GainNode | null = null;
  private pouring = 0;

  /** Browsers only allow audio to start from a user gesture, so call this on every one. */
  unlock(): void {
    try {
      this.ctx ??= this.build();
      // iOS also parks the context after calls and app switches, in its own "interrupted" state.
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    } catch {
      // No WebAudio: play silently.
    }
  }

  private build(): AudioContext {
    const ctx = new AudioContext();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = noise;

    const source = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 3200, Q: 0.6 });
    this.pour = new GainNode(ctx, { gain: 0 });
    source.connect(band).connect(this.pour).connect(ctx.destination);
    source.start();
    return ctx;
  }

  /** Sets the hiss of falling sand, from the number of grains that fell this frame. */
  setPour(grains: number): void {
    const level = this.muted ? 0 : Math.min(1, grains / 40);
    if (!this.ctx || !this.pour) return;
    // Drains come in pulses, so rise quickly and fall away slowly to blur them together.
    this.pouring = Math.max(level, this.pouring * 0.85);
    if (this.pouring < 0.01) this.pouring = 0;
    this.pour.gain.setTargetAtTime(Math.sqrt(this.pouring) * 0.16, this.ctx.currentTime, 0.03);
  }

  /** A hollow thump with a puff of sand. Bigger blocks sound lower. */
  pop(area: number): void {
    const { ctx, noise } = this;
    if (!ctx || !noise || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const pitch = 420 / Math.sqrt(Math.max(1, area));

    const tone = new OscillatorNode(ctx, { type: 'sine', frequency: pitch });
    tone.frequency.setValueAtTime(pitch, t);
    tone.frequency.exponentialRampToValueAtTime(pitch * 2.1, t + 0.07);
    const body = new GainNode(ctx, { gain: 0 });
    body.gain.setValueAtTime(0.0001, t);
    body.gain.exponentialRampToValueAtTime(0.5, t + 0.008);
    body.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    tone.connect(body).connect(ctx.destination);
    tone.start(t);
    tone.stop(t + 0.26);

    const puff = new AudioBufferSourceNode(ctx, { buffer: noise });
    const tilt = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 1800 });
    const breath = new GainNode(ctx, { gain: 0.16 });
    breath.gain.setValueAtTime(0.16, t);
    breath.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    puff.connect(tilt).connect(breath).connect(ctx.destination);
    puff.start(t, Math.random(), 0.2);
  }
}
