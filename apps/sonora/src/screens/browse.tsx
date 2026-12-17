import "../styles/browse.css";
import "../styles/halo.css";
import { MiniEq } from "../components/mini-eq";
import {
  FLOW_BIG,
  FLOW_COPY_Y,
  FLOW_CX,
  FLOW_CY,
  FLOW_DOTS_Y,
  FLOW_TOUCH_H,
  FLOW_TOUCH_Y,
  H,
  HEAD_X,
  HEAD_Y,
  LAND,
  PAD,
  W,
} from "../layout";
import { playAlbum, showNow } from "../navigation";
import { flow } from "../stores/flow";
import { player } from "../stores/player";
import { tint } from "../stores/tint";

function release() {
  const album = flow.up();
  if (album >= 0) playAlbum(album);
}

function click() {
  const album = flow.click();
  if (album >= 0) playAlbum(album);
}

// The centred cover lands from Now Playing; the others fan out from behind it.
function slotClass(offset: number): string {
  if (Math.abs(offset) > 2) return "slot";
  if (offset !== 0) return flow.fanning ? `slot slot-in-${offset + 2}` : "slot";
  return flow.entering ? (LAND ? "slot slot-landing" : "slot slot-landing-here") : "slot";
}

function Dot({ index }: { index: number }) {
  return (
    <div
      class="dot"
      style={{
        left: Math.floor((W - 78) / 2) + index * 12 + (flow.index < index ? 12 : 0),
        width: flow.index === index ? 18 : 6,
        backgroundColor: flow.index === index ? tint.accent : "#f8f8f8",
        opacity: flow.index === index ? 1 : 0.14,
      }}
    />
  );
}

// The centred cover's badges once it rests: "Playing" on the album playing,
// and a play button that pops in on its corner.
function Badges() {
  return (
    <div
      class={flow.sliding ? "badges flow-reveal" : "badges"}
      style={{ opacity: flow.settled && !flow.entering ? 1 : 0, left: FLOW_CX - FLOW_BIG / 2, top: FLOW_CY - FLOW_BIG / 2, width: FLOW_BIG, height: FLOW_BIG }}
    >
      <div class={flow.settled && !flow.entering && flow.restingAlbum === player.album ? "playing-badge visible-playing" : "playing-badge hidden-playing"}>
        <MiniEq playing={flow.restingAlbum === player.album && player.playing} />
        <span class="t-caption c-text">Playing</span>
      </div>
      <div class={flow.settled && !flow.entering ? "play-badge visible-play" : "play-badge"} style={{ left: FLOW_BIG - 44, top: FLOW_BIG - 44, backgroundColor: tint.accent }}>
        <img class="play-icon" src="icons/play-small.png" />
      </div>
    </div>
  );
}

// The library as a cover flow: swipe with momentum, tap a side cover to bring
// it over, tap the centred one to play it (its cover flies into Now Playing).
// The touch layer is last so it is topmost.
export function BrowseScreen() {
  return (
    <div class="screen" style={{ backgroundColor: tint.bg }}>
      <div
        class={`browse-halo halo-${flow.restingAlbum + 1}${flow.sliding ? " flow-reveal" : ""}`}
        style={{ left: FLOW_CX - 160, top: FLOW_CY - 160, opacity: flow.settled ? 1 : 0 }}
      />

      <div class="stage" style={{ width: W, height: H }}>
        {flow.slots.map((slot) => (
          <div
            class={slotClass(slot.offset)}
            style={{
              "--cover-pose": slot.transform,
              "--cover-dim": slot.dim,
              left: FLOW_CX - FLOW_BIG / 2,
              top: FLOW_CY - FLOW_BIG / 2,
              width: FLOW_BIG,
              height: FLOW_BIG,
            }}
          >
            <img class={flow.sliding ? "cover-img flow-art flow-slide" : "cover-img flow-art"} src={slot.src} />
            <div class={flow.sliding ? "slot-veil flow-slide" : "slot-veil"} />
          </div>
        ))}
        <Badges />
      </div>

      <div class="round glass" style={{ left: PAD, top: PAD }} onClick={() => showNow()}>
        <img src="icons/back.png" />
      </div>
      <span class="t-strong browse-head enter-1" style={{ left: HEAD_X, top: HEAD_Y }}>
        Library
      </span>

      <div class="browse-copy" style={{ top: FLOW_COPY_Y, width: W }}>
        <div class="copy">
          <span class={flow.flip ? "t-title copy-a" : "t-title copy-b"}>{flow.title}</span>
          <span class={flow.flip ? "t-body copy-a" : "t-body copy-b"}>{flow.meta}</span>
        </div>
      </div>

      <div class="dots" style={{ top: FLOW_DOTS_Y, width: W }}>
        <Dot index={0} />
        <Dot index={1} />
        <Dot index={2} />
        <Dot index={3} />
        <Dot index={4} />
        <Dot index={5} />
      </div>

      <div
        class="browse-touch"
        style={{ top: FLOW_TOUCH_Y, width: W, height: FLOW_TOUCH_H }}
        onPointerDown={(event) => flow.down(event.clientX)}
        onPointerMove={(event) => flow.move(event.clientX)}
        onPointerUp={() => release()}
        onClick={() => click()}
      />
    </div>
  );
}
