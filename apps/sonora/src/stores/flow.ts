import { Store } from "@geastack/core";
import { ALBUM_COUNT, ALBUMS } from "../data/albums";
import { FLOW_BIG, FLOW_CX, FLOW_CY, FLOW_FAR, FLOW_FAR_GAP, FLOW_NEAR_GAP, FLOW_SMALL } from "../layout";
import { tint } from "./tint";

export const CENTER_X = FLOW_CX;
export const CENTER_Y = FLOW_CY;
export const BIG = FLOW_BIG; // the centred cover (144 landscape, 192 stacked)
export const SMALL = FLOW_SMALL; // its neighbours at rest
const FAR = FLOW_FAR; // two away, partly off screen
const NEAR_GAP = FLOW_NEAR_GAP; // centre-to-centre, the centre cover to a neighbour
const FAR_GAP = FLOW_FAR_GAP; // a neighbour to the next one
const DIM_PER_STEP = 0.36;
const MAX_DIM = 0.62;

// Every displayed width is an integer. Format its exact CSS ratio once.
function cssRatios(steps: number): string[] {
  const values: string[] = [];
  for (let width = 0; width <= steps; width++) values.push(String(width / steps));
  return values;
}
const scales = cssRatios(BIG);
const opacity = cssRatios(50);

const TAP_SLOP = 10;
const CLICK_AFTER_MS = 300; // a click this soon after a handled gesture is its echo
const SETTLE_MS = 330; // matches the cubic ease-out in browse.css
const FLING_MS = 260; // how far a release velocity carries the covers
const RUBBER = 0.3; // drag resistance past either end
const LAST = ALBUM_COUNT - 1;
const ENTER_MS = 460; // the cover lands from Now Playing
const FAN_MS = 700; // the neighbours fan out (their entrance classes go after)

// Each mounted image keeps its album through the entire gesture.
type Slot = {
  offset: number;
  album: number;
  src: string;
  transform: string;
  dim: string;
  outside: number;
};

function clamp(index: number): number {
  return Math.max(0, Math.min(LAST, index));
}

function rubberBand(position: number): number {
  if (position < 0) return position * RUBBER;
  if (position > LAST) return LAST + (position - LAST) * RUBBER;
  return position;
}

// Centre x of a cover `offset` albums from the middle.
function centreX(offset: number): number {
  const away = Math.abs(offset);
  const distance = away <= 1 ? away * NEAR_GAP : NEAR_GAP + (away - 1) * FAR_GAP;
  return CENTER_X + (offset < 0 ? -distance : distance);
}

function sizeAt(offset: number): number {
  const away = Math.abs(offset);
  if (away <= 1) return BIG + (SMALL - BIG) * away;
  return SMALL + (FAR - SMALL) * Math.min(1, away - 1);
}

// Drag samples update the pose directly. CSS interpolates to the release pose.
class FlowStore extends Store {
  slots: Slot[] = [
    { offset: 0, album: 0, src: "art/np-1.png", transform: "translate(-1000px, 0px)", dim: "0", outside: 0 },
    { offset: 1, album: 1, src: "art/np-2.png", transform: "translate(-1000px, 0px)", dim: "0", outside: 0 },
    { offset: 2, album: 2, src: "art/np-3.png", transform: "translate(-1000px, 0px)", dim: "0", outside: 0 },
    { offset: 3, album: 3, src: "art/np-4.png", transform: "translate(-1000px, 0px)", dim: "0", outside: 0 },
    { offset: 4, album: 4, src: "art/np-5.png", transform: "translate(-1000px, 0px)", dim: "0", outside: 0 },
    { offset: 5, album: 5, src: "art/np-6.png", transform: "translate(-1000px, 0px)", dim: "0", outside: 0 },
  ];
  sliding = false;
  index = 0;
  restingAlbum = 0;
  title = ALBUMS[0].title;
  meta = "";
  // At rest on a whole album: the play badge and the copy show.
  settled = true;
  // The centred cover is landing from Now Playing; the neighbours fan out.
  // (An entrance class must not outlive its entrance: a slot hidden at mount
  // would otherwise hold its first keyframe when it shows.)
  entering = false;
  fanning = false;
  // Flips on every change of album so the copy's entrance restarts.
  flip = false;

  private position = 0;
  private target = 0;
  private dragging = false;
  private startX = 0;
  private tapCandidate = false;
  private startPosition = 0;
  private lastX = 0;
  private sampleX = 0;
  private lastTime = 0;
  private velocity = 0; // px per ms
  private slideStart = 0;
  private slideFrom = 0;
  private previewTimer = 0;
  private handledAt = 0;

  /** Opens on an album; `fromNow` lands its cover from the Now Playing pose. */
  enter(album: number, fromNow: boolean) {
    this.sliding = false;
    for (const slot of this.slots) slot.offset = slot.album - album;
    this.position = album;
    this.target = album;
    this.dragging = false;
    this.restingAlbum = album;
    this.settled = true;
    this.entering = fromNow;
    this.fanning = fromNow;
    this.select(album);
    this.layout();
    if (!fromNow) return;

    setTimeout(() => this.landed(), ENTER_MS);
    setTimeout(() => {
      this.fanning = false;
    }, FAN_MS);
  }

  down(x: number) {
    if (this.sliding) {
      // Only sample the easing curve when a new finger interrupts CSS.
      const remaining = Math.max(0, 1 - (Date.now() - this.slideStart) / SETTLE_MS);
      this.position = this.target + (this.slideFrom - this.target) * remaining * remaining * remaining;
      this.settled = remaining === 0;
      this.sliding = false;
      this.layout();
    }
    this.tapCandidate = this.settled;
    this.dragging = true;
    this.startX = x;
    this.startPosition = this.position;
    this.lastX = x;
    this.sampleX = x;
    this.lastTime = Date.now();
    this.velocity = 0;
  }

  move(x: number) {
    if (!this.dragging) return;

    const now = Date.now();
    // Several queued events may arrive in the same millisecond. Track
    // every pose, but measure velocity over the entire burst.
    const elapsed = now - this.lastTime;
    if (elapsed >= 8) {
      const sample = (x - this.sampleX) / elapsed;
      this.velocity = elapsed > 80 ? sample : 0.6 * this.velocity + 0.4 * sample;
      this.sampleX = x;
      this.lastTime = now;
    }
    this.lastX = x;
    // Track the first movement without waiting for the tap decision.
    const distance = Math.abs(x - this.startX);
    if (distance >= TAP_SLOP) this.tapCandidate = false;
    if (distance < 2 && this.settled) return;

    this.settled = false;
    this.position = rubberBand(this.startPosition - (x - this.startX) / NEAR_GAP);
    this.layout();
  }

  /** Ends a gesture; returns the album to play when it was a tap on the centred cover, else -1. */
  up(): number {
    if (!this.dragging) return -1;

    this.dragging = false;
    this.handledAt = Date.now();
    if (this.tapCandidate) {
      if (!this.settled) {
        this.position = this.startPosition;
        this.layout();
        this.settled = true;
        tint.select(this.index);
      }
      return this.tap(this.startX);
    }
    if (Math.abs(this.lastX - this.startX) < TAP_SLOP) {
      this.settle(clamp(Math.round(this.position)));
      return -1;
    }

    if (this.handledAt - this.lastTime > 80) this.velocity = 0;
    const flung = this.position - (this.velocity * FLING_MS) / NEAR_GAP;
    this.settle(clamp(Math.round(flung)));
    return -1;
  }

  /** Fallback for a tap that arrives only as a click; ignores gesture echoes. */
  click(): number {
    if (Date.now() - this.handledAt < CLICK_AFTER_MS) return -1;

    this.handledAt = Date.now();
    return this.tap(this.startX);
  }

  // The centred cover plays; a side cover slides to the centre.
  private tap(x: number): number {
    const offset = x - CENTER_X;
    if (Math.abs(offset) > BIG / 2) {
      const steps = Math.abs(offset) > NEAR_GAP + SMALL / 2 ? 2 : 1;
      this.settle(clamp(this.index + (offset < 0 ? -steps : steps)));
      return -1;
    }

    if (!this.settled) {
      this.settle(this.index);
      return -1;
    }

    return this.index;
  }

  private landed() {
    this.entering = false;
    this.layout();
  }

  private settle(target: number) {
    this.target = target;
    this.settled = false;
    this.slideFrom = this.position;
    this.slideStart = Date.now();
    this.sliding = true;
    this.position = target;
    this.layout();
    tint.select(target);
    this.restingAlbum = this.index;
    // CSS delays the reveal. Leave the transition in place until the next
    // pointer down, which can interrupt it at the current pose.
    this.settled = true;
  }

  // Fields are written only when they change.
  private layout() {
    const base = clamp(Math.round(this.position));
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const album = slot.album;
      const offset = album - this.position;
      const size = Math.round(sizeAt(offset));
      const left = Math.round(centreX(offset) - size / 2);
      // Keep the last fully clipped pose until the image re-enters.
      // Publish every endpoint on release so transitions start in order.
      const outside = left + size < -2 ? -1 : left > CENTER_X * 2 + 2 ? 1 : 0;
      if (this.dragging && !this.fanning && outside !== 0 && slot.outside === outside) continue;
      if (slot.outside !== outside) slot.outside = outside;
      const dim = opacity[Math.round(Math.min(MAX_DIM, Math.abs(offset) * DIM_PER_STEP) * 50)];
      // Fixed layout box. Translate its centre, then scale about that centre.
      const dx = left + size / 2 - CENTER_X;
      const transform = `translateX(${dx}px) scale(${scales[size]})`;
      if (slot.transform !== transform) slot.transform = transform;
      if (dim !== slot.dim) slot.dim = dim;
    }

    if (base === this.index) return;
    if (!this.dragging) {
      this.select(base);
    } else if (!this.previewTimer) {
      // Passing a cover shouldn't lay out a new caption during a swipe.
      // Keep at most one timer and sample the current pose when motion stops.
      this.previewTimer = setTimeout(() => this.preview(), 80);
    }
  }

  private preview() {
    this.previewTimer = 0;
    if (!this.dragging) return;
    const base = clamp(Math.round(this.position));
    if (base === this.index) return;
    const remaining = 80 - (Date.now() - this.lastTime);
    if (remaining > 0) this.previewTimer = setTimeout(() => this.preview(), remaining);
    else this.select(base);
  }

  private select(index: number) {
    const album = ALBUMS[index];
    this.index = index;
    this.title = album.title;
    this.meta = `${album.artist} · ${album.year} · ${album.tracks.length} tracks`;
    // A paused preview is already visible when released.
    if (!this.dragging) this.flip = !this.flip;
  }
}

export const flow = new FlowStore();
