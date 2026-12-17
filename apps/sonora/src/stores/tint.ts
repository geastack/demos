import { Store } from "@geastack/core";
import { PALETTES } from "../data/palette";

// Publish the destination once. CSS owns interpolation and retargeting.
class TintStore extends Store {
  album = 0;
  bg = PALETTES[0].bg;
  accent = PALETTES[0].accent;
  accentSoft = PALETTES[0].accentSoft;

  select(album: number) {
    if (album === this.album) return;
    const palette = PALETTES[album];
    this.album = album;
    this.bg = palette.bg;
    this.accent = palette.accent;
    this.accentSoft = palette.accentSoft;
  }
}

export const tint = new TintStore();
