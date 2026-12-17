import "../styles/overlays.css";
import { H, PILL_H, PILL_Y, VOL_W, VOL_X, W } from "../layout";
import { rooms } from "../stores/rooms";
import { shell, VOLUME } from "../stores/shell";
import { tint } from "../stores/tint";
import { ICON_HIGH, ICON_LOW, ICON_MUTE, volume } from "../stores/volume";

// The volume overlay: it slides over the right column with the level as a big
// numeral and a tall pill whose accent fill follows the finger. Drag anywhere
// vertically after lifting the opening finger; it slides away shortly after.
export function VolumePanel() {
  return (
    <div
      class="volume"
      style={{
        left: VOL_X,
        width: VOL_W,
        height: H,
        backgroundColor: tint.bg,
        transform: shell.overlay === VOLUME && !shell.closing ? "translateX(0px)" : "translateX(248px)",
      }}
    >
      <span class="t-caption volume-caption" style={{ top: PILL_Y + 16 }}>
        Volume
      </span>
      <span class="t-hero volume-number" style={{ top: PILL_Y + 30 }}>
        {String(volume.shown)}
      </span>
      <span class="t-caption volume-room" style={{ top: PILL_Y + PILL_H - 12 }}>
        {rooms.name}
      </span>

      <div class="volume-pill" style={{ top: PILL_Y, height: PILL_H }}>
        <div class="volume-base" style={{ backgroundColor: volume.muted ? tint.accentSoft : tint.accent }} />
        <div class="volume-bar" style={{ height: PILL_H - 56, backgroundColor: volume.muted ? tint.accentSoft : tint.accent, transform: volume.scale }} />
        <div class="volume-cap" style={{ backgroundColor: volume.muted ? tint.accentSoft : tint.accent, transform: volume.lift }} />
        <div class="volume-icon">
          <img src={volume.icon === ICON_MUTE ? "icons/vol-mute.png" : volume.icon === ICON_LOW ? "icons/vol-low.png" : "icons/vol-high.png"} />
        </div>
      </div>

    </div>
  );
}

// Keep input in screen coordinates during both CSS transitions.
export function VolumeTouch() {
  return (
    <div
      class="volume-touch"
      style={{ width: W, height: H, pointerEvents: shell.overlay === VOLUME && !shell.closing && !volume.revealing ? "auto" : "none" }}
      onPointerDown={(event) => volume.panelDown(event.clientY)}
      onPointerMove={(event) => volume.panelMove(event.clientY)}
      onPointerUp={() => volume.panelUp()}
    />
  );
}
