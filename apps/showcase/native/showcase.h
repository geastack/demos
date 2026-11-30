#pragma once

namespace showcase {

// Async present (two buffers, the app drawing one while the other uploads)
// only suits Nimbus, which repaints every pixel over its sky. The other four
// repaint only what changed, so they need the synchronous single-buffer flush.
void asyncPresent(bool on);

// gea3d paints its scene as the display's underlay and keeps it set between
// frames; leaving Neon clears it so the next app is not drawn over Neon's
// last frame. Rendering again sets it again.
void clearUnderlay();

// Frees the slots and pixels of every bundled image decoded so far: the host
// caches one decode per asset for the life of the program, so an unloaded
// app's images would otherwise stay. The next app decodes its own afresh.
void disposeImages();

}  // namespace showcase
