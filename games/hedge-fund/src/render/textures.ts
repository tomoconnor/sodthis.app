import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas is unavailable');
  return [c, ctx];
}

/** Staggered stone slabs; tiles every 8 x 8 units. */
export function pavingTexture(): CanvasTexture {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#a89f8d';
  g.fillRect(0, 0, 512, 512);
  const tones = ['#d6cebd', '#cfc6b3', '#dcd5c6', '#c9c0ad', '#d3cab8'];
  let k = 0;
  for (let row = 0; row < 4; row++) {
    for (let x = row % 2 ? -64 : 0; x < 512; x += 128) {
      g.fillStyle = tones[(k * 7 + row * 3) % tones.length];
      k++;
      g.fillRect(x + 2, row * 128 + 2, 124, 124);
      // The half slab cut by the left edge continues at the right.
      if (x < 0) g.fillRect(x + 514, row * 128 + 2, 124, 124);
    }
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function gateColor(multiplier: number): string {
  if (multiplier >= 50) return '#f07d1a';
  if (multiplier >= 20) return '#8b46d6';
  if (multiplier >= 5) return '#0f9d8a';
  return '#5d8a2f';
}

export function gateTexture(multiplier: number, aspect: number): CanvasTexture {
  const h = 160;
  const w = Math.round(h * Math.min(6, Math.max(1, aspect)));
  const [c, g] = canvas(w, h);
  g.fillStyle = gateColor(multiplier);
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,.75)';
  g.lineWidth = 8;
  g.strokeRect(10, 10, w - 20, h - 20);
  g.font = '900 112px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 16;
  g.strokeStyle = 'rgba(20,20,40,.85)';
  g.strokeText(`×${multiplier}`, w / 2, h / 2 + 6);
  g.fillStyle = '#fff';
  g.fillText(`×${multiplier}`, w / 2, h / 2 + 6);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
