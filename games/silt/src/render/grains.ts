import { MARKED, PIXELS, SHADES } from './palette';
import { isMarked } from './symbols';

/** A canvas holding one pixel per grain, to be scaled up without smoothing. */
export class GrainImage {
  readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  private readonly noise: Uint8Array;

  constructor(width: number, height: number) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d')!;
    this.image = this.ctx.createImageData(width, height);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.noise = Uint8Array.from({ length: width * height }, () => Math.floor(Math.random() * SHADES));
  }

  update(sand: Uint8Array, symbols: boolean): void {
    for (let i = 0; i < sand.length; i++) this.pixels[i] = PIXELS[sand[i] * SHADES + this.noise[i]];
    if (symbols) {
      const w = this.canvas.width;
      for (let i = 0; i < sand.length; i++) {
        if (sand[i] && isMarked(sand[i], i % w, Math.floor(i / w))) {
          this.pixels[i] = PIXELS[MARKED + sand[i] * SHADES + this.noise[i]];
        }
      }
    }
    this.ctx.putImageData(this.image, 0, 0);
  }
}
