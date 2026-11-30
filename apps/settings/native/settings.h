#pragma once

#include <string>

namespace settings {

// Rescans and snapshots the installed apps; returns how many.
int refresh();
std::string appId(long long index);
std::string appName(long long index);
std::string appVersion(long long index);
// The label of the volume it is on ("Internal storage", "SD card").
std::string appVolume(long long index);
std::string appTrust(long long index);
long long appKilobytes(long long index);
// What the app asks for, comma-separated ("network,audio").
std::string appPermissions(long long index);

int volumeCount();
std::string volumeId(long long index);
std::string volumeLabel(long long index);

// False with the reason in lastError().
bool uninstall(const std::string &id);
bool move(const std::string &id, const std::string &volumeId);
std::string lastError();

bool granted(const std::string &id, const std::string &permission);
// Saves the device settings at once.
bool setGranted(const std::string &id, const std::string &permission, bool on);

bool hasBrightness();
int brightness();
// Applies and saves.
bool setBrightness(long long percent);

// Firmware, ABI, board and storage, one per line.
std::string about();

// Wi-Fi. Turning it on or off and joining a network are saved, so they hold
// across restarts.
bool hasWifi();
bool wifiEnabled();
bool setWifiEnabled(bool on);
// "connected to <ssid> (<ip>)", "connecting", "off".
std::string wifiStatus();
// The network joined, or empty.
std::string wifiSsid();
bool wifiConnect(const std::string &ssid, const std::string &password);
// Starts a scan; wifiScanning() is true until wifiNetworkCount() has results.
bool wifiScan();
bool wifiScanning();
// Snapshots the scan's networks, strongest first, one entry per name.
int wifiNetworkCount();
std::string wifiNetworkSsid(long long index);
int wifiNetworkRssi(long long index);
bool wifiNetworkSecured(long long index);

// Bluetooth, on or off (saved).
bool hasBle();
bool bleEnabled();
bool setBleEnabled(bool on);

// Asks the system to put Home back on screen (Settings leaves after this frame).
bool home();

}  // namespace settings
