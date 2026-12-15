import type { CanvasRenderingContext2D } from "@geastack/core";
import { HEIGHT, WIDTH } from "./frame";

// Owns the frame the painter renders into and puts it on the canvas, one
// straight copy per frame: the canvas is the only drawing node, so it
// presents to the display with no compositing.
export class Presenter {
  readonly pixels: Uint16Array;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly upload: () => void;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    this.pixels = new Uint16Array(WIDTH * HEIGHT);
    // The effect blends packed pairs internally. Only expose RGBA bytes to Canvas.
    const image = ctx.createImageData(WIDTH, HEIGHT);
    const data = image.data;
    const pixels = this.pixels;
    this.upload = () => {
      for (let i = 0; i < WIDTH * HEIGHT; i++) {
        const color = pixels[i];
        const r = (color >> 11) & 31;
        const g = (color >> 5) & 63;
        const b = color & 31;
        const red = (r << 3) | (r >> 2);
        const green = (g << 2) | (g >> 4);
        const blue = (b << 3) | (b >> 2);
        data[i * 4] = red;
        data[i * 4 + 1] = green;
        data[i * 4 + 2] = blue;
        data[i * 4 + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
    };
  }

  present() {
    this.ctx.beginBatch();
    this.upload();
    this.ctx.endBatch();
  }
}
