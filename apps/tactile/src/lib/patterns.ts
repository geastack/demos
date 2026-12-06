// Vibration patterns as timelines: each segment holds the motor at `level`
// (a fraction of the chosen strength; 0 stops it) for `ms`. A pattern loops
// while it plays, so each one ends with the pause before it repeats.
export type Segment = { ms: number; level: number };
export type Pattern = { name: string; blurb: string; segments: Segment[] };

function on(ms: number, level: number): Segment {
  return { ms, level };
}

function off(ms: number): Segment {
  return { ms, level: 0 };
}

function repeat(times: number, segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < times; i++) for (const segment of segments) out.push(segment);
  return out;
}

// A smooth shape: `steps` short segments whose level follows `shape(t)`,
// t running from 0 to 1. The motor stays on across them and only changes speed.
function sweep(steps: number, stepMs: number, shape: (t: number) => number): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < steps; i++) out.push(on(stepMs, shape(i / (steps - 1))));
  return out;
}

export const PATTERNS: Pattern[] = [
  { name: "Tap", blurb: "One crisp click", segments: [on(30, 1), off(570)] },
  { name: "Double", blurb: "Two quick taps", segments: [on(30, 1), off(90), on(30, 1), off(650)] },
  { name: "Heartbeat", blurb: "Lub, then a softer dub", segments: [on(70, 1), off(110), on(110, 0.6), off(760)] },
  { name: "Ramp", blurb: "Builds from a whisper", segments: [...sweep(20, 60, (t) => 0.15 + 0.85 * t), off(500)] },
  {
    name: "Wave",
    blurb: "Swells and settles",
    segments: sweep(32, 50, (t) => 0.2 + 0.8 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2))),
  },
  { name: "Rumble", blurb: "A rough, fast purr", segments: [...repeat(8, [on(60, 0.6), off(40)]), off(300)] },
  { name: "Alarm", blurb: "Three hard buzzes", segments: [...repeat(3, [on(220, 1), off(140)]), off(800)] },
  {
    name: "SOS",
    blurb: "Three short, three long",
    segments: [...repeat(3, [on(80, 1), off(120)]), ...repeat(3, [on(300, 1), off(120)]), ...repeat(3, [on(80, 1), off(120)]), off(800)],
  },
];

export function totalMs(pattern: Pattern): number {
  let total = 0;
  for (const segment of pattern.segments) total += segment.ms;
  return total;
}

/** The level at time `t` ms into the pattern. */
export function levelAt(pattern: Pattern, t: number): number {
  let start = 0;
  for (const segment of pattern.segments) {
    if (t < start + segment.ms) return segment.level;
    start += segment.ms;
  }
  return 0;
}
