// Native functions the showcase compiler plugin binds (native/showcase.cpp).

/** Async present on (Nimbus) or off (the dirty-rect apps). */
declare function showcaseAsyncPresent(on: boolean): void;

/** Takes gea3d's scene (Neon) off the screen: the UI stops compositing over it. */
declare function showcaseClearUnderlay(): void;

/** Frees every bundled image's slot and pixels (the unloaded app's images). */
declare function showcaseDisposeImages(): void;
