import { ReactiveComponent } from "@geastack/core";
import "./styles/settings.css";
import {
  type AppEntry,
  back,
  boot,
  brightness,
  H,
  INSET,
  joinTyped,
  moveSelected,
  moveTarget,
  type Network,
  open,
  pageX,
  setPassword,
  showApps,
  pickNetwork,
  removeSelected,
  scan,
  settings,
  showAbout,
  showWifi,
  toggleBle,
  toggleGrant,
  toggleWifi,
  W,
} from "./settings";

const INNER = W - 2 * INSET;
// Rows and lines carry 16px of side padding (settings.css); their content box
// is narrower so the padded box fits the column.
const PADDED = INNER - 32;
// Each page is a full-screen scroll box (its scroll bar at the screen's right
// edge) padded by INSET; width and height here are its content box.
const PAGE_W = W - 2 * INSET;
const PAGE_H = H - 2 * INSET;
// The narrow-screen sizes in settings.css (@media max-width: 400px).
const COMPACT = W <= 400;
const BUTTON_H = COMPACT ? 54 : 80;
// The switch knob's left edge when on: the track's width less the knob and its inset.
const KNOB_ON = COMPACT ? 23 : 34;
const KNOB_OFF = COMPACT ? 3 : 4;
function Switch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <div class={on ? "switch switch-on" : "switch"} onClick={() => onToggle()}>
      <div class="knob" style={{ left: on ? KNOB_ON : KNOB_OFF }} />
    </div>
  );
}

// iOS navigation: the parent page's name behind a chevron, top left.
function BackLink({ label }: { label: string }) {
  return (
    <div class="nav-back" onClick={() => back()}>
      <span class="nav-chevron">‹</span>
      <span class="nav-back-label">{label}</span>
    </div>
  );
}

function wifiDetail() {
  if (settings.wifi === 0) return "Off";
  return settings.wifiSsid !== "" ? settings.wifiSsid : "Not connected";
}

boot();

function AppRow({ app }: { app: AppEntry }) {
  return (
    <div class="row" style={{ width: PADDED }} onClick={() => open(app)}>
      <span class="row-title">{app.name}</span>
      <span class="row-detail">{`${app.kilobytes} KB · ${app.volume}`}</span>
    </div>
  );
}

function MainPage() {
  return (
    <div class="page" momentum="true" style={{ left: pageX("main", settings.page, settings.leaving, settings.pushing, settings.slide), top: 0, width: PAGE_W, height: PAGE_H }}>
      <BackLink label="Home" />
      <span class="title">Settings</span>
      {settings.brightness >= 0 ? (
        <div class="line" style={{ width: PADDED }}>
          <span class="line-label">Brightness</span>
          <div class="chip" onClick={() => brightness(-10)}>
            <span class="chip-label">-</span>
          </div>
          <span class="line-value">{`${settings.brightness}%`}</span>
          <div class="chip" onClick={() => brightness(10)}>
            <span class="chip-label">+</span>
          </div>
        </div>
      ) : null}
      {settings.wifi >= 0 ? (
        <div class="line" style={{ width: PADDED }} onClick={() => showWifi()}>
          <span class="line-label">Wi-Fi</span>
          <span class="line-detail">{wifiDetail()}</span>
          <span class="chevron">›</span>
        </div>
      ) : null}
      {settings.ble >= 0 ? (
        <div class="line" style={{ width: PADDED }}>
          <span class="line-label">Bluetooth</span>
          <Switch on={settings.ble === 1} onToggle={() => toggleBle()} />
        </div>
      ) : null}
      <div class="line" style={{ width: PADDED }} onClick={() => showApps()}>
        <span class="line-label">Apps</span>
        <span class="line-detail">{`${settings.apps.length}`}</span>
        <span class="chevron">›</span>
      </div>
      <div class="button" style={{ width: INNER, height: BUTTON_H }} onClick={() => showAbout()}>
        <span class="button-label">About this device</span>
      </div>
    </div>
  );
}

function AppsPage() {
  return (
    <div class="page" momentum="true" style={{ left: pageX("apps", settings.page, settings.leaving, settings.pushing, settings.slide), top: 0, width: PAGE_W, height: PAGE_H }}>
      <BackLink label="Settings" />
      <span class="title">Apps</span>
      {settings.apps.map((app) => (
        <AppRow app={app} />
      ))}
    </div>
  );
}

function AppPage({ app }: { app: AppEntry }) {
  const target = moveTarget(app);
  return (
    <div class="page" momentum="true" style={{ left: pageX("app", settings.page, settings.leaving, settings.pushing, settings.slide), top: 0, width: PAGE_W, height: PAGE_H }}>
      <BackLink label="Apps" />
      <span class="title">{app.name}</span>
      <span class="row-detail">{`${app.id} ${app.version}`}</span>
      <span class="row-detail">{`${app.kilobytes} KB on ${app.volume}`}</span>
      <span class="row-detail">{app.trust}</span>
      {settings.grants.length > 0 ? <span class="section">Permissions</span> : null}
      {settings.grants.map((grant) => (
        <div class="line" style={{ width: PADDED }} onClick={() => toggleGrant(grant.name)}>
          <span class="line-label">{grant.name}</span>
          <span class={grant.on ? "toggle toggle-on" : "toggle"}>{grant.on ? "Allowed" : "Ask"}</span>
        </div>
      ))}
      {target !== null ? (
        <div class="button" style={{ width: INNER, height: BUTTON_H }} onClick={() => moveSelected()}>
          <span class="button-label">{`Move to ${target.label}`}</span>
        </div>
      ) : null}
      <div class={settings.confirmRemove ? "button button-danger" : "button"} style={{ width: INNER, height: BUTTON_H }} onClick={() => removeSelected()}>
        <span class="button-label">{settings.confirmRemove ? "Tap again to remove" : "Remove"}</span>
      </div>
    </div>
  );
}

function NetworkRow({ network }: { network: Network }) {
  const joined = network.ssid === settings.wifiSsid;
  return (
    <div class="row" style={{ width: PADDED }} onClick={() => pickNetwork(network)}>
      <span class={joined ? "row-title row-joined" : "row-title"}>{network.ssid}</span>
      <span class="row-detail">
        {`${joined ? "Connected · " : ""}${network.secured ? "Secured · " : "Open · "}${network.bars === 3 ? "strong" : network.bars === 2 ? "good" : "weak"} signal`}
      </span>
    </div>
  );
}

function WifiPage() {
  return (
    <div class="page" momentum="true" style={{ left: pageX("wifi", settings.page, settings.leaving, settings.pushing, settings.slide), top: 0, width: PAGE_W, height: PAGE_H }}>
      <BackLink label="Settings" />
      <span class="title">Wi-Fi</span>
      <div class="line" style={{ width: PADDED }}>
        <span class="line-label">Wi-Fi</span>
        <Switch on={settings.wifi === 1} onToggle={() => toggleWifi()} />
      </div>
      {settings.wifi === 1 ? <span class="row-detail">{settings.wifiStatus}</span> : null}
      {settings.wifi === 1 ? <span class="section">{settings.scanning ? "Networks · scanning" : "Networks"}</span> : null}
      {settings.networks.map((network) => (
        <NetworkRow network={network} />
      ))}
      {settings.wifi === 1 ? (
        <div class="button" style={{ width: INNER, height: BUTTON_H }} onClick={() => scan()}>
          <span class="button-label">{settings.scanning ? "Scanning" : "Scan again"}</span>
        </div>
      ) : null}
    </div>
  );
}

// The password goes through the system's own input and on-screen keyboard,
// which mask it (each character shows briefly, then a bullet).
function JoinPage() {
  return (
    <div class="page" style={{ left: pageX("join", settings.page, settings.leaving, settings.pushing, settings.slide), top: 0, width: PAGE_W, height: PAGE_H }}>
      <BackLink label="Wi-Fi" />
      <span class="title">{settings.joinSsid}</span>
      <input
        class="field"
        type="password"
        placeholder="Password"
        value={settings.password}
        style={{ width: PAGE_W - 32 }}
        onInput={(event) => setPassword(event.currentTarget.value)}
      />
      <div class="button button-join" style={{ width: INNER, height: BUTTON_H }} onClick={() => joinTyped()}>
        <span class="button-label">Join</span>
      </div>
    </div>
  );
}

function AboutPage() {
  return (
    <div class="page" momentum="true" style={{ left: pageX("about", settings.page, settings.leaving, settings.pushing, settings.slide), top: 0, width: PAGE_W, height: PAGE_H }}>
      <BackLink label="Settings" />
      <span class="title">About</span>
      <span class="about" style={{ width: INNER }}>
        {settings.about}
      </span>
    </div>
  );
}

// Each page shows while it is current or sliding away. Deeper pages come later
// in the tree, so the page on top is always drawn last.
export class App extends ReactiveComponent {
  template() {
    return (
      <div class="settings" style={{ width: W, height: H }}>
        {(settings.page === "main" || settings.leaving === "main") ? <MainPage /> : null}
        {(settings.page === "apps" || settings.leaving === "apps") ? <AppsPage /> : null}
        {(settings.page === "app" || settings.leaving === "app") && settings.selected !== null ? <AppPage app={settings.selected} /> : null}
        {(settings.page === "about" || settings.leaving === "about") ? <AboutPage /> : null}
        {(settings.page === "wifi" || settings.leaving === "wifi") ? <WifiPage /> : null}
        {(settings.page === "join" || settings.leaving === "join") ? <JoinPage /> : null}
        {settings.error !== "" ? (
          <span class="error" style={{ left: INSET, top: H - INSET - 72, width: INNER }}>
            {settings.error}
          </span>
        ) : null}
      </div>
    );
  }
}
