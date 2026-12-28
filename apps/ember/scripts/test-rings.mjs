import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Ring } from "../src/lib/ring.ts";

// Reference frames from the original renderer, including both ends, a
// fractional tip, a full sweep and a backwards jump on the 410x502 panel.
const cases = [
  [256, false, "59ea7875c2e6ba9308bb0f3c024fbec3926f2944eb919c9c420f9738252b7865"],
  [224, true, "966634e23db78b9ebfbc939504b2e7720dd33cfe182ace2c495b0164cf0b8de5"],
];

function tableBytes(object) {
  if (ArrayBuffer.isView(object)) return object.byteLength;
  if (!object || typeof object !== "object") return 0;
  return Object.values(object).reduce((sum, item) => sum + tableBytes(item), 0);
}

let retained = 0;
for (const [size, timer, expected] of cases) {
  const scale = size / (timer ? 176 : 216);
  const ring = new Ring({
    size,
    radius: Math.floor((timer ? 78 : 96) * scale),
    halfWidth: Math.round((timer ? 5 : 6) * scale),
    glowWidth: Math.round((timer ? 8 : 9) * scale),
    glowStrength: timer ? 0.3 : 0.34,
    dotRadius: (timer ? 2.5 : 3) * scale,
    innerRadius: Math.floor((timer ? 62 : 78) * scale),
    innerStrength: timer ? 0.26 : 0.32,
  });
  assert(ring.build(10000));
  retained += tableBytes(ring);
  const pixels = new Uint32Array(size * size);
  const frames = createHash("sha256");
  for (const sweep of [0, 0.12, 35.6, 111.33, 255, 269.99, 270, 144, 0]) {
    if (sweep === 0) ring.paintAll(pixels, sweep, 127);
    else ring.draw(pixels, sweep);
    frames.update(pixels);
  }
  assert.equal(frames.digest("hex"), expected);
}
// The previous 1.28 MiB left too little room for the Preheat canvas.
assert(retained <= 700 * 1024, `AMOLED ring tables retained ${retained} bytes`);
console.log(`Ember ring frames match, ${retained} bytes retained`);
