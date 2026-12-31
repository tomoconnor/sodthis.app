import type { Corner, PassDir } from './types';

/** What a cell looks like to a ball. */
export type Shape = 'empty' | 'full' | PassDir | Corner;

/**
 * A straight face with its outward normal. Runs of flush bricks share one edge.
 * `cell` is the row (horizontal faces) or column (vertical) of the bricks behind it.
 */
export interface Edge {
  readonly kind: 'h' | 'v' | 'diagonal';
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly nx: number;
  readonly ny: number;
  readonly cell: number;
}

/** A corner that sticks out, and the cell it belongs to. */
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly cellX: number;
  readonly cellY: number;
}

export interface Contact {
  nx: number;
  ny: number;
  diagonal: boolean;
  /** The brick cell touched; off the board for the board's own walls. */
  cellX: number;
  cellY: number;
}

const EMPTY_ARC = 4;
/** Contacts this close together in time (in ticks) count as simultaneous. */
const TIE = 1e-9;
const D = Math.SQRT1_2;

const covers = (s: Shape, side: 'n' | 's' | 'e' | 'w'): boolean =>
  s === 'full' || ((s === 'nw' || s === 'ne' || s === 'sw' || s === 'se') && s.includes(side));

/**
 * Eighths of the turn around a vertex, clockwise from east. Each of the four
 * cells there owns two; a deflector may fill both, one or neither.
 */
const QUADRANTS: readonly { dx: number; dy: number; own: Corner; first: Corner; second: Corner }[] = [
  { dx: 0, dy: 0, own: 'nw', first: 'ne', second: 'sw' },
  { dx: -1, dy: 0, own: 'ne', first: 'se', second: 'nw' },
  { dx: -1, dy: -1, own: 'se', first: 'sw', second: 'ne' },
  { dx: 0, dy: -1, own: 'sw', first: 'nw', second: 'se' },
];

/** The collision outline of a board. Rebuilt whenever a brick breaks. */
export class Geometry {
  readonly edges: Edge[] = [];
  readonly points: Point[] = [];
  /** Contacts found by the last `sweep`, all at the same instant. */
  readonly contacts: Contact[] = [];

  private readonly edgesAt: Edge[][] = [];
  private readonly pointsAt: Point[][] = [];

  constructor(
    readonly cols: number,
    readonly rows: number,
    private readonly shapeAt: (x: number, y: number) => Shape,
  ) {
    for (let i = 0; i < cols * rows; i++) {
      this.edgesAt.push([]);
      this.pointsAt.push([]);
    }
    this.buildFaces();
    this.buildPoints();
  }

  /** The sides and ceiling are solid; below the board is open. */
  private shape(x: number, y: number): Shape {
    if (x < 0 || x >= this.cols || y < 0) return 'full';
    return y >= this.rows ? 'empty' : this.shapeAt(x, y);
  }

  private addEdge(e: Edge): void {
    this.edges.push(e);
    const x1 = Math.min(this.cols - 1, Math.max(e.x0, e.x1));
    const y1 = Math.min(this.rows - 1, Math.max(e.y0, e.y1));
    for (let y = Math.max(0, Math.min(e.y0, e.y1) - 1); y <= y1; y++) {
      for (let x = Math.max(0, Math.min(e.x0, e.x1) - 1); x <= x1; x++) this.edgesAt[y * this.cols + x].push(e);
    }
  }

  private buildFaces(): void {
    const { cols, rows } = this;
    /** Joins neighbouring exposed faces along a line into single edges. */
    const runs = (length: number, exposed: (i: number) => boolean, add: (from: number, to: number) => void) => {
      let start = -1;
      for (let i = 0; i <= length; i++) {
        const on = i < length && exposed(i);
        if (on && start < 0) start = i;
        if (!on && start >= 0) {
          add(start, i);
          start = -1;
        }
      }
    };
    const solid = (
      x: number,
      y: number,
      side: 'n' | 's' | 'e' | 'w',
      other: 'n' | 's' | 'e' | 'w',
      dx: number,
      dy: number,
    ) => covers(this.shape(x, y), side) && !covers(this.shape(x + dx, y + dy), other);

    for (let y = -1; y < rows; y++) {
      if (y >= 0) {
        runs(
          cols,
          (x) => solid(x, y, 'n', 's', 0, -1),
          (a, b) => this.addEdge({ kind: 'h', x0: a, y0: y, x1: b, y1: y, nx: 0, ny: -1, cell: y }),
        );
      }
      runs(
        cols,
        (x) => solid(x, y, 's', 'n', 0, 1),
        (a, b) => this.addEdge({ kind: 'h', x0: a, y0: y + 1, x1: b, y1: y + 1, nx: 0, ny: 1, cell: y }),
      );
      runs(
        cols,
        (x) => this.shape(x, y) === 'up',
        (a, b) => this.addEdge({ kind: 'h', x0: a, y0: y, x1: b, y1: y, nx: 0, ny: -1, cell: y }),
      );
      runs(
        cols,
        (x) => this.shape(x, y) === 'down',
        (a, b) => this.addEdge({ kind: 'h', x0: a, y0: y + 1, x1: b, y1: y + 1, nx: 0, ny: 1, cell: y }),
      );
    }
    // One extra row, so the side walls still hold a ball that is half off the bottom.
    for (let x = -1; x <= cols; x++) {
      if (x >= 0) {
        runs(
          rows + 1,
          (y) => solid(x, y, 'w', 'e', -1, 0),
          (a, b) => this.addEdge({ kind: 'v', x0: x, y0: a, x1: x, y1: b, nx: -1, ny: 0, cell: x }),
        );
      }
      if (x < cols) {
        runs(
          rows + 1,
          (y) => solid(x, y, 'e', 'w', 1, 0),
          (a, b) => this.addEdge({ kind: 'v', x0: x + 1, y0: a, x1: x + 1, y1: b, nx: 1, ny: 0, cell: x }),
        );
      }
      runs(
        rows,
        (y) => this.shape(x, y) === 'left',
        (a, b) => this.addEdge({ kind: 'v', x0: x, y0: a, x1: x, y1: b, nx: -1, ny: 0, cell: x }),
      );
      runs(
        rows,
        (y) => this.shape(x, y) === 'right',
        (a, b) => this.addEdge({ kind: 'v', x0: x + 1, y0: a, x1: x + 1, y1: b, nx: 1, ny: 0, cell: x }),
      );
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const s = this.shapeAt(x, y);
        const e = { kind: 'diagonal', x0: x, x1: x + 1, cell: x } as const;
        if (s === 'sw') this.addEdge({ ...e, y0: y, y1: y + 1, nx: D, ny: -D });
        if (s === 'ne') this.addEdge({ ...e, y0: y, y1: y + 1, nx: -D, ny: D });
        if (s === 'se') this.addEdge({ ...e, y0: y + 1, y1: y, nx: -D, ny: -D });
        if (s === 'nw') this.addEdge({ ...e, y0: y + 1, y1: y, nx: D, ny: D });
      }
    }
  }

  /** A vertex needs a point only where the open space around it spans more than half a turn. */
  private buildPoints(): void {
    const full = new Array<boolean>(8);
    for (let y = 0; y <= this.rows; y++) {
      for (let x = 0; x <= this.cols; x++) {
        QUADRANTS.forEach((q, i) => {
          const s = this.shape(x + q.dx, y + q.dy);
          const both = s === 'full' || s === q.own;
          full[i * 2] = both || s === q.first;
          full[i * 2 + 1] = both || s === q.second;
        });
        let owner = -1;
        let run = 0;
        // Twice round, so that a run crossing the start is seen whole.
        for (let i = 0; i < 16; i++) {
          if (!full[i % 8]) run++;
          else {
            if (run > EMPTY_ARC) owner = (i % 8) >> 1;
            run = 0;
          }
        }
        if (owner < 0) continue;
        const p = { x, y, cellX: x + QUADRANTS[owner].dx, cellY: y + QUADRANTS[owner].dy };
        this.points.push(p);
        for (const q of QUADRANTS) {
          const cx = x + q.dx;
          const cy = y + q.dy;
          if (cx >= 0 && cx < this.cols && cy >= 0 && cy < this.rows) this.pointsAt[cy * this.cols + cx].push(p);
        }
      }
    }
  }

  /**
   * First contact of a circle moving from (x, y) by (vx, vy) * t, for 0 <= t <= limit.
   * Returns its time, or -1 if the way is clear, and fills `contacts`: faces first, then corners.
   */
  sweep(x: number, y: number, vx: number, vy: number, r: number, limit: number): number {
    const { cols, rows, contacts } = this;
    contacts.length = 0;
    let best = Infinity;
    const cell = (v: number, max: number) => Math.max(0, Math.min(max, Math.floor(v)));
    const pad = r + 1e-6;
    const cx0 = cell(Math.min(x, x + vx * limit) - pad, cols - 1);
    const cx1 = cell(Math.max(x, x + vx * limit) + pad, cols - 1);
    const cy0 = cell(Math.min(y, y + vy * limit) - pad, rows - 1);
    const cy1 = cell(Math.max(y, y + vy * limit) + pad, rows - 1);

    const add = (t: number, nx: number, ny: number, diagonal: boolean, cellX: number, cellY: number) => {
      if (t < best - TIE) contacts.length = 0;
      best = Math.min(best, t);
      // The same edge is listed in every cell it passes.
      if (contacts.some((c) => c.nx === nx && c.ny === ny && c.cellX === cellX && c.cellY === cellY)) return;
      contacts.push({ nx, ny, diagonal, cellX, cellY });
    };

    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const edges = this.edgesAt[cy * cols + cx];
        for (let i = 0; i < edges.length; i++) {
          const e = edges[i];
          const closing = -(vx * e.nx + vy * e.ny);
          if (closing <= 0) continue;
          const gap = (x - e.x0) * e.nx + (y - e.y0) * e.ny;
          // Centre already past the face: only possible for one-way bricks, and then it is through.
          if (gap < 0) continue;
          const t = Math.max(0, (gap - r) / closing);
          if (t > limit || t > best + TIE) continue;
          const hx = x + vx * t;
          const hy = y + vy * t;
          if (e.kind === 'h') {
            if (hx >= e.x0 && hx <= e.x1) add(t, 0, e.ny, false, along(hx, vx, e.x0, e.x1), e.cell);
          } else if (e.kind === 'v') {
            if (hy >= e.y0 && hy <= e.y1) add(t, e.nx, 0, false, e.cell, along(hy, vy, e.y0, e.y1));
          } else {
            const touchX = hx - e.nx * r;
            if (touchX >= e.x0 && touchX <= e.x1) add(t, e.nx, e.ny, true, e.cell, Math.min(e.y0, e.y1));
          }
        }
      }
    }

    const speed2 = vx * vx + vy * vy;
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const points = this.pointsAt[cy * cols + cx];
        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          const dx = x - p.x;
          const dy = y - p.y;
          const b = dx * vx + dy * vy;
          if (b >= 0) continue;
          const c = dx * dx + dy * dy - r * r;
          let t = 0;
          if (c > 0) {
            const disc = b * b - speed2 * c;
            if (disc <= 0) continue;
            t = (-b - Math.sqrt(disc)) / speed2;
          }
          if (t > limit || t > best + TIE) continue;
          const nx = dx + vx * t;
          const ny = dy + vy * t;
          const len = Math.sqrt(nx * nx + ny * ny);
          if (len > 0) add(t, nx / len, ny / len, false, p.cellX, p.cellY);
        }
      }
    }
    return contacts.length > 0 ? best : -1;
  }
}

/** Which brick along a merged edge was touched. Exactly on a join, the one the ball came from. */
function along(at: number, v: number, from: number, to: number): number {
  const i = Math.floor(at);
  const onJoin = i === at && v > 0;
  return Math.max(from, Math.min(to - 1, onJoin ? i - 1 : i));
}
