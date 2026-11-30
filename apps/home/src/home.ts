import { Battery, Store, WiFi } from "@geastack/core";

export interface Installed {
  id: string;
  name: string;
  icon: string;
  tint: string;
  // "verified", "unverified", "unsigned" or "revoked".
  trust: string;
  developer: string;
}

// Tile colours for programs that ship no icon, picked by name.
const TINTS = ["#ff7a45", "#5b8cff", "#36c98e", "#c06bff", "#ffb020", "#ff5c8a"];

// Installed programs Home does not list.
const HIDDEN = ["crashcheck", "leakcheck"];

export const SCREEN_W = window.innerWidth;
export const SCREEN_H = window.innerHeight;

// The loading screen: black, the logo in the middle, a ring of twelve dots
// under it.
export const LOGO = 128;
export const LOGO_X = Math.round((SCREEN_W - LOGO) / 2);
export const LOGO_Y = Math.round((SCREEN_H - LOGO) / 2) - 28;
export const SPINNER_DOTS = 12;
export const SPINNER_RING = 14;
export const SPINNER_DOT = 3;
export const SPINNER_X = Math.round(SCREEN_W / 2);
export const SPINNER_Y = LOGO_Y + LOGO + 56;

// The zoom (home.css, launch-grow / launch-logo) takes this long. Then the
// spinner starts and the program is asked for: the firmware reads it in on
// the other core while Home keeps drawing, so the spinner turns until the
// program is ready to mount.
const ZOOM_MS = 380;

// The scale both zoom keyframes start from (home.css): the screen starts at
// the tile's size, the logo at the tile icon's.
const SCREEN_START = 0.19;
const LOGO_START = 0.72;

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
}

class HomeStore extends Store {
  apps: Installed[] = [];
  // The program being launched, while the launch screen is up.
  target: Installed | null = null;
  // Each zoom element grows by a plain scale about the one point that puts
  // its start exactly over the tapped tile (origin() below).
  screenOrigin = "0px 0px";
  logoOrigin = "0px 0px";
  loading = false;
  // True for a moment after the rescan button is pressed.
  rescanning = false;
  // The status bar: local time ("" until the clock is set), battery charge
  // (-1 with no reading), external power, and the radios. Wi-Fi is 0 off,
  // 1 on but not connected, 2 connected.
  clock = "";
  battery = -1;
  charging = false;
  wifi = 0;
  ble = false;
  // The sheet over the grid: a question before opening an app no trusted
  // root vouches for (`asking` is that app), or a notice (a crash, a refused
  // launch) with one button. Empty title: no sheet.
  sheetTitle = "";
  sheetText = "";
  asking: Installed | null = null;
}

export const home = new HomeStore();

export function boot() {
  homeInstall();
  home.target = null;
  home.loading = false;
  refresh();
  status();
  // Why Home is back: an app crashed, hung or failed to load.
  const error = homeLastError();
  if (error !== "") notice("Something went wrong", error);
  // A card put in or taken out, or an app installed over USB, moves the
  // generation (the firmware's volume monitor notices it): the list redraws.
  setInterval(() => {
    status();
    if (home.target === null && homeGeneration() !== shownGeneration) refresh();
  }, 1000);
}

let shownGeneration = -1;

// Reads the status bar's sources; a field is written only when it changed,
// so an unchanged second redraws nothing.
function status() {
  const clock = homeClock();
  if (clock !== home.clock) home.clock = clock;
  const battery = Math.round(Battery.level());
  if (battery !== home.battery) home.battery = battery;
  const charging = Battery.charging();
  if (charging !== home.charging) home.charging = charging;
  const wifi = !WiFi.enabled() ? 0 : WiFi.connected() ? 2 : 1;
  if (wifi !== home.wifi) home.wifi = wifi;
  const ble = homeBleActive();
  if (ble !== home.ble) home.ble = ble;
}

// The rescan button: storage as it is now, for a card or a copy the monitor
// has not looked at yet.
export function rescan() {
  if (home.target !== null || home.rescanning) return;
  home.rescanning = true;
  refresh();
  setTimeout(() => {
    home.rescanning = false;
  }, 400);
}

export function refresh() {
  const count = homeRefresh();
  shownGeneration = homeGeneration();
  const apps: Installed[] = [];
  for (let i = 0; i < count; i++) {
    const id = homeAppId(i);
    // Diagnostic programs stay installed but are not shown on the grid.
    if (HIDDEN.indexOf(id) >= 0) continue;
    const name = homeAppName(i);
    apps.push({
      id,
      name,
      icon: homeAppIcon(i),
      tint: TINTS[name.length % TINTS.length],
      trust: homeAppTrust(i),
      developer: homeAppDeveloper(i),
    });
  }
  home.apps = apps;
}

// The transform-origin, relative to a box whose corner is at (left, top), about
// which scaling the box from `start` to 1 begins with its corner at
// (fromLeft, fromTop). The fixed point P satisfies from = P + start * (box - P).
function origin(left: number, top: number, fromLeft: number, fromTop: number, start: number): string {
  const x = (fromLeft - start * left) / (1 - start) - left;
  const y = (fromTop - start * top) / (1 - start) - top;
  return Math.round(x) + "px " + Math.round(y) + "px";
}

function notice(title: string, text: string) {
  homeClearError();
  home.asking = null;
  home.sheetText = text;
  home.sheetTitle = title;
}

export function closeSheet() {
  home.sheetTitle = "";
  home.sheetText = "";
  home.asking = null;
}

// The tile the question was asked from, to zoom out of once the user says yes.
let askedFrom: Rect | null = null;

// The question's yes: remembered for this app and developer, then it opens.
export function openAnyway() {
  const app = home.asking;
  const tile = askedFrom;
  closeSheet();
  if (app === null || tile === null) return;
  homeConfirm(app.id);
  launch(app, tile);
}

export function launch(app: Installed, tile: Rect) {
  if (home.target !== null || home.sheetTitle !== "") return;
  if (app.trust === "revoked") {
    notice(app.name + " cannot open", "Its developer (" + app.developer + ") was revoked. Remove it, or install a copy from a developer you trust.");
    return;
  }
  if (homeNeedsConfirmation(app.id)) {
    askedFrom = tile;
    home.asking = app;
    home.sheetText =
      app.trust === "unsigned"
        ? app.name + " is not signed: nothing says who made it. Open it only if you built it or trust where it came from."
        : app.name + " is signed by " + app.developer + ", a developer no trusted authority vouches for. Open it only if you trust them.";
    home.sheetTitle = app.trust === "unsigned" ? "Unsigned app" : "Unverified developer";
    return;
  }
  home.screenOrigin = origin(0, 0, tile.left, tile.top, SCREEN_START);
  home.logoOrigin = origin(LOGO_X, LOGO_Y, tile.left, tile.top, LOGO_START);
  home.loading = false;
  home.target = app;
  setTimeout(() => {
    home.loading = true;
    // Refused before any load started: back to the list.
    if (!homeLaunch(app.id)) {
      home.loading = false;
      home.target = null;
      notice(app.name + " cannot open", homeLastError());
    }
  }, ZOOM_MS);
}
