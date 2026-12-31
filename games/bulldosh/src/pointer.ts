const EDGE = 46;

/** A small arrow at the edge of the screen, pointing at something beyond it. */
export class Pointer {
  private readonly root = document.createElement('div');
  private readonly arrow = document.createElement('i');

  constructor(parent: HTMLElement, name: string, text: string) {
    this.root.className = `pointer ${name}`;
    this.root.hidden = true;
    const label = document.createElement('span');
    label.textContent = text;
    this.root.append(this.arrow, label);
    parent.append(this.root);
  }

  /** `at` is in pixels, or null for nothing to point at. */
  show(at: { x: number; y: number; seen: boolean } | null, w: number, h: number): void {
    this.root.hidden = !at || at.seen;
    if (!at || at.seen) return;
    const dx = at.x - w / 2;
    const dy = at.y - h / 2;
    // Stay clear of the money and the menu button at the top.
    const k = Math.min((w / 2 - EDGE) / Math.abs(dx || 1), (h / 2 - EDGE - (dy < 0 ? 50 : 0)) / Math.abs(dy || 1));
    this.root.style.transform = `translate(${w / 2 + dx * k}px, ${h / 2 + dy * k}px) translate(-50%, -50%)`;
    this.arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  }
}
