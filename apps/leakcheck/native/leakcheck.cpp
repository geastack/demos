// Leaks one of each resource GeaOS takes back when an app exits
// (targets/esp32/geapp/geapp_loader.cpp). A device test launches this app,
// returns to Home and checks free memory came back and nothing the leaks
// left behind runs into the unloaded program.
#include "leakcheck.h"

#include <atomic>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <dirent.h>

#include "esp_heap_caps.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include "freertos/timers.h"

namespace leakcheck {

namespace {

std::atomic<unsigned> g_ticks{0};
int *volatile g_small[500];

// Program code a leaked timer or task would run after the program is gone,
// if the host did not stop them first.
void onEspTimer(void *) { g_ticks++; }
void onRtosTimer(TimerHandle_t) { g_ticks++; }
void spin(void *)
{
	for (;;) {
		g_ticks++;
		vTaskDelay(pdMS_TO_TICKS(50));
	}
}

}  // namespace

std::string leakAll()
{
	std::string out;
	const auto line = [&](const char *kind, bool ok) {
		out += kind;
		out += ok ? " leaked\n" : " FAILED\n";
	};
	// Heap, by every route: plain, PSRAM, internal, C++ and a copied string.
	line("malloc 48K", std::malloc(48 * 1024) != nullptr);
	line("psram 256K", heap_caps_malloc(256 * 1024, MALLOC_CAP_SPIRAM) != nullptr);
	line("internal 8K", heap_caps_malloc(8 * 1024, MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT) != nullptr);
	line("new[] 96K", new (std::nothrow) unsigned char[96 * 1024] != nullptr);
	char *copy = strdup("a string nobody frees");
	line("strdup", copy != nullptr);
	// Many small blocks. Kept where the compiler must assume they are read:
	// a discarded new-expression may be elided altogether ([expr.new]).
	for (int i = 0; i < 500; i++) g_small[i] = new (std::nothrow) int[16];
	line("500 small news", true);

	esp_timer_handle_t timer = nullptr;
	esp_timer_create_args_t args = {};
	args.callback = &onEspTimer;
	args.name = "leak";
	const bool espTimer = esp_timer_create(&args, &timer) == ESP_OK && esp_timer_start_periodic(timer, 20 * 1000) == ESP_OK;
	line("esp_timer (periodic)", espTimer);

	TimerHandle_t rtos = xTimerCreate("leak", pdMS_TO_TICKS(20), pdTRUE, nullptr, &onRtosTimer);
	line("FreeRTOS timer (auto-reload)", rtos && xTimerStart(rtos, 0) == pdPASS);

	TaskHandle_t task = nullptr;
	line("task", xTaskCreatePinnedToCore(&spin, "leak", 3072, nullptr, 2, &task, 0) == pdPASS);
	line("queue", xQueueCreate(8, 32) != nullptr);
	line("mutex", xSemaphoreCreateMutex() != nullptr);

	// The board's storage: SPI NAND on some boards, the flash apps volume on others.
	const char *volume = opendir("/nand") ? "/nand" : "/apps";
	char path[32];
	std::snprintf(path, sizeof(path), "%s/leakcheck.tmp", volume);
	FILE *file = std::fopen(path, "w");
	if (file) std::fputs("open on exit", file);
	line("file", file != nullptr);
	line("directory", opendir(volume) != nullptr);
	return out;
}

}  // namespace leakcheck
