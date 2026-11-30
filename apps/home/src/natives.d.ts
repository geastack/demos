// Native functions the home compiler plugin binds (native/home.cpp).

/** Registers the program loader with the runtime. */
declare function homeInstall(): void;

/** Rescans every storage volume; returns the number of installed programs. */
declare function homeRefresh(): number;

/** Moves whenever the installed set changes (a card in or out, an install). */
declare function homeGeneration(): number;

declare function homeAppId(index: number): string;
declare function homeAppName(index: number): string;
/** Absolute path of the program's icon.png, or "". */
declare function homeAppIcon(index: number): string;

/** "verified", "unverified", "unsigned" or "revoked" (a revoked app will not run). */
declare function homeAppTrust(index: number): string;
/** The developer id the program was signed with, or "". */
declare function homeAppDeveloper(index: number): string;

/** True when opening the program needs the user's yes first (no trusted root vouches for it). */
declare function homeNeedsConfirmation(id: string): boolean;
/** Remembers the user's yes for the program and its current developer. */
declare function homeConfirm(id: string): boolean;
/** Forgets homeLastError() once it has been shown. */
declare function homeClearError(): void;

/** Unloads Home's screen and runs the program, between frames; false when refused. */
declare function homeLaunch(id: string): boolean;

/** Why the last launch failed, or "". */
declare function homeLastError(): string;

/** Local time as HH:MM, or "" while the clock has never been set. */
declare function homeClock(): string;

/** True while the Bluetooth controller is running. */
declare function homeBleActive(): boolean;
/** True when the panel's corners are square (nothing has to keep clear of them). */
declare function homeSquareCorners(): boolean;
