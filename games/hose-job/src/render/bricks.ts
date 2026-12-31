import type { BrickDef, PassDir, PickupKind } from '../sim';

type G = CanvasRenderingContext2D;

const TURN: Record<PassDir, number> = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };

/** Draws one brick at its place, `s` pixels to the cell. Every kind has its own shape or pattern, not just a colour. */
export function drawBrick(g: G, brick: BrickDef, hp: number, s: number): void {
  const x = brick.x * s;
  const y = brick.y * s;
  const w = brick.w * s;
  const h = brick.h * s;
  g.save();
  g.translate(x, y);
  if (brick.kind === 'oneway') flap(g, brick.pass ?? 'up', s);
  else if (brick.kind === 'deflector') slope(g, brick.corner ?? 'sw', s);
  else {
    const gap = Math.max(1, Math.round(s * 0.03));
    g.beginPath();
    g.roundRect(gap, gap, w - gap * 2, h - gap * 2, s * 0.1);
    g.save();
    g.clip();
    if (brick.kind === 'door') door(g, w, h, s, gap);
    else if (brick.kind === 'steel') steel(g, s);
    else if (brick.kind === 'bomb') bomb(g, s);
    else plain(g, w, h, s);
    g.restore();
  }
  if (hp > 0) {
    const big = brick.kind === 'door' && Math.min(w, h) * 2 <= Math.max(w, h) ? 0.6 : 0.42;
    g.font = `800 ${Math.round(s * (hp > 99 ? Math.min(big, 0.46) : big))}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = s * 0.12;
    g.strokeStyle = brick.kind === 'door' ? '#5e1420' : brick.kind === 'bomb' ? '#14161f' : '#3a4157';
    g.fillStyle = '#ffffff';
    const ty = h / 2 + s * (brick.kind === 'bomb' ? 0.12 : 0.03);
    g.strokeText(String(hp), w / 2, ty);
    g.fillText(String(hp), w / 2, ty);
  }
  g.restore();
}

function plain(g: G, w: number, h: number, s: number): void {
  g.fillStyle = '#626b85';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#7b85a2';
  g.fillRect(0, 0, w, s * 0.1);
  g.fillStyle = '#4c546c';
  g.fillRect(0, h - s * 0.12, w, s * 0.12);
}

function door(g: G, w: number, h: number, s: number, gap: number): void {
  g.fillStyle = '#c23a3a';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8f2430';
  g.lineWidth = s * 0.2;
  for (let d = -h; d < w; d += s * 0.5) {
    g.beginPath();
    g.moveTo(d, h);
    g.lineTo(d + h, 0);
    g.stroke();
  }
  g.strokeStyle = '#ffd3a8';
  g.lineWidth = s * 0.12;
  g.strokeRect(gap, gap, w - gap * 2, h - gap * 2);
}

function steel(g: G, s: number): void {
  g.fillStyle = '#39435e';
  g.fillRect(0, 0, s, s);
  g.fillStyle = '#465273';
  g.beginPath();
  g.moveTo(0, s * 0.75);
  g.lineTo(s * 0.75, 0);
  g.lineTo(s, 0);
  g.lineTo(s, s * 0.05);
  g.lineTo(s * 0.05, s);
  g.lineTo(0, s);
  g.fill();
  g.fillStyle = '#8b98bb';
  for (const [x, y] of [
    [0.2, 0.2],
    [0.8, 0.2],
    [0.2, 0.8],
    [0.8, 0.8],
  ]) {
    g.beginPath();
    g.arc(x * s, y * s, s * 0.06, 0, Math.PI * 2);
    g.fill();
  }
}

function bomb(g: G, s: number): void {
  g.fillStyle = '#e8b93c';
  g.fillRect(0, 0, s, s);
  g.fillStyle = '#23262f';
  g.beginPath();
  g.arc(s * 0.5, s * 0.58, s * 0.33, 0, Math.PI * 2);
  g.fill();
  g.fillRect(s * 0.42, s * 0.16, s * 0.16, s * 0.12);
  g.strokeStyle = '#23262f';
  g.lineWidth = s * 0.05;
  g.beginPath();
  g.moveTo(s * 0.5, s * 0.18);
  g.quadraticCurveTo(s * 0.62, s * 0.04, s * 0.76, s * 0.14);
  g.stroke();
  g.fillStyle = '#e2453c';
  g.beginPath();
  g.arc(s * 0.79, s * 0.16, s * 0.08, 0, Math.PI * 2);
  g.fill();
}

/** Chevrons point the way through; the bar is the side that blocks. */
function flap(g: G, pass: PassDir, s: number): void {
  g.translate(s / 2, s / 2);
  g.rotate(TURN[pass]);
  g.fillStyle = '#6fd6b033';
  g.fillRect(-s / 2, -s / 2, s, s);
  g.fillStyle = '#6fd6b0';
  g.fillRect(-s / 2, -s / 2, s, s * 0.13);
  g.strokeStyle = '#6fd6b0';
  g.lineWidth = s * 0.09;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const y of [-0.08, 0.2]) {
    g.beginPath();
    g.moveTo(-s * 0.2, s * (y + 0.12));
    g.lineTo(0, s * (y - 0.08));
    g.lineTo(s * 0.2, s * (y + 0.12));
    g.stroke();
  }
}

function slope(g: G, corner: string, s: number): void {
  const west = corner.endsWith('w');
  const north = corner.startsWith('n');
  const cx = west ? 0 : s;
  const cy = north ? 0 : s;
  g.fillStyle = '#39435e';
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(s - cx, cy);
  g.lineTo(cx, s - cy);
  g.fill();
  g.strokeStyle = '#c3cdea';
  g.lineWidth = s * 0.1;
  g.lineCap = 'round';
  const inset = s * 0.05;
  g.beginPath();
  g.moveTo(s - cx, cy + (north ? inset : -inset));
  g.lineTo(cx + (west ? inset : -inset), s - cy);
  g.stroke();
}

/** `active` once it is in effect for this volley. */
export function drawPickup(g: G, kind: PickupKind, active: boolean, s: number): void {
  g.lineWidth = s * 0.07;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.fillStyle = active ? '#ffe28a' : '#2b3658';
  g.strokeStyle = '#ffe28a';
  g.beginPath();
  g.arc(0, 0, s * 0.38, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = g.strokeStyle = active ? '#2b3658' : '#ffe28a';
  if (kind === 'double') {
    g.font = `800 ${Math.round(s * 0.42)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('×2', 0, s * 0.02);
    return;
  }
  const line = (...p: number[]) => {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] * s, p[i + 1] * s);
    g.stroke();
  };
  if (kind === 'split') {
    line(0, 0.22, 0, 0.02, -0.16, -0.18);
    line(0, 0.02, 0.16, -0.18);
    line(-0.17, -0.05, -0.16, -0.18, -0.04, -0.17);
    line(0.17, -0.05, 0.16, -0.18, 0.04, -0.17);
  } else {
    line(0, 0.24, 0, -0.22);
    line(-0.12, -0.1, 0, -0.23, 0.12, -0.1);
    line(-0.18, 0.08, -0.07, 0.08);
    line(0.07, 0.08, 0.18, 0.08);
  }
}
