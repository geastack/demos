#pragma once

#include <string>

namespace leakcheck {

// Acquires one of every resource kind an app can hold and never gives any
// back; returns what it leaked, one kind per line.
std::string leakAll();

}  // namespace leakcheck
