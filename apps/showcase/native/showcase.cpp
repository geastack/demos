#include "showcase.h"

#if __has_include("display_underlay.h")
#include "display_underlay.h"
#define SHOWCASE_HAS_UNDERLAY 1
#endif

// The ESP32 display backend's switch (targets/esp32/display.cpp); absent
// on a build without async present, where there is nothing to switch.
extern "C" void gea_display_set_async_present(bool on) __attribute__((weak));
// The host image service (core/packages/host/host/image.cpp).
extern "C" void gea_host_image_dispose_assets() __attribute__((weak));

namespace showcase {

void asyncPresent(bool on)
{
	if (gea_display_set_async_present) gea_display_set_async_present(on);
}

void clearUnderlay()
{
#ifdef SHOWCASE_HAS_UNDERLAY
	gea::framework::display::Underlay::clear();
#endif
}

void disposeImages()
{
	if (gea_host_image_dispose_assets) gea_host_image_dispose_assets();
}

}  // namespace showcase
