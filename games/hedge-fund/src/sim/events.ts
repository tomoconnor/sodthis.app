export const enum EventType {
  Fire,
  Gate,
  Hit,
  HedgeHit,
  HedgeBreak,
  Breach,
}

/** What happened during the last tick, for effects only. Never read by the sim. */
export class EventBuffer {
  static readonly CAPACITY = 512;
  count = 0;
  readonly type = new Uint8Array(EventBuffer.CAPACITY);
  readonly x = new Float32Array(EventBuffer.CAPACITY);
  readonly y = new Float32Array(EventBuffer.CAPACITY);
  /** Gate: index. Hit and breach: strength lost. Hedge: cell. */
  readonly a = new Float64Array(EventBuffer.CAPACITY);
  /** Gate: soldiers gained. */
  readonly b = new Float64Array(EventBuffer.CAPACITY);

  /** Overflow is dropped: it only costs a visual effect. */
  push(type: EventType, x: number, y: number, a = 0, b = 0): void {
    if (this.count >= EventBuffer.CAPACITY) return;
    const i = this.count++;
    this.type[i] = type;
    this.x[i] = x;
    this.y[i] = y;
    this.a[i] = a;
    this.b[i] = b;
  }
}
