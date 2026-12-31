import { STICK_MAX, type Input } from '../sim';

/** Finger travel for full speed, in CSS pixels. */
const REACH = 54;
const DEAD = 7;

const KEYS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

/** Turns an offset in pixels into whole-number stick input. */
export function stickInput(dx: number, dy: number): Input {
  const d = Math.hypot(dx, dy);
  if (d < DEAD) return { x: 0, z: 0 };
  const push = Math.min(1, (d - DEAD) / (REACH - DEAD));
  return { x: Math.round((dx / d) * push * STICK_MAX), z: Math.round((dy / d) * push * STICK_MAX) };
}

/** A joystick that appears wherever the screen is touched and follows a finger that slides too far. */
export class Stick {
  private pointer: number | null = null;
  private ox = 0;
  private oy = 0;
  private dx = 0;
  private dy = 0;
  private readonly held = new Set<string>();
  private readonly ring = document.createElement('div');
  private readonly knob = document.createElement('i');

  constructor(surface: HTMLElement, parent: HTMLElement) {
    this.ring.className = 'stick';
    this.ring.append(this.knob);
    parent.append(this.ring);
    surface.addEventListener('pointerdown', (e) => {
      if (this.pointer !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      this.pointer = e.pointerId;
      surface.setPointerCapture(e.pointerId);
      this.ox = e.clientX;
      this.oy = e.clientY;
      this.move(e);
      this.ring.classList.add('on');
    });
    surface.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.pointer) this.move(e);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      surface.addEventListener(type, (e) => {
        if (e.pointerId === this.pointer) this.release();
      });
    }
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.code in KEYS) this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.release());
  }

  release(): void {
    this.pointer = null;
    this.dx = this.dy = 0;
    this.held.clear();
    this.ring.classList.remove('on');
  }

  private move(e: PointerEvent): void {
    this.dx = e.clientX - this.ox;
    this.dy = e.clientY - this.oy;
    const d = Math.hypot(this.dx, this.dy);
    if (d > REACH) {
      const k = REACH / d;
      this.ox = e.clientX - this.dx * k;
      this.oy = e.clientY - this.dy * k;
      this.dx *= k;
      this.dy *= k;
    }
    this.ring.style.left = `${this.ox}px`;
    this.ring.style.top = `${this.oy}px`;
    this.knob.style.transform = `translate(${this.dx}px, ${this.dy}px)`;
  }

  read(): Input {
    if (this.pointer !== null) return stickInput(this.dx, this.dy);
    let x = 0;
    let z = 0;
    for (const k of this.held) {
      x += KEYS[k][0];
      z += KEYS[k][1];
    }
    return stickInput(x * REACH, z * REACH);
  }
}
