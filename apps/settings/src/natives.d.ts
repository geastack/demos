// Native functions the settings compiler plugin binds (native/settings.cpp).

/** Rescans storage and snapshots the installed apps; returns how many. */
declare function settingsRefresh(): number;
declare function settingsAppId(index: number): string;
declare function settingsAppName(index: number): string;
declare function settingsAppVersion(index: number): string;
/** The label of the volume the app is on. */
declare function settingsAppVolume(index: number): string;
declare function settingsAppKilobytes(index: number): number;
/** Who made it, as far as the device can tell ("Verified developer: acme"). */
declare function settingsAppTrust(index: number): string;
/** What the app asks for, comma-separated. */
declare function settingsAppPermissions(index: number): string;

declare function settingsVolumeCount(): number;
declare function settingsVolumeId(index: number): string;
declare function settingsVolumeLabel(index: number): string;

/** False with the reason in settingsLastError(). */
declare function settingsUninstall(id: string): boolean;
declare function settingsMove(id: string, volumeId: string): boolean;
declare function settingsLastError(): string;

declare function settingsGranted(id: string, permission: string): boolean;
declare function settingsSetGranted(id: string, permission: string, on: boolean): boolean;

declare function settingsHasBrightness(): boolean;
declare function settingsBrightness(): number;
declare function settingsSetBrightness(percent: number): boolean;

/** Firmware, board, ABI and storage, one per line. */
declare function settingsAbout(): string;

declare function settingsHasWifi(): boolean;
declare function settingsWifiEnabled(): boolean;
/** Turns Wi-Fi on (rejoining the saved network) or off, and saves it. */
declare function settingsSetWifiEnabled(on: boolean): boolean;
/** "connected to <ssid> (<ip>)", "connecting", "off". */
declare function settingsWifiStatus(): string;
/** The network joined, or "". */
declare function settingsWifiSsid(): string;
/** Joins the network and saves it as the one to join at start. */
declare function settingsWifiConnect(ssid: string, password: string): boolean;
declare function settingsWifiScan(): boolean;
declare function settingsWifiScanning(): boolean;
/** Snapshots the scan's networks, strongest first; returns how many. */
declare function settingsWifiNetworkCount(): number;
declare function settingsWifiNetworkSsid(index: number): string;
declare function settingsWifiNetworkRssi(index: number): number;
declare function settingsWifiNetworkSecured(index: number): boolean;

declare function settingsHasBle(): boolean;
declare function settingsBleEnabled(): boolean;
declare function settingsSetBleEnabled(on: boolean): boolean;

/** Leaves Settings for Home (the way the board's home button does). */
declare function settingsHome(): boolean;
