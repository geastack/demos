import { ReactiveComponent } from "@geastack/core";
import "./styles/home.css";
import {
  closeSheet,
  home,
  openAnyway,
  type Installed,
  launch,
  LOGO,
  rescan,
  LOGO_X,
  LOGO_Y,
  SCREEN_H as H,
  SCREEN_W as W,
  SPINNER_DOT,
  SPINNER_DOTS,
  SPINNER_RING,
  SPINNER_X,
  SPINNER_Y,
} from "./home";

const COLUMNS = W >= 600 ? 4 : 3;
const GUTTER = Math.round(W * 0.06);
const CELL = Math.floor((W - 2 * GUTTER) / COLUMNS);
const ICON = Math.round(CELL * 0.66);
const RADIUS = Math.round(ICON * 0.23);
// The status bar: clock on the left, radios and battery on the right.
const STATUS_H = 40;
// Clear of the panel's rounded corners; on a square-cornered panel the
// clock and battery sit as far from the sides as the clock's glyphs are
// from the top.
const STATUS_PAD = homeSquareCorners() ? 13 : Math.max(GUTTER, 20) + 10;
const BATTERY_W = 25;
const BATTERY_H = 12;
// The fill's full width: the outline's inside less 1.5px clear on each side.
const BATTERY_FILL_W = BATTERY_W - 5;
const TOP = STATUS_H + Math.round(H * 0.04);
const ROW = ICON + 48;
// How far a label may reach past its icon on each side.
const LABEL_PAD = Math.round((CELL - ICON) / 2);
// The rescan button under the grid.
const RESCAN_W = 120;
const RESCAN_H = 40;
// The blur room around the icon in public/icon-shadow.png (made for a 92px icon).
const SHADOW_PAD = Math.round((ICON * 30) / 92);
// The mark on an app no trusted root vouches for, on the icon's top-right corner.
const BADGE = 24;
// The sheet: a card centred over a dimmed grid.
const SHEET_W = Math.min(W - 2 * GUTTER, 420);
const SHEET_PAD = 24;
const SHEET_BUTTON_H = 48;

// The spinner's dots, clockwise from twelve o'clock; each runs the same fade
// (home.css, dot-k) a twelfth of a turn after the one before it.
const DOTS = Array.from({ length: SPINNER_DOTS }, (_, k) => {
  const angle = (k / SPINNER_DOTS) * Math.PI * 2 - Math.PI / 2;
  return {
    className: "spinner-dot dot-" + k,
    left: Math.round(SPINNER_X + Math.cos(angle) * SPINNER_RING - SPINNER_DOT),
    top: Math.round(SPINNER_Y + Math.sin(angle) * SPINNER_RING - SPINNER_DOT),
  };
});

function tileLeft(index: number) {
  return GUTTER + (index % COLUMNS) * CELL + Math.round((CELL - ICON) / 2);
}

function tileTop(index: number) {
  return TOP + Math.floor(index / COLUMNS) * ROW;
}

function Logo({ app, size, radius }: { app: Installed; size: number; radius: number }) {
  return (
    <div class="logo" style={{ width: size, height: size }}>
      {app.icon !== "" ? (
        <img class="icon" src={app.icon} style={{ width: size, height: size, borderRadius: radius }} />
      ) : (
        <div class="icon icon-blank" style={{ width: size, height: size, borderRadius: radius, backgroundColor: app.tint }}>
          <span class="initial">{app.name.slice(0, 1)}</span>
        </div>
      )}
    </div>
  );
}

// iOS: the fill turns red at 20% and below, green on external power.
function batteryFillClass(charging: boolean, level: number) {
  return charging ? "battery-fill battery-charging" : level <= 20 ? "battery-fill battery-low" : "battery-fill";
}

function batteryFillWidth(level: number) {
  return Math.max(1, Math.round((BATTERY_FILL_W * Math.max(0, level)) / 100));
}

function StatusBar() {
  return (
    <div class="status" style={{ width: W, height: STATUS_H }}>
      <span class="status-clock" style={{ left: STATUS_PAD }}>
        {home.clock !== "" ? home.clock : "--:--"}
      </span>
      <div class="status-right" style={{ right: STATUS_PAD, height: STATUS_H }}>
        {home.ble ? <img class="status-icon" src="bluetooth.png" style={{ width: 11, height: 17 }} /> : null}
        {home.wifi !== 0 ? (
          <img class={home.wifi === 2 ? "status-icon" : "status-icon status-dim"} src="wifi.png" style={{ width: 22, height: 16 }} />
        ) : null}
        {home.battery >= 0 ? (
          <div class="battery-group">
            <span class="battery-percent">{home.battery + "%"}</span>
            <div class="battery" style={{ width: BATTERY_W, height: BATTERY_H }}>
              <div
                class={batteryFillClass(home.charging, home.battery)}
                style={{ width: batteryFillWidth(home.battery), height: BATTERY_H - 5 }}
              />
            </div>
            <div class="battery-cap" />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function tileClass(trust: string) {
  return trust === "revoked" ? "tile tile-revoked" : "tile";
}

function Tile({ app, index }: { app: Installed; index: number }) {
  const left = tileLeft(index);
  const top = tileTop(index);
  return (
    <div
      class={tileClass(app.trust)}
      style={{ left, top, width: ICON }}
      onClick={() => launch(app, { left, top, width: ICON, height: ICON, radius: RADIUS })}
    >
      <img
        class="icon-shadow"
        src="icon-shadow.png"
        style={{ left: -SHADOW_PAD, top: -SHADOW_PAD, width: ICON + 2 * SHADOW_PAD, height: ICON + 2 * SHADOW_PAD }}
      />
      <Logo app={app} size={ICON} radius={RADIUS} />
      {app.trust !== "verified" ? (
        <div
          class={app.trust === "revoked" ? "badge badge-revoked" : "badge"}
          style={{ left: ICON - BADGE + 6, top: -6, width: BADGE, height: BADGE, borderRadius: BADGE / 2 }}
        >
          <span class="badge-mark">{app.trust === "revoked" ? "x" : "!"}</span>
        </div>
      ) : null}
      <span class="label" style={{ left: -LABEL_PAD, top: ICON + 8, width: ICON + 2 * LABEL_PAD }}>
        {app.name}
      </span>
    </div>
  );
}

// A question (Cancel / Open) while `home.asking` is set, else a notice (OK).
function Sheet() {
  return (
    <div class="sheet-backdrop" style={{ width: W, height: H }}>
      <div class="sheet" style={{ width: SHEET_W, padding: SHEET_PAD }}>
        <span class="sheet-title">{home.sheetTitle}</span>
        <span class="sheet-text">{home.sheetText}</span>
        {home.asking !== null ? (
          <div class="sheet-buttons">
            <div class="sheet-button" style={{ height: SHEET_BUTTON_H }} onClick={() => closeSheet()}>
              <span class="sheet-button-label">Cancel</span>
            </div>
            <div class="sheet-button sheet-button-warn" style={{ height: SHEET_BUTTON_H }} onClick={() => openAnyway()}>
              <span class="sheet-button-label">Open anyway</span>
            </div>
          </div>
        ) : (
          <div class="sheet-buttons">
            <div class="sheet-button" style={{ height: SHEET_BUTTON_H }} onClick={() => closeSheet()}>
              <span class="sheet-button-label">OK</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function LaunchScreen({ app }: { app: Installed }) {
  return (
    <div class="launch-screen" style={{ width: W, height: H }}>
      <div class="launch-frame" style={{ width: W, height: H, transformOrigin: home.screenOrigin }} />
      <div class="launch-logo" style={{ left: LOGO_X, top: LOGO_Y, transformOrigin: home.logoOrigin }}>
        <Logo app={app} size={LOGO} radius={Math.round(LOGO * 0.23)} />
      </div>
      {/* One element, not the bare list: the compiler keeps a ternary between
          an element and null reactive, but not one between a list and null. */}
      {home.loading ? (
        <div class="spinner" style={{ width: W, height: H }}>
          {DOTS.map((dot) => (
            <div
              class={dot.className}
              style={{ left: dot.left, top: dot.top, width: SPINNER_DOT * 2, height: SPINNER_DOT * 2, borderRadius: SPINNER_DOT }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export class App extends ReactiveComponent {
  template() {
    return (
      <div class="home" style={{ width: W, height: H }}>
        <StatusBar />
        {home.apps.map((app, index) => (
          <Tile app={app} index={index} />
        ))}
        {home.apps.length === 0 ? (
          <span class="empty" style={{ left: GUTTER, top: TOP, width: W - 2 * GUTTER }}>
            No programs installed. Build one with gea build --geapp --install, or put a .geapp in the apps folder of a card.
          </span>
        ) : null}
        <div
          class={home.rescanning ? "rescan rescan-busy" : "rescan"}
          style={{ left: Math.round((W - RESCAN_W) / 2), top: H - RESCAN_H - Math.round(H * 0.05), width: RESCAN_W, height: RESCAN_H }}
          onClick={() => rescan()}
        >
          <span class="rescan-label">{home.rescanning ? "Scanning" : "Rescan"}</span>
        </div>
        {home.sheetTitle !== "" ? <Sheet /> : null}
        {home.target !== null ? <LaunchScreen app={home.target} /> : null}
      </div>
    );
  }
}
