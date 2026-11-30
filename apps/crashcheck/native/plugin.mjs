import { nativePlugin } from "../../../shared/native/plugin.mjs";

// The deliberate failures (native/crashcheck.cpp).
export const geatscPlugin = nativePlugin("crashcheck", {
  crashcheckStart: ["crashcheck::start", "crashcheck.h"],
  crashcheckFrame: ["crashcheck::frame", "crashcheck.h"],
});
