import { nativePlugin } from "../../../shared/native/plugin.mjs";

// The deliberate leaks (native/leakcheck.cpp).
export const geatscPlugin = nativePlugin("leakcheck", {
  leakcheckLeakAll: ["leakcheck::leakAll", "leakcheck.h"],
});
