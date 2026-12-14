import { DYE_MASK, DYE_SIZE, DYE_UNIT, type Fluid } from "./fluid";
import type { CanvasRenderingContext2D, ImageData565 } from "@geastack/core";
import { DYE_H, DYE_W, FIELD_X, FIELD_Y } from "./layout";
import type { Mode } from "./modes";

// RGB565 spread over 32 bits (G in 21-26, R in 11-15, B in 0-4): the gaps
// absorb a blend's borrows, so one multiply interpolates all three channels.
const SPREAD = 0x07e0f81f;

// Tone map, indexed by the dye's brightest channel >> 8. Below the threshold
// dye fades to pure background instead of a murky haze; dense dye glows
// faintly toward white.
const LUT_SIZE = 256;
const TILE = 8; // dye cells per side
const EXPOSURE = 1.6;
const THRESHOLD_START = 0.06;
const THRESHOLD_FULL = 0.45;
const WHITE_START = 2.2;
const WHITE_MAX = 0.12;

// Turns the dye into panel pixels: a hue-preserving tone map per dye cell into
// RGB565, then a bilinear upsample in 2 x 2 pixel blocks (a dye cell is 8 x 8
// pixels, so its four block rows and columns sit at -3/8, -1/8, +1/8 and +3/8
// of a cell from its centre).
export class Renderer {
  private readonly dyeW = DYE_W;
  private readonly dyeH = DYE_H;
  private readonly dyeCells = DYE_W * DYE_H;
  private readonly images: ImageData565[] = [];
  private readonly active = new Uint8Array(96);
  private empty = 0;

  allocate(ctx: CanvasRenderingContext2D) {
    for (let y = 0; y < DYE_H; y += TILE) {
      for (let x = 0; x < DYE_W; x += TILE) {
        const image = ctx.createImageData565(Math.min(TILE, DYE_W - x) * 8, Math.min(TILE, DYE_H - y) * 8);
        this.images.push(image);
        this.words.push(new Uint32Array(image.data16.buffer));
      }
    }
  }

  private readonly colors = new Int32Array(DYE_SIZE);
  private readonly band = new Int32Array(64); // 0..59, plus edge copies at 60 and 63
  // Each word writes two identical RGB565 pixels, independent of byte order.
  private readonly words: Uint32Array[] = [];
  // Per LUT step, Q16: dye gain to a 5- or 6-bit channel, and the background
  // plus white lift per channel (with +0.5 for rounding).
  private readonly gain31 = new Int32Array(LUT_SIZE);
  private readonly gain63 = new Int32Array(LUT_SIZE);
  private readonly offsetRed = new Int32Array(LUT_SIZE);
  private readonly offsetGreen = new Int32Array(LUT_SIZE);
  private readonly offsetBlue = new Int32Array(LUT_SIZE);

  setMode(mode: Mode) {
    const lutMax = 65536 / DYE_UNIT;
    const red = mode.background[0];
    const green = mode.background[1];
    const blue = mode.background[2];
    this.empty = (Math.round(green * 63) << 21) | (Math.round(red * 31) << 11) | Math.round(blue * 31);
    for (let k = 0; k < LUT_SIZE; k++) {
      const m = ((k + 0.5) * lutMax) / LUT_SIZE;
      const edge = Math.min(1, Math.max(0, (m - THRESHOLD_START) / (THRESHOLD_FULL - THRESHOLD_START)));
      const mapped = (1 - Math.exp(-EXPOSURE * m)) * edge * edge * (3 - 2 * edge);
      const hot = Math.min(1, Math.max(0, (m - WHITE_START) / (lutMax - WHITE_START)));
      const gain = mapped / m / DYE_UNIT;
      const fade = 1 - mapped;
      const white = WHITE_MAX * hot * hot;
      this.gain31[k] = Math.round(gain * 31 * 65536);
      this.gain63[k] = Math.round(gain * 63 * 65536);
      this.offsetRed[k] = Math.round((red * fade + white) * 31 * 65536 + 32768);
      this.offsetGreen[k] = Math.round((green * fade + white) * 63 * 65536 + 32768);
      this.offsetBlue[k] = Math.round((blue * fade + white) * 31 * 65536 + 32768);
    }
  }

  /** Tone-maps every dye cell into an RGB565 spread colour. */
  tone(fluid: Fluid) {
    const dyeCells = this.dyeCells | 0;
    const red = fluid.red;
    const green = fluid.green;
    const blue = fluid.blue;
    const colors = this.colors;
    const gain31 = this.gain31;
    const gain63 = this.gain63;
    const offsetRed = this.offsetRed;
    const offsetGreen = this.offsetGreen;
    const offsetBlue = this.offsetBlue;

    for (let c = 0; c < dyeCells; c++) {
      const r = red[c];
      const g = green[c];
      const b = blue[c];
      const k = (Math.max(r, Math.max(g, b)) >> 8) & 255;
      const r5 = Math.min(31, (offsetRed[k] + r * gain31[k]) >> 16);
      const g6 = Math.min(63, (offsetGreen[k] + g * gain63[k]) >> 16);
      const b5 = Math.min(31, (offsetBlue[k] + b * gain31[k]) >> 16);
      colors[c] = (g6 << 21) | (r5 << 11) | b5;
    }
  }

  // Include one neighbouring cell on each side for the bilinear filter.
  // Empty tiles are covered by the background and require no image upload.
  draw() {
    const colors = this.colors;
    const empty = this.empty;
    let index = 0;
    for (let y = 0; y < DYE_H; y += TILE) {
      for (let x = 0; x < DYE_W; x += TILE) {
        const col = Math.max(0, x - 1);
        const limit = Math.min(DYE_W, x + TILE + 1);
        const bottom = Math.min(DYE_H, y + TILE + 1);
        let visible = false;
        for (let row = Math.max(0, y - 1); row < bottom && !visible; row++) {
          const end = (row * DYE_W + limit) | 0;
          for (let i = (row * DYE_W + col) | 0; i < end; i++) {
            if (colors[i] !== empty) {
              visible = true;
              break;
            }
          }
        }
        this.active[index] = visible ? 1 : 0;
        if (visible) this.drawTile(this.words[index], x, y);
        index++;
      }
    }
  }

  blit(ctx: CanvasRenderingContext2D) {
    let index = 0;
    for (let y = 0; y < DYE_H; y += TILE) {
      for (let x = 0; x < DYE_W; x += TILE) {
        if (this.active[index]) ctx.putImageData(this.images[index], FIELD_X + x * 8, FIELD_Y + y * 8);
        index++;
      }
    }
  }

  private drawTile(pixels: Uint32Array, left: number, top: number) {
    const colors = this.colors;
    const band = this.band;
    const dyeW = this.dyeW | 0;
    const lastDyeRow = ((this.dyeH | 0) - 1) | 0;
    const bands = Math.min(TILE, DYE_H - top) << 2;
    const right = Math.min(left + TILE, dyeW);
    const rowPixels = (right - left) * 8;
    const first = Math.max(0, left - 1);
    const last = Math.min(dyeW, right + 1);
    const stride = rowPixels >> 1;
    for (let b = 0; b < bands; b++) {
      const cell = top + (b >> 2);
      const sub = b & 3;
      const other = sub < 2 ? Math.max(cell - 1, 0) : Math.min(cell + 1, lastDyeRow);
      const weight = sub === 0 || sub === 3 ? 3 : 1; // of 8, toward `other`
      const near = Math.imul(cell, dyeW);
      const far = Math.imul(other, dyeW);

      for (let x = first; x < last; x++) {
        const a = colors[(near + x) & DYE_MASK];
        const z = colors[(far + x) & DYE_MASK];
        band[x & 63] = (a + (((z - a) * weight) >> 3)) & SPREAD;
      }
      band[dyeW] = band[dyeW - 1];
      band[63] = band[0];

      const offset = Math.imul(b, rowPixels);
      for (let x = left; x < right; x++) {
        const previous = band[(x - 1) & 63];
        const centre = band[x & 63];
        const next = band[(x + 1) & 63];
        const word = offset + ((x - left) << 2);
        if (previous === centre && centre === next) {
          const pixel = native565((centre | (centre >> 16)) & 0xffff);
          const pair = pixel | (pixel << 16);
          pixels[word] = pixels[word + stride] = pair;
          pixels[word + 1] = pixels[word + stride + 1] = pair;
          pixels[word + 2] = pixels[word + stride + 2] = pair;
          pixels[word + 3] = pixels[word + stride + 3] = pair;
          continue;
        }
        const c0 = (centre + (((previous - centre) * 3) >> 3)) & SPREAD;
        const c1 = (centre + ((previous - centre) >> 3)) & SPREAD;
        const c2 = (centre + ((next - centre) >> 3)) & SPREAD;
        const c3 = (centre + (((next - centre) * 3) >> 3)) & SPREAD;
        const p0 = native565((c0 | (c0 >> 16)) & 0xffff);
        const p1 = native565((c1 | (c1 >> 16)) & 0xffff);
        const p2 = native565((c2 | (c2 >> 16)) & 0xffff);
        const p3 = native565((c3 | (c3 >> 16)) & 0xffff);

        pixels[word] = pixels[word + stride] = p0 | (p0 << 16);
        pixels[word + 1] = pixels[word + stride + 1] = p1 | (p1 << 16);
        pixels[word + 2] = pixels[word + stride + 2] = p2 | (p2 << 16);
        pixels[word + 3] = pixels[word + stride + 3] = p3 | (p3 << 16);
      }
    }
  }
}
