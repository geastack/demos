#pragma once

#include <string>

namespace crashcheck {

// Reads crashcheck.mode from /nand or /apps and returns it ("none" when absent). Crashes
// at once in mode "start"; in mode "exit", arms a static whose destructor
// crashes when the app unloads.
std::string start();

// Called from the app's first timer tick: crashes in mode "frame", spins
// without yielding in mode "hang".
void frame();

}  // namespace crashcheck
