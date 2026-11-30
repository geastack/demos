#include "home.h"

#include <ctime>
#include <vector>

#include "geaos.h"
#include "geapp_host.h"
#include "program.h"
#include "sdkconfig.h"

#if defined(CONFIG_BT_ENABLED) && CONFIG_BT_ENABLED && __has_include("esp_bt.h")
#define HOME_HAS_BT 1
#include "esp_bt.h"
#endif

#if __has_include("esp_netif_sntp.h") && __has_include("host/backends.h")
#define HOME_HAS_SNTP 1
#include "esp_netif_sntp.h"
#include "host/backends.h"
#endif

namespace home {

namespace {

std::vector<gea::geaos::InstalledApp> g_apps;

const gea::geaos::InstalledApp *at(long long index)
{
	return index >= 0 && index < static_cast<long long>(g_apps.size()) ? &g_apps[static_cast<std::size_t>(index)] : nullptr;
}

bool g_sntpStarted = false;

}  // namespace

void install()
{
	gea::platform::geapp::installHost();
}

int refresh()
{
	gea::platform::geapp::rescan();
	g_apps = gea::geaos::Launcher::apps().apps;
	return static_cast<int>(g_apps.size());
}

int generation()
{
	return static_cast<int>(gea::geaos::Launcher::generation());
}

std::string appId(long long index)
{
	const auto *app = at(index);
	return app ? app->manifest.id : std::string();
}

std::string appName(long long index)
{
	const auto *app = at(index);
	return app ? app->manifest.name : std::string();
}

std::string appIcon(long long index)
{
	const auto *app = at(index);
	return app ? gea::platform::geapp::iconPath(*app) : std::string();
}

std::string appTrust(long long index)
{
	const auto *app = at(index);
	if (!app) return std::string();
	if (app->revoked) return "revoked";
	return gea::geaos::trustName(app->trust);
}

std::string appDeveloper(long long index)
{
	const auto *app = at(index);
	return app ? app->developer : std::string();
}

namespace {

const gea::geaos::InstalledApp *find(const std::string &id)
{
	for (const auto &app : g_apps)
		if (app.manifest.id == id) return &app;
	return nullptr;
}

std::string trustKey(const std::string &id) { return "apps." + id + ".trustedDeveloper"; }

// The developer a confirmation is for; "-" stands for unsigned.
std::string confirmedAs(const gea::geaos::InstalledApp &app) { return app.developer.empty() ? "-" : app.developer; }

}  // namespace

bool needsConfirmation(const std::string &id)
{
	const auto *app = find(id);
	// Revoked apps never run (the launcher refuses them); verified ones need
	// no yes.
	if (!app || app->revoked || app->trust == gea::geaos::Trust::Verified) return false;
	const auto &settings = gea::geaos::deviceSettings();
	const std::string key = trustKey(id);
	return !settings.has(key) || settings.getString(key) != confirmedAs(*app);
}

bool confirm(const std::string &id)
{
	const auto *app = find(id);
	if (!app) return false;
	auto &settings = gea::geaos::deviceSettings();
	settings.setString(trustKey(id), confirmedAs(*app));
	return !settings.path().empty() && settings.save(gea::geaos::posixFs());
}

void clearError()
{
	gea::framework::program::setLastError("");
	gea::geaos::Launcher::setLastError("");
}

bool launch(const std::string &id)
{
	gea::geaos::Launcher::setLastError("");
	return gea::geaos::Launcher::launch(id);
}

std::string lastError()
{
	// A load failure (found on the runtime's loop) first, else a refusal
	// before the load started (not installed, built for another firmware).
	const char *programError = gea::framework::program::lastError();
	if (programError && programError[0]) return programError;
	return gea::geaos::Launcher::lastError();
}

std::string clock()
{
#if HOME_HAS_SNTP
	// Network time whenever there is a network, whatever set the clock
	// before: SNTP then keeps it right for as long as the device runs.
	if (!g_sntpStarted && gea::framework::network::WifiBackend::connected()) {
		esp_sntp_config_t config = ESP_NETIF_SNTP_DEFAULT_CONFIG("pool.ntp.org");
		g_sntpStarted = esp_netif_sntp_init(&config) == ESP_OK;
	}
#endif
	const std::time_t now = std::time(nullptr);
	std::tm local{};
	localtime_r(&now, &local);
	// Nothing has set the time this power cycle yet.
	if (local.tm_year + 1900 < 2025) return std::string();
	char text[8];
	std::strftime(text, sizeof(text), "%H:%M", &local);
	return text;
}

bool bleActive()
{
#if HOME_HAS_BT
	return esp_bt_controller_get_status() == ESP_BT_CONTROLLER_STATUS_ENABLED;
#else
	return false;
#endif
}

bool squareCorners()
{
#if defined(GEA_EMBEDDED_DISPLAY_SQUARE_CORNERS) && GEA_EMBEDDED_DISPLAY_SQUARE_CORNERS
	return true;
#else
	return false;
#endif
}

}  // namespace home
