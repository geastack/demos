// Settings' view of GeaOS (core/packages/geaos): the installed apps, the
// volumes, the device settings and the system services. Everything here is
// Home's own code, reached through Home's export table.
#include "settings.h"

#include <algorithm>
#include <cstdio>
#include <vector>

#include "geaos.h"

namespace settings {

namespace {

using namespace gea::geaos;

std::vector<InstalledApp> g_apps;
std::vector<Volume> g_volumes;
std::string g_error;
std::vector<WifiNetworkInfo> g_networks;

const InstalledApp *at(long long index)
{
	return index >= 0 && index < static_cast<long long>(g_apps.size()) ? &g_apps[static_cast<std::size_t>(index)] : nullptr;
}

std::string volumeLabelOf(const std::string &id)
{
	for (const Volume &volume : g_volumes)
		if (volume.id == id) return volume.label.empty() ? volume.id : volume.label;
	return id;
}

struct PermissionName {
	std::uint32_t bit;
	const char *name;
};
constexpr PermissionName kPermissions[] = {
    {kPermissionNetwork, "network"}, {kPermissionBluetooth, "bluetooth"}, {kPermissionStorage, "storage"},
    {kPermissionAudio, "audio"},     {kPermissionCamera, "camera"},       {kPermissionLocation, "location"},
};

bool saveSettings()
{
	if (deviceSettings().path().empty() || !deviceSettings().save(posixFs())) {
		g_error = "settings could not be saved";
		return false;
	}
	return true;
}

}  // namespace

int refresh()
{
	Launcher::rescan();
	g_apps = Launcher::apps().apps;
	g_volumes = Launcher::volumes();
	return static_cast<int>(g_apps.size());
}

std::string appId(long long index) { return at(index) ? at(index)->manifest.id : std::string(); }
std::string appName(long long index) { return at(index) ? at(index)->manifest.name : std::string(); }
std::string appVersion(long long index) { return at(index) ? at(index)->manifest.version.toString() : std::string(); }
std::string appVolume(long long index) { return at(index) ? volumeLabelOf(at(index)->volumeId) : std::string(); }

// "Verified developer: acme", "Unverified developer: acme", "Unverified
// developer" (unsigned), "Revoked developer: acme".
std::string appTrust(long long index)
{
	const InstalledApp *app = at(index);
	if (!app) return {};
	if (app->revoked) return "Revoked developer: " + app->developer;
	switch (app->trust) {
	case gea::geaos::Trust::Verified: return "Verified developer: " + app->developer;
	case gea::geaos::Trust::Unverified: return "Unverified developer: " + app->developer;
	case gea::geaos::Trust::Unsigned: break;
	}
	return "Unverified developer";
}

long long appKilobytes(long long index)
{
	const InstalledApp *app = at(index);
	return app ? static_cast<long long>((installedBytes(posixFs(), *app) + 1023) / 1024) : 0;
}

std::string appPermissions(long long index)
{
	const InstalledApp *app = at(index);
	std::string out;
	if (!app) return out;
	for (const PermissionName &p : kPermissions) {
		if (!(app->manifest.permissions & p.bit)) continue;
		if (!out.empty()) out += ',';
		out += p.name;
	}
	return out;
}

int volumeCount() { return static_cast<int>(g_volumes.size()); }
std::string volumeId(long long index)
{
	return index >= 0 && index < static_cast<long long>(g_volumes.size()) ? g_volumes[static_cast<std::size_t>(index)].id : std::string();
}
std::string volumeLabel(long long index)
{
	const std::string id = volumeId(index);
	return id.empty() ? id : volumeLabelOf(id);
}

bool uninstall(const std::string &id)
{
	const bool ok = Launcher::uninstall(id);
	g_error = ok ? std::string() : Launcher::lastError();
	refresh();
	return ok;
}

bool move(const std::string &id, const std::string &volume)
{
	const bool ok = Launcher::move(id, volume);
	g_error = Launcher::lastError();
	refresh();
	return ok;
}

std::string lastError() { return g_error; }

bool granted(const std::string &id, const std::string &permission) { return deviceSettings().isGranted(id, permission); }

bool setGranted(const std::string &id, const std::string &permission, bool on)
{
	deviceSettings().setGranted(id, permission, on);
	return saveSettings();
}

bool hasBrightness() { return systemServices().hasBrightness(); }
int brightness() { return systemServices().brightness(); }

bool setBrightness(long long percent)
{
	if (percent < 0) percent = 0;
	if (percent > 100) percent = 100;
	if (!systemServices().setBrightness(static_cast<int>(percent))) return false;
	deviceSettings().setNumber(settingKeys::kBrightness, static_cast<double>(percent));
	return saveSettings();
}

std::string about()
{
	const About about = systemServices().about();
	std::string out;
	out += "Firmware  " + (about.firmware.empty() ? std::string("?") : about.firmware) + "\n";
	out += "Board  " + (about.board.empty() ? std::string("?") : about.board) + "\n";
	out += "Apps for  " + about.targetKey + "\n";
	out += "ABI  " + about.abi + "\n";
	for (const Volume &volume : Launcher::volumes()) {
		out += (volume.label.empty() ? volume.id : volume.label);
		if (auto free = posixFs().freeBytes(volume.root)) {
			char buffer[48];
			std::snprintf(buffer, sizeof(buffer), "  %llu KB free", static_cast<unsigned long long>(*free / 1024));
			out += buffer;
		}
		out += "\n";
	}
	return out;
}

bool hasWifi() { return systemServices().hasWifi(); }
bool wifiEnabled() { return systemServices().wifiEnabled(); }

bool setWifiEnabled(bool on)
{
	SystemServices &services = systemServices();
	Settings &settings = deviceSettings();
	// Back on: rejoin the network last chosen, as at boot.
	const std::string ssid = settings.getString(settingKeys::kWifiSsid);
	const bool done = on && !ssid.empty() ? services.connectWifi(ssid, settings.getString(settingKeys::kWifiPassword))
	                                      : services.setWifiEnabled(on);
	if (!done) {
		g_error = "Wi-Fi is not available";
		return false;
	}
	settings.setBool(settingKeys::kWifiEnabled, on);
	return saveSettings();
}

std::string wifiStatus() { return systemServices().wifiStatus(); }
std::string wifiSsid() { return systemServices().wifiSsid(); }

bool wifiConnect(const std::string &ssid, const std::string &password)
{
	if (!systemServices().connectWifi(ssid, password)) {
		g_error = "could not join " + ssid;
		return false;
	}
	Settings &settings = deviceSettings();
	settings.setBool(settingKeys::kWifiEnabled, true);
	settings.setString(settingKeys::kWifiSsid, ssid);
	settings.setString(settingKeys::kWifiPassword, password);
	return saveSettings();
}

bool wifiScan() { return systemServices().startWifiScan(); }
bool wifiScanning() { return systemServices().wifiScanning(); }

int wifiNetworkCount()
{
	std::vector<WifiNetworkInfo> found = systemServices().wifiNetworks();
	std::sort(found.begin(), found.end(), [](const WifiNetworkInfo &a, const WifiNetworkInfo &b) { return a.rssi > b.rssi; });
	// A network with several access points appears once, at its strongest.
	g_networks.clear();
	for (WifiNetworkInfo &network : found) {
		const bool seen = std::any_of(g_networks.begin(), g_networks.end(),
		                              [&](const WifiNetworkInfo &other) { return other.ssid == network.ssid; });
		if (!seen) g_networks.push_back(std::move(network));
	}
	return static_cast<int>(g_networks.size());
}

namespace {
const WifiNetworkInfo *networkAt(long long index)
{
	return index >= 0 && index < static_cast<long long>(g_networks.size()) ? &g_networks[static_cast<std::size_t>(index)] : nullptr;
}
}  // namespace

std::string wifiNetworkSsid(long long index)
{
	const auto *network = networkAt(index);
	return network ? network->ssid : std::string();
}

int wifiNetworkRssi(long long index)
{
	const auto *network = networkAt(index);
	return network ? network->rssi : 0;
}

bool wifiNetworkSecured(long long index)
{
	const auto *network = networkAt(index);
	return network && network->secured;
}

bool hasBle() { return systemServices().hasBle(); }
bool bleEnabled() { return systemServices().bleEnabled(); }

bool setBleEnabled(bool on)
{
	if (!systemServices().setBleEnabled(on)) {
		g_error = "Bluetooth is not available";
		return false;
	}
	deviceSettings().setBool(settingKeys::kBleEnabled, on);
	return saveSettings();
}

bool home() { return gea::geaos::Launcher::home(); }

}  // namespace settings
