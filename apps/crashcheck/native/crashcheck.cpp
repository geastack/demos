// Fails on purpose, as crashcheck.mode on the board's storage (/nand or /apps) says, so a device test
// (cli/scripts/geaos-crash-check.mjs) can check that a crash or a hang inside
// an app restarts the device into Home with the app named
// (targets/esp32/geapp/geapp_host.cpp, the breadcrumb).
#include "crashcheck.h"

#include <cstdio>
#include <cstring>

extern "C" int __cxa_atexit(void (*destructor)(void *), void *object, void *dso);

namespace crashcheck {

namespace {

char g_mode[16] = "none";

[[noreturn]] void crash()
{
	// A store through a null pointer the compiler cannot prove null.
	volatile int *volatile target = nullptr;
	*target = 1;
	__builtin_unreachable();
}

// Crashes while the program unloads, registered with __cxa_atexit directly so
// the loader runs it when it releases the program. The earlier static
// CrashOnExit object came out of riscv32 GCC 16.1 -O2 with an empty static
// initializer (no __cxa_atexit), so the exit crash never happened.
void crashOnExit(void *) { crash(); }

}  // namespace

std::string start()
{
	FILE *file = std::fopen("/nand/crashcheck.mode", "r");
	if (!file) file = std::fopen("/apps/crashcheck.mode", "r");
	if (file) {
		char line[sizeof(g_mode)] = {};
		if (std::fgets(line, sizeof(line), file)) {
			line[std::strcspn(line, "\r\n")] = '\0';
			if (line[0]) std::snprintf(g_mode, sizeof(g_mode), "%s", line);
		}
		std::fclose(file);
	}
	if (std::strcmp(g_mode, "start") == 0) crash();
	if (std::strcmp(g_mode, "exit") == 0) __cxa_atexit(&crashOnExit, g_mode, nullptr);
	return g_mode;
}

void frame()
{
	if (std::strcmp(g_mode, "frame") == 0) crash();
	if (std::strcmp(g_mode, "hang") == 0) {
		// Never yields: the task watchdog fires once the idle task on this
		// core has been starved for its timeout.
		volatile unsigned spins = 0;
		for (;;) spins = spins + 1;
	}
}

}  // namespace crashcheck
