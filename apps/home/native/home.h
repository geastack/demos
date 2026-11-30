#pragma once

#include <string>

namespace home {

// Registers the program loader with the runtime (once).
void install();

// Polls every volume and rescans the installed programs; returns how many
// there are.
int refresh();

// Counts the changes to the installed set (a card in or out, an install over
// USB). Home redraws when it moves.
int generation();

// The index-th program of the last refresh() (empty past the end).
std::string appId(long long index);
std::string appName(long long index);
std::string appIcon(long long index);

// Who stands behind the index-th program: "verified" (a trusted root vouches
// for its developer), "unverified" (signed, but no root vouches), "unsigned",
// or "revoked" (its developer or key was revoked: it will not run).
std::string appTrust(long long index);
// The developer id it was signed with, or empty.
std::string appDeveloper(long long index);

// Whether opening `id` needs the user's yes first: an app no trusted root
// vouches for, not yet confirmed from the developer it now comes from.
bool needsConfirmation(const std::string &id);
// Remembers the user's yes for `id` and its current developer (a copy signed
// by someone else asks again; uninstalling forgets it).
bool confirm(const std::string &id);
// Forgets lastError() once the user has read it.
void clearError();

// Asks the runtime to unload Home's screen and run the program `id`; it
// switches between frames. False when it was refused before that (not
// installed, built for another firmware): lastError() says why.
bool launch(const std::string &id);

// Why the last launch failed, or empty.
std::string lastError();

// Local time as HH:MM (the GeaOS time.zone setting applies), or empty while
// the clock has never been set. Starts SNTP once Wi-Fi is connected.
std::string clock();

// True while the Bluetooth controller is running.
bool bleActive();
bool squareCorners();

}  // namespace home
