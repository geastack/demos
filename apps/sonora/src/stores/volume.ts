import { Store } from "@geastack/core";
import { PILL_H } from "../layout";
import { shell, VOLUME } from "./shell";

const FILL_MIN = 56; // an empty fill is still the circle that holds the icon
const STORAGE_KEY = "sonora.volume";
const DRAG_SPAN = Math.floor((PILL_H * 15) / 16); // px of finger travel for the full range (180 for the 192 px pill)
const CLOSE_AFTER_MS = 2200;

export const ICON_MUTE = 0;
export const ICON_LOW = 1;
export const ICON_HIGH = 2;

function scaleTransforms(): string[] {
  const values: string[] = [];
  for (let level = 0; level <= 100; level++) {
    const rise = Math.round(level * (PILL_H - FILL_MIN) / 100);
    values.push("scaleY(" + String(rise / (PILL_H - FILL_MIN)) + ")");
  }
  return values;
}
const scales = scaleTransforms();

// The numeral and fill follow the drag without resizing the layout box.
class VolumeStore extends Store {
  muted = true;
  shown = 0; // the numeral
  lift = "translateY(0px)";
  scale = "scaleY(0)";
  icon = ICON_LOW;

  revealing = false;
  private panelPressed = false;
  private panelMoved = false;
  private edgePressed = false;
  private edgeOpened = false;
  private edgeX = 0;
  private edgeY = 0;
  private target = 40;
  private startY = 0;
  private startLevel = 0;
  private closeTimer = 0;

  init() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && Number.isFinite(Number(saved))) this.target = Math.round(Math.max(0, Math.min(100, Number(saved))));

    this.publish();
  }

  /** Opens the overlay without changing the level (the volume button). */
  open() {
    shell.show(VOLUME);
    this.scheduleClose();
  }

  // The right margin is separate from the album and playback controls.
  edgeDown(x: number, y: number) {
    this.edgePressed = true;
    this.edgeOpened = false;
    this.edgeX = x;
    this.edgeY = y;
  }

  edgeMove(x: number, y: number) {
    if (!this.edgePressed || this.edgeOpened) return;
    if (this.edgeX - x < 4 && Math.abs(y - this.edgeY) < 4) return;
    // The revealing contact never owns the slider, even after it crosses
    // the panel. Adjusting the level requires a new press.
    this.edgeOpened = true;
    this.beginReveal();
  }

  beginReveal() {
    this.revealing = true;
    this.panelPressed = false;
    shell.show(VOLUME);
    this.cancelClose();
  }

  endReveal() {
    this.revealing = false;
    this.scheduleClose();
  }

  edgeUp() {
    if (!this.edgePressed) return;
    this.edgePressed = false;
    if (this.edgeOpened) this.endReveal();
  }

  panelDown(y: number) {
    if (this.revealing || shell.overlay !== VOLUME || shell.closing) return;
    this.panelPressed = true;
    this.panelMoved = false;
    this.startY = y;
    this.startLevel = this.target;
    this.cancelClose();
  }

  panelMove(y: number) {
    if (!this.panelPressed) return;
    if (!this.panelMoved && Math.abs(y - this.startY) < 4) return;
    this.panelMoved = true;
    this.drag(y);
  }

  panelUp() {
    if (!this.panelPressed) return;
    this.panelPressed = false;
    if (this.panelMoved) this.release();
    else shell.dismiss();
  }

  private drag(y: number) {
    const level = this.startLevel + ((this.startY - y) * 100) / DRAG_SPAN;
    this.setTarget(Math.round(Math.max(0, Math.min(100, level))));
  }

  private release() {
    if (this.target !== this.startLevel) localStorage.setItem(STORAGE_KEY, String(this.target));
    this.scheduleClose();
  }

  private setTarget(target: number) {
    if (target === this.target) return;

    this.target = target;
    this.publish();
  }

  private publish() {
    const shown = this.target;
    const rise = Math.round(shown * (PILL_H - FILL_MIN) / 100);
    this.lift = "translateY(" + String(-rise) + "px)";
    this.scale = scales[shown];
    const icon = shown === 0 ? ICON_MUTE : shown < 50 ? ICON_LOW : ICON_HIGH;
    this.muted = shown === 0;
    if (shown !== this.shown) this.shown = shown;
    if (icon !== this.icon) this.icon = icon;
  }

  private scheduleClose() {
    this.cancelClose();
    this.closeTimer = setTimeout(() => {
      if (shell.overlay === VOLUME) shell.dismiss();
    }, CLOSE_AFTER_MS);
  }

  private cancelClose() {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = 0;
  }
}

export const volume = new VolumeStore();
