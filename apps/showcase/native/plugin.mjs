import { nativePlugin, SHARED_FUNCTIONS } from "../../../shared/native/plugin.mjs";

// The board sensors Nimbus reads (shared/native/sensors.cpp) and the app
// switch's display hooks (showcase.cpp).
export const geatscPlugin = nativePlugin("showcase", {
  ...SHARED_FUNCTIONS,
  showcaseAsyncPresent: ["showcase::asyncPresent", "showcase.h"],
  showcaseClearUnderlay: ["showcase::clearUnderlay", "showcase.h"],
  showcaseDisposeImages: ["showcase::disposeImages", "showcase.h"],
});
