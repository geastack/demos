/** Reads the failure mode; crashes at once in mode "start". */
declare function crashcheckStart(): string;
/** Crashes in mode "frame", never yields in mode "hang". */
declare function crashcheckFrame(): void;
