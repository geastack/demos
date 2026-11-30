import { nativePlugin } from "../../../shared/native/plugin.mjs";

// The installed-program list, who signed each, and the launch request
// (native/home.cpp).
export const geatscPlugin = nativePlugin("home", {
  homeInstall: ["home::install", "home.h"],
  homeRefresh: ["home::refresh", "home.h"],
  homeGeneration: ["home::generation", "home.h"],
  homeAppId: ["home::appId", "home.h"],
  homeAppName: ["home::appName", "home.h"],
  homeAppIcon: ["home::appIcon", "home.h"],
  homeAppTrust: ["home::appTrust", "home.h"],
  homeAppDeveloper: ["home::appDeveloper", "home.h"],
  homeNeedsConfirmation: ["home::needsConfirmation", "home.h"],
  homeConfirm: ["home::confirm", "home.h"],
  homeClearError: ["home::clearError", "home.h"],
  homeLaunch: ["home::launch", "home.h"],
  homeLastError: ["home::lastError", "home.h"],
  homeClock: ["home::clock", "home.h"],
  homeBleActive: ["home::bleActive", "home.h"],
  homeSquareCorners: ["home::squareCorners", "home.h"],
});
