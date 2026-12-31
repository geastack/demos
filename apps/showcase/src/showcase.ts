import { Display, Gpio, Store } from "@geastack/core";
import { start as startEmber } from "./apps/ember/navigation";
import { resetApp as resetEmber } from "./apps/ember/reset";
import { resetApp as resetNeon } from "./apps/neon/reset";
import { game } from "./apps/neon/stores/game";
import { start as startNimbus } from "./apps/nimbus/navigation";
import { bootView } from "./apps/nimbus/render/boot";
import { renderer } from "./apps/nimbus/render/renderer";
import { sky } from "./apps/nimbus/render/sky";
import { todayView } from "./apps/nimbus/render/today";
import { resetApp as resetNimbus } from "./apps/nimbus/reset";
import { forecast } from "./apps/nimbus/stores/forecast";
import { indoor } from "./apps/nimbus/stores/indoor";
import { week } from "./apps/nimbus/stores/week";
import { start as startSonora } from "./apps/sonora/navigation";
import { resetApp as resetSonora } from "./apps/sonora/reset";
import { clock } from "./apps/sonora/stores/clock";
import { player } from "./apps/sonora/stores/player";
import { sleep } from "./apps/sonora/stores/sleep";
import { volume } from "./apps/sonora/stores/volume";
import { start as startWander } from "./apps/wander/navigation";
import { resetApp as resetWander } from "./apps/wander/reset";
import { carousel } from "./apps/wander/stores/carousel";
import { destination } from "./apps/wander/stores/destination";
import { trips } from "./apps/wander/stores/trips";
import { scopes } from "./scope";

export const NONE = -1;
export const NEON = 0;
export const EMBER = 1;
export const SONORA = 2;
export const WANDER = 3;
export const NIMBUS = 4;
const COUNT = 5;

// The Mosaico's extra button (active low).
const BUTTON_PIN = 7;
const BUTTON_LOCKOUT_MS = 250;
const TAB_KEY = 9;

// One app is loaded at a time. Switching unloads it completely -- its timers
// and frame loops are cancelled (scope.ts), its nodes unmount, its image
// slots are freed, Neon's 3D scene is released, and every store and module
// variable it has goes back to its boot value (reset.ts, generated) -- and
// then loads the next app the way its own index.tsx boots it.
class ShowcaseStore extends Store {
  current = NEON;
}

export const showcase = new ShowcaseStore();

const resets = [resetNeon, resetEmber, resetSonora, resetWander, resetNimbus];
let switching = false;
let pressedAt = 0;
let _button: Gpio | null = null;

export function key(keyCode: number) {
  if (keyCode === TAB_KEY) next();
}

function next() {
  if (switching) return;

  switching = true;
  const from = showcase.current;
  const to = (from + 1) % COUNT;
  unload(from);
  showcase.current = NONE;
  // A frame later the old app's nodes are gone.
  requestAnimationFrame(() => {
    if (typeof showcaseDisposeImages === "function") showcaseDisposeImages();
    resets[from]();
    load(to);
    showcase.current = to;
    requestAnimationFrame(() => {
      started(to);
      switching = false;
    });
  });
}

function unload(app: number) {
  scopes[app].unload();
  if (app === NEON) {
    game.stop();
    // gea3d paints the scene as the display's underlay; take it off.
    if (typeof showcaseClearUnderlay === "function") showcaseClearUnderlay();
  }
}

// Before mount: the app's display settings and its own index.tsx steps (each
// app sets up its stores before its first render).
function load(app: number) {
  if (typeof showcaseAsyncPresent === "function") showcaseAsyncPresent(app === NIMBUS);
  Display.setAA(4);
  if (app === EMBER) {
    startEmber();
  } else if (app === SONORA) {
    player.init();
    volume.init();
    sleep.init();
    clock.init();
    startSonora();
  } else if (app === WANDER) {
    destination.init();
    trips.init();
    carousel.init();
    startWander();
  } else if (app === NIMBUS) {
    sky.init();
    week.init();
    forecast.init();
    indoor.init();
    todayView.init();
    bootView.start();
    startNimbus();
  }
}

// And after mount.
function started(app: number) {
  if (app === NEON) game.start();
  else if (app === NIMBUS) renderer.start();
}

export function boot() {
  window.addEventListener("keydown", (event) => key(event.keyCode));
  load(showcase.current);
  // A host without GPIO (the simulator) throws here; Tab still switches.
  try {
    _button = new Gpio(BUTTON_PIN, {
      pull: "up",
      edge: "falling",
      onChange: () => {
        const now = Date.now();
        if (now - pressedAt < BUTTON_LOCKOUT_MS) return;
        pressedAt = now;
        next();
      },
    });
  } catch {
    _button = null;
  }
}

export function mounted() {
  started(showcase.current);
}
