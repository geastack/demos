import { Haptics, Store } from "@geastack/core";
import { levelAt, PATTERNS, totalMs } from "../lib/patterns";

// Laid out for a round screen (the 466 px knob), centred on any other.
export const W = window.innerWidth;
export const H = window.innerHeight;
export const CX = Math.floor(W / 2);
export const CY = Math.floor(H / 2);
const RADIUS = Math.floor(Math.min(W, H) / 2) - 26; // the strength ring

// The ring: DOTS dots over a 270 degree sweep, open at the bottom where the
// play button sits. Each dot is one step of strength.
const DOTS = 40;
const SWEEP_DEG = 270;
const DOT = 12;
const HEAD = 20; // the dot at the current strength
const GRAB = RADIUS - 56; // touches farther out than this turn the ring
const DEG = Math.PI / 180;

// The waveform preview under the pattern name.
export const BARS = 32;
export const BAR_W = 6;
export const BAR_GAP = 3;
export const WAVE_H = 44;
const BAR_MIN = 4;

const KNOB_STEP = 5; // % per knob detent
const TICK_MS = 22; // the click felt as the strength or pattern changes
// A segment that runs into another "on" segment asks for a little extra time,
// so timer jitter never lets the motor drop out between the two.
const BRIDGE_MS = 30;

// Colours on the RGB565 grid (R and B multiples of 8, G of 4).
const DIM = "#182030";
const STOPS = [
  [0x38, 0xd8, 0xf8],
  [0x88, 0x58, 0xf8],
  [0xf8, 0x48, 0xa0],
];

function hex(value: number): string {
  const text = value.toString(16);
  return text.length < 2 ? `0${text}` : text;
}

// The ring's colour at t (0..1): cyan through violet to pink.
function rampColor(t: number): string {
  const span = t * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(span));
  const f = span - i;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  const r = Math.round(a[0] + (b[0] - a[0]) * f) & 0xf8;
  const g = Math.round(a[1] + (b[1] - a[1]) * f) & 0xfc;
  const bl = Math.round(a[2] + (b[2] - a[2]) * f) & 0xf8;
  return `#${hex(r)}${hex(g)}${hex(bl)}`;
}

type Dot = { left: number; top: number; size: number; color: string };
type Bar = { height: number; cls: string };

function makeDots(): Dot[] {
  const dots: Dot[] = [];
  for (let i = 0; i < DOTS; i++) dots.push({ left: 0, top: 0, size: DOT, color: DIM });
  return dots;
}

function makeBars(): Bar[] {
  const bars: Bar[] = [];
  for (let i = 0; i < BARS; i++) bars.push({ height: BAR_MIN, cls: "bar" });
  return bars;
}

class TactileStore extends Store {
  strength = 60;
  pattern = 0;
  playing = false;
  name = PATTERNS[0].name;
  blurb = PATTERNS[0].blurb;
  strengthText = "60";
  glow = 0;
  dots: Dot[] = makeDots();
  bars: Bar[] = makeBars();

  private run = 0; // bumps on every start and stop; stale timers see it and quit
  private step = 0;
  private elapsedMs = 0;
  private wasOn = false;
  private dragging = false;

  constructor() {
    super();
    this.drawRing();
    this.drawWave(-1);
    this.glow = this.idleGlow();
  }

  // ---- Strength ----

  setStrength(value: number, tick: boolean) {
    const clamped = Math.max(1, Math.min(100, Math.round(value)));
    if (clamped === this.strength) return;
    const before = this.dotIndex();
    this.strength = clamped;
    this.strengthText = `${clamped}`;
    this.drawRing();
    if (!this.playing) this.glow = this.idleGlow();
    if (tick && this.dotIndex() !== before) this.tick();
  }

  turn(delta: number) {
    this.setStrength(Math.round((this.strength + delta * KNOB_STEP) / KNOB_STEP) * KNOB_STEP, true);
  }

  // A touch in screen px; the first contact decides whether this gesture
  // turns the ring (only near it, never over the controls inside).
  point(x: number, y: number, first: boolean) {
    const dx = x - CX;
    const dy = y - CY;
    if (first) this.dragging = dx * dx + dy * dy >= GRAB * GRAB && dy < RADIUS * 0.62;
    if (!this.dragging) return;
    // 0 at the top, clockwise; in the gap at the bottom the sign says which
    // end of the ring the touch is nearer.
    const half = SWEEP_DEG / 2;
    const angle = Math.max(-half, Math.min(half, Math.atan2(dx, -dy) / DEG));
    this.setStrength(((angle + half) / SWEEP_DEG) * 100, true);
  }

  release() {
    this.dragging = false;
  }

  // ---- Pattern ----

  choose(delta: number) {
    const count = PATTERNS.length;
    this.pattern = (this.pattern + delta + count) % count;
    this.name = PATTERNS[this.pattern].name;
    this.blurb = PATTERNS[this.pattern].blurb;
    this.drawWave(-1);
    if (this.playing) this.start();
    else this.tick();
  }

  // ---- Playback ----

  toggle() {
    if (this.playing) this.stop();
    else this.start();
  }

  private start() {
    this.run = this.run + 1;
    this.playing = true;
    this.step = 0;
    this.elapsedMs = 0;
    this.wasOn = false;
    this.next(this.run);
  }

  private stop() {
    this.run = this.run + 1;
    this.playing = false;
    if (this.wasOn) Haptics.vibrate(0, 0);
    this.wasOn = false;
    this.glow = this.idleGlow();
    this.drawWave(-1);
  }

  private next(run: number) {
    if (run !== this.run) return;
    const pattern = PATTERNS[this.pattern];
    const segments = pattern.segments;
    if (this.step >= segments.length) {
      this.step = 0;
      this.elapsedMs = 0;
    }
    const segment = segments[this.step];
    if (segment.level > 0) {
      const following = segments[(this.step + 1) % segments.length];
      const bridge = following.level > 0 ? BRIDGE_MS : 0;
      Haptics.vibrate(segment.ms + bridge, Math.max(1, Math.round(this.strength * segment.level)));
      this.wasOn = true;
      this.glow = 0.25 + 0.75 * segment.level * (0.35 + (0.65 * this.strength) / 100);
    } else {
      if (this.wasOn) Haptics.vibrate(0, 0);
      this.wasOn = false;
      this.glow = this.idleGlow() * 0.6;
    }
    this.drawWave(this.elapsedMs + segment.ms);
    this.elapsedMs += segment.ms;
    this.step = this.step + 1;
    setTimeout(() => this.next(run), segment.ms);
  }

  private tick() {
    if (!this.playing) Haptics.vibrate(TICK_MS, this.strength);
  }

  // ---- Drawing ----

  private idleGlow(): number {
    return 0.12 + (0.38 * this.strength) / 100;
  }

  private dotIndex(): number {
    return Math.round(((this.strength - 1) / 99) * (DOTS - 1));
  }

  private drawRing() {
    const head = this.dotIndex();
    for (let i = 0; i < DOTS; i++) {
      const t = i / (DOTS - 1);
      const angle = (-SWEEP_DEG / 2 + t * SWEEP_DEG) * DEG;
      const size = i === head ? HEAD : DOT;
      const dot = this.dots[i];
      dot.size = size;
      dot.left = Math.round(CX + Math.sin(angle) * RADIUS - size / 2);
      dot.top = Math.round(CY - Math.cos(angle) * RADIUS - size / 2);
      dot.color = i <= head ? rampColor(t) : DIM;
    }
  }

  // The pattern's timeline sampled into bars; bars up to `playedMs` light up.
  private drawWave(playedMs: number) {
    const pattern = PATTERNS[this.pattern];
    const total = totalMs(pattern);
    for (let i = 0; i < BARS; i++) {
      const t = ((i + 0.5) / BARS) * total;
      const level = levelAt(pattern, t);
      const bar = this.bars[i];
      bar.height = Math.round(BAR_MIN + (WAVE_H - BAR_MIN) * level);
      bar.cls = level <= 0 ? "bar bar-off" : t <= playedMs ? "bar bar-lit" : "bar";
    }
  }
}

export const tactile = new TactileStore();
