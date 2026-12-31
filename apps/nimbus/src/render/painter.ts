import type { CanvasRenderingContext2D, GeaEmbeddedImage, ImageData } from "@geastack/core";

import { H, W } from "../layout";

// Compare the visible sky sprites in paint order. Track both the old and new
// bounds, including sprites leaving the screen. A full pass seeds the next
// comparison. The rest of the frame is replayed under the same clip.
export class Painter {
  private readonly ctx: CanvasRenderingContext2D;
  private font = "";
  private fill = "";
  private alpha = -1;

  private old = new Int32Array(128 * 6);
  private next = new Int32Array(128 * 6);
  private oldCount = 0;
  private count = 0;
  private left = 0;
  private top = 0;
  private right = W;
  private bottom = H;
  private measuring = false;
  private clipped = false;
  private incremental = false;
  private batching = false;
  private valid = false;

  begin(full: boolean) {
    if (!this.incremental) {
      if (typeof surfaceSetAsyncPresent === "function") surfaceSetAsyncPresent(false);
      this.incremental = true;
    }
    this.measuring = true;
    this.count = 0;
    this.left = W;
    this.top = H;
    this.right = 0;
    this.bottom = 0;
    if (full || !this.valid) this.cover(0, 0, W, H);
  }

  cover(x: number, y: number, w: number, h: number) {
    if (x >= W || y >= H || x + w <= 0 || y + h <= 0) return;
    this.left = Math.min(this.left, Math.max(0, x));
    this.top = Math.min(this.top, Math.max(0, y));
    this.right = Math.max(this.right, Math.min(W, x + w));
    this.bottom = Math.max(this.bottom, Math.min(H, y + h));
  }

  private track(x: number, y: number, w: number, h: number, id: number, alpha: number) {
    const i = this.count;
    if (i + 6 > this.next.length) {
      this.cover(0, 0, W, H);
      this.count += 6;
      return;
    }
    const a = this.next;
    a[i] = x;
    a[i + 1] = y;
    a[i + 2] = w;
    a[i + 3] = h;
    a[i + 4] = id;
    a[i + 5] = Math.round(alpha * 255);
    this.count += 6;
    if (
      i < this.oldCount &&
      this.old[i] === x &&
      this.old[i + 1] === y &&
      this.old[i + 2] === w &&
      this.old[i + 3] === h &&
      this.old[i + 4] === id &&
      this.old[i + 5] === a[i + 5]
    )
      return;
    this.cover(x, y, w, h);
    if (i < this.oldCount) this.cover(this.old[i], this.old[i + 1], this.old[i + 2], this.old[i + 3]);
  }

  finish(): boolean {
    this.measuring = false;
    for (let i = this.count; i < this.oldCount; i += 6)
      this.cover(this.old[i], this.old[i + 1], this.old[i + 2], this.old[i + 3]);
    const tmp = this.old;
    this.old = this.next;
    this.next = tmp;
    this.valid = this.count <= this.old.length;
    this.oldCount = this.valid ? this.count : 0;
    if (this.right <= this.left || this.bottom <= this.top) return false;
    if (this.left > 0 || this.top > 0 || this.right < W || this.bottom < H) {
      this.ctx.pushClip(this.left, this.top, this.right - this.left, this.bottom - this.top);
      this.clipped = true;
    }
    return true;
  }

  fullFrame(batch: boolean) {
    if (this.incremental) {
      if (typeof surfaceSetAsyncPresent === "function") surfaceSetAsyncPresent(true);
      this.incremental = false;
    }
    this.valid = false;
    this.batching = batch;
    if (batch) this.ctx.beginBatch();
    this.top = 0;
    this.bottom = H;
  }

  intersects(y: number, height: number): boolean {
    return y <= this.bottom && y + height >= this.top;
  }

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    ctx.textBaseline = "top";
  }

  /** Presents the frame drawn since the last flush. */
  present() {
    this.setAlpha(1);
    if (this.clipped) this.ctx.popClip();
    this.clipped = false;
    if (this.batching) {
      this.ctx.endBatch();
      this.batching = false;
    } else this.ctx.flush();
  }

  createImage(width: number, height: number): ImageData {
    return this.ctx.createImageData(width, height);
  }

  // Set paint once for a run of equal-colour rectangles. Keep each fill
  // separate so intersecting streaks still blend in their original order.
  rectangles(color: string, alpha: number): CanvasRenderingContext2D {
    this.setAlpha(alpha);
    this.setFill(color);
    return this.ctx;
  }

  rect(x: number, y: number, width: number, height: number, color: string, alpha: number) {
    if (alpha < 0.01) return;

    this.setAlpha(alpha);
    this.setFill(color);
    this.ctx.fillRect(x, y, width, height);
  }

  circle(x: number, y: number, radius: number, color: string, alpha: number, id = 0) {
    if (alpha < 0.01) return;

    if (this.measuring) {
      const r = Math.round(radius) + 2;
      this.track(Math.round(x) - r, Math.round(y) - r, 2 * r + 1, 2 * r + 1, id, alpha);
      return;
    }
    this.setAlpha(alpha);
    this.setFill(color);
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius, 0, Math.PI * 2);
    this.ctx.fill();
  }

  image(image: GeaEmbeddedImage, x: number, y: number, alpha: number, id = 0, width = 0, height = 0) {
    if (alpha < 0.01) return;

    if (this.measuring) {
      this.track(Math.round(x), Math.round(y), width || image.width, height || image.height, id, alpha);
      return;
    }
    this.setAlpha(alpha);
    if (width > 0) this.ctx.drawImage(image, Math.round(x), Math.round(y), width, height);
    else this.ctx.drawImage(image, Math.round(x), Math.round(y));
  }

  /** Copies part of an RGBA image (opaque, no blending) to (x + sx, y + sy). */
  put(image: ImageData, x: number, y: number, sx: number, sy: number, width: number, height: number) {
    this.ctx.putImageData(image, x, y, sx, sy, width, height);
  }

  /** Text with its top-left at (x, y). */
  text(text: string, x: number, y: number, font: string, color: string, alpha: number) {
    if (alpha < 0.01 || text === "") return;

    this.setAlpha(alpha);
    this.setFont(font);
    this.setFill(color);
    this.ctx.fillText(text, Math.round(x), Math.round(y));
  }

  width(text: string, font: string): number {
    this.setFont(font);
    return this.ctx.measureText(text).width;
  }

  /** The offset from a text's top to the middle of its ink. */
  inkCenter(text: string, font: string): number {
    this.setFont(font);
    return this.ctx.measureTextInkCenter(text);
  }

  private setFont(font: string) {
    if (font === this.font) return;

    this.font = font;
    this.ctx.font = font;
  }

  private setFill(fill: string) {
    if (fill === this.fill) return;

    this.fill = fill;
    this.ctx.fillStyle = fill;
  }

  private setAlpha(alpha: number) {
    if (alpha === this.alpha) return;

    this.alpha = alpha;
    this.ctx.globalAlpha = alpha;
  }
}
