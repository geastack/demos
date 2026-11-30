import { Store } from "@geastack/core";

export interface AppEntry {
  id: string;
  name: string;
  version: string;
  volume: string;
  kilobytes: number;
  trust: string;
  permissions: string[];
}

export interface VolumeEntry {
  id: string;
  label: string;
}

export interface Network {
  ssid: string;
  bars: number; // 1..3
  secured: boolean;
}

export interface Grant {
  name: string;
  on: boolean;
}

export const W = window.innerWidth;
export const H = window.innerHeight;
// The page's padding inside the screen edge (settings.css, .page).
export const INSET = 24;

class SettingsStore extends Store {
  page = "main"; // main | apps | app | about | wifi | join
  // The page sliding away during a transition ("" when none), whether the
  // transition is a push (the new page comes in from the right) or a pop (the
  // top page leaves to the right), and the moving page's left edge.
  leaving = "";
  pushing = true;
  slide = 0;
  apps: AppEntry[] = [];
  volumes: VolumeEntry[] = [];
  selected: AppEntry | null = null;
  grants: Grant[] = [];
  brightness = -1;
  about = "";
  error = "";
  confirmRemove = false;
  // Wi-Fi: -1 when the board has none.
  wifi = -1; // -1 none, 0 off, 1 on
  wifiStatus = "";
  wifiSsid = "";
  networks: Network[] = [];
  scanning = false;
  // Bluetooth: -1 when the firmware has none.
  ble = -1; // -1 none, 0 off, 1 on
  // Joining a network: its name and the password typed so far.
  joinSsid = "";
  password = "";
}

export const settings = new SettingsStore();

export function refresh() {
  const count = settingsRefresh();
  const apps: AppEntry[] = [];
  for (let i = 0; i < count; i++) {
    const permissions = settingsAppPermissions(i);
    apps.push({
      id: settingsAppId(i),
      name: settingsAppName(i),
      version: settingsAppVersion(i),
      volume: settingsAppVolume(i),
      kilobytes: settingsAppKilobytes(i),
      trust: settingsAppTrust(i),
      permissions: permissions === "" ? [] : permissions.split(","),
    });
  }
  settings.apps = apps;
  const volumes: VolumeEntry[] = [];
  const volumeCount = settingsVolumeCount();
  for (let i = 0; i < volumeCount; i++) volumes.push({ id: settingsVolumeId(i), label: settingsVolumeLabel(i) });
  settings.volumes = volumes;
  settings.brightness = settingsHasBrightness() ? settingsBrightness() : -1;
}

function radios() {
  const wifi = settingsHasWifi() ? (settingsWifiEnabled() ? 1 : 0) : -1;
  if (wifi !== settings.wifi) settings.wifi = wifi;
  const status = wifi === 1 ? settingsWifiStatus() : "";
  if (status !== settings.wifiStatus) settings.wifiStatus = status;
  const ssid = wifi === 1 ? settingsWifiSsid() : "";
  if (ssid !== settings.wifiSsid) settings.wifiSsid = ssid;
  const ble = settingsHasBle() ? (settingsBleEnabled() ? 1 : 0) : -1;
  if (ble !== settings.ble) settings.ble = ble;
}

function bars(rssi: number) {
  return rssi >= -60 ? 3 : rssi >= -72 ? 2 : 1;
}

// Picks up a finished scan.
function pollScan() {
  if (!settings.scanning || settingsWifiScanning()) return;
  settings.scanning = false;
  const count = settingsWifiNetworkCount();
  const networks: Network[] = [];
  for (let i = 0; i < count; i++) {
    networks.push({ ssid: settingsWifiNetworkSsid(i), bars: bars(settingsWifiNetworkRssi(i)), secured: settingsWifiNetworkSecured(i) });
  }
  settings.networks = networks;
}

export function boot() {
  refresh();
  radios();
  setInterval(() => {
    radios();
    pollScan();
  }, 1000);
}

export function toggleWifi() {
  if (settings.wifi < 0) return;
  const on = settings.wifi === 0;
  if (!settingsSetWifiEnabled(on)) {
    settings.error = settingsLastError();
    return;
  }
  settings.wifi = on ? 1 : 0;
  if (on && settings.page === "wifi") scan();
  if (!on) settings.networks = [];
}

export function toggleBle() {
  if (settings.ble < 0) return;
  const on = settings.ble === 0;
  if (settingsSetBleEnabled(on)) settings.ble = on ? 1 : 0;
  else settings.error = settingsLastError();
}

export function scan() {
  if (settings.wifi !== 1 || settings.scanning) return;
  if (settingsWifiScan()) settings.scanning = true;
}

export function showWifi() {
  settings.error = "";
  go("wifi");
  scan();
}

export function pickNetwork(network: Network) {
  if (!network.secured) {
    join(network.ssid, "");
    return;
  }
  settings.joinSsid = network.ssid;
  settings.password = "";
  go("join");
}

function join(ssid: string, password: string) {
  if (settingsWifiConnect(ssid, password)) {
    settings.error = "";
    if (settings.page === "join") back();
  } else {
    settings.error = settingsLastError();
  }
}

export function joinTyped() {
  join(settings.joinSsid, settings.password);
}

export function cancelJoin() {
  back();
}

export function setPassword(value: string) {
  settings.password = value;
}

export function brightness(delta: number) {
  if (settings.brightness < 0) return;
  const value = Math.max(5, Math.min(100, settings.brightness + delta));
  if (settingsSetBrightness(value)) settings.brightness = value;
  else settings.error = settingsLastError();
}

function loadGrants(app: AppEntry) {
  settings.grants = app.permissions.map((name) => ({ name, on: settingsGranted(app.id, name) }));
}

export function open(app: AppEntry) {
  settings.selected = app;
  settings.error = "";
  settings.confirmRemove = false;
  loadGrants(app);
  go("app");
}

export function showApps() {
  settings.error = "";
  go("apps");
}

// iOS navigation: a pushed page slides in from the right over its parent,
// which drifts a third of the way left; back reverses it.
const SLIDE_MS = 320;
let transition = 0;

function parentOf(page: string) {
  if (page === "app") return "apps";
  if (page === "join") return "wifi";
  return "main";
}

function animate() {
  transition++;
  const id = transition;
  const start = Date.now();
  const step = () => {
    if (id !== transition) return;
    const t = Math.min(1, (Date.now() - start) / SLIDE_MS);
    const eased = 1 - (1 - t) * (1 - t) * (1 - t);
    settings.slide = Math.round(settings.pushing ? W * (1 - eased) : W * eased);
    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      settings.leaving = "";
      settings.slide = 0;
    }
  };
  requestAnimationFrame(step);
}

function go(page: string) {
  settings.leaving = settings.page;
  settings.pushing = true;
  settings.slide = W;
  settings.page = page;
  animate();
}

export function back() {
  if (settings.page === "main") {
    settingsHome();
    return;
  }
  settings.error = "";
  settings.confirmRemove = false;
  settings.leaving = settings.page;
  settings.pushing = false;
  settings.slide = 0;
  settings.page = parentOf(settings.page);
  if (settings.page === "apps" || settings.page === "main") refresh();
  animate();
}

// A page's left edge: 0 at rest; during a transition the top page is at
// `slide` and the page under it trails a third of the gap behind. The JSX
// passes the store fields in so the binding sees them as its inputs.
export function pageX(page: string, current: string, leaving: string, pushing: boolean, slide: number) {
  if (leaving === "") return 0;
  const top = pushing ? current : leaving;
  if (page === top) return slide;
  return -Math.round((W - slide) / 3);
}

export function showAbout() {
  settings.about = settingsAbout();
  go("about");
}

export function toggleGrant(name: string) {
  const app = settings.selected;
  if (app === null) return;
  const on = !settingsGranted(app.id, name);
  if (!settingsSetGranted(app.id, name, on)) settings.error = settingsLastError();
  loadGrants(app);
}

// The other volume an app can go to: the first one it is not on.
export function moveTarget(app: AppEntry): VolumeEntry | null {
  for (const volume of settings.volumes) if (volume.label !== app.volume) return volume;
  return null;
}

export function moveSelected() {
  const app = settings.selected;
  if (app === null) return;
  const target = moveTarget(app);
  if (target === null) return;
  if (settingsMove(app.id, target.id)) {
    back();
  } else {
    settings.error = settingsLastError();
  }
}

export function removeSelected() {
  const app = settings.selected;
  if (app === null) return;
  if (!settings.confirmRemove) {
    settings.confirmRemove = true;
    return;
  }
  if (settingsUninstall(app.id)) {
    back();
  } else {
    settings.confirmRemove = false;
    settings.error = settingsLastError();
  }
}
