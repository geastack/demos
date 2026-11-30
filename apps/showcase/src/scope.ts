// Each app's timers and frame callbacks. The composer (scripts/compose.mjs)
// routes an app's setTimeout / setInterval / requestAnimationFrame and their
// clear calls through its scope, so unloading the app cancels all of them:
// its intervals stop, and a timeout or frame callback it scheduled never runs.

export class AppScope {
  private generation = 0;
  private readonly intervals: number[] = [];

  setTimeout(fn: () => void, ms: number): number {
    const generation = this.generation;
    return setTimeout(() => {
      if (generation === this.generation) fn();
    }, ms);
  }

  clearTimeout(id: number) {
    clearTimeout(id);
  }

  setInterval(fn: () => void, ms: number): number {
    const id = setInterval(fn, ms);
    this.intervals.push(id);
    return id;
  }

  clearInterval(id: number) {
    clearInterval(id);
    const index = this.intervals.indexOf(id);
    if (index >= 0) this.intervals.splice(index, 1);
  }

  requestAnimationFrame(fn: (time: number) => void): number {
    const generation = this.generation;
    return requestAnimationFrame((time: number) => {
      if (generation === this.generation) fn(time);
    });
  }

  /** Nothing the app scheduled runs again. */
  unload() {
    this.generation = this.generation + 1;
    for (const id of this.intervals) clearInterval(id);
    this.intervals.length = 0;
  }
}

export const neonScope = new AppScope();
export const emberScope = new AppScope();
export const sonoraScope = new AppScope();
export const wanderScope = new AppScope();
export const nimbusScope = new AppScope();

// In the composer's APPS order (NEON .. NIMBUS in showcase.ts).
export const scopes = [neonScope, emberScope, sonoraScope, wanderScope, nimbusScope];
