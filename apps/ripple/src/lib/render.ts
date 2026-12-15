import { DYE_UNIT, type Fluid } from "./fluid";
import type { CanvasRenderingContext2D } from "@geastack/core";
import { DYE_H, DYE_W, FIELD_X, FIELD_Y } from "./layout";
import type { Mode } from "./modes";

// Tone map, indexed by the dye's brightest channel >> 8. Below the threshold
// dye fades to pure background instead of a murky haze; dense dye glows
// faintly toward white.
const LUT_SIZE = 256;
const EXPOSURE = 1.6;
const THRESHOLD_START = 0.06;
const THRESHOLD_FULL = 0.45;
const WHITE_START = 2.2;
const WHITE_MAX = 0.12;

// Turns the dye into panel pixels: a hue-preserving tone map per dye cell into
// RGBA, then a bilinear upsample in 2 x 2 pixel blocks (a dye cell is 8 x 8
// pixels, so its four block rows and columns sit at -3/8, -1/8, +1/8 and +3/8
// of a cell from its centre).
export class Renderer {
  private readonly dyeCells = DYE_W * DYE_H;
  // Per LUT step, Q16: dye gain to a full 8-bit channel, and the background
  // plus white lift per channel (with +0.5 for rounding).
  private readonly gain = new Int32Array(LUT_SIZE);
  private readonly offsetRed = new Int32Array(LUT_SIZE);
  private readonly offsetGreen = new Int32Array(LUT_SIZE);
  private readonly offsetBlue = new Int32Array(LUT_SIZE);

  setMode(mode: Mode) {
    const lutMax = 65536 / DYE_UNIT;
    const red = mode.background[0];
    const green = mode.background[1];
    const blue = mode.background[2];
    for (let k = 0; k < LUT_SIZE; k++) {
      const m = ((k + 0.5) * lutMax) / LUT_SIZE;
      const edge = Math.min(1, Math.max(0, (m - THRESHOLD_START) / (THRESHOLD_FULL - THRESHOLD_START)));
      const mapped = (1 - Math.exp(-EXPOSURE * m)) * edge * edge * (3 - 2 * edge);
      const hot = Math.min(1, Math.max(0, (m - WHITE_START) / (lutMax - WHITE_START)));
      const gain = mapped / m / DYE_UNIT;
      const fade = 1 - mapped;
      const white = WHITE_MAX * hot * hot;
      this.gain[k] = Math.round(gain * 255 * 65536);
      this.offsetRed[k] = Math.round((red * fade + white) * 255 * 65536 + 32768);
      this.offsetGreen[k] = Math.round((green * fade + white) * 255 * 65536 + 32768);
      this.offsetBlue[k] = Math.round((blue * fade + white) * 255 * 65536 + 32768);
    }
  }

  // Keep the dye grid at simulation resolution and scale it on presentation.
  createFrame(ctx: CanvasRenderingContext2D) {
    const image = ctx.createImageData(DYE_W, DYE_H);
    const colors = image.data;
    const surface = new OffscreenCanvas(image.width, image.height);
    return (fluid: Fluid) => {
      const dyeCells = this.dyeCells | 0;
      const red = fluid.red;
      const green = fluid.green;
      const blue = fluid.blue;
      const gain = this.gain;
      const offsetRed = this.offsetRed;
      const offsetGreen = this.offsetGreen;
      const offsetBlue = this.offsetBlue;

      for (let c = 0; c < dyeCells; c++) {
        const r = red[c];
        const g = green[c];
        const b = blue[c];
        const k = (Math.max(r, Math.max(g, b)) >> 8) & 255;
        const rr = (offsetRed[k] + r * gain[k]) >> 16;
        const gg = (offsetGreen[k] + g * gain[k]) >> 16;
        const bb = (offsetBlue[k] + b * gain[k]) >> 16;
        colors[c * 4] = rr;
        colors[c * 4 + 1] = gg;
        colors[c * 4 + 2] = bb;
        colors[c * 4 + 3] = 255;
      }
      surface.getContext("2d")!.putImageData(image, 0, 0);
      ctx.drawImage(surface, FIELD_X, FIELD_Y, DYE_W * 8, DYE_H * 8);
    };
  }
}
