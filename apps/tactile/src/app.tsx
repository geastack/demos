import { ReactiveComponent } from "@geastack/core";
import "./styles/app.css";
import { BAR_GAP, BAR_W, BARS, CX, CY, H, tactile, W, WAVE_H } from "./stores/tactile";

const GLOW = 300;
const ARROW = 52;
const ARROW_DX = 128;
const PLAY = 92;
const WAVE_W = BARS * BAR_W + (BARS - 1) * BAR_GAP;

// One screen: the ring sets the strength (drag it or turn the knob), the
// arrows pick the pattern, the button plays it on a loop. The glow behind
// everything follows the motor while it runs.
export class App extends ReactiveComponent {
  template() {
    return (
      <div
        class="app"
        style={{ width: W, height: H }}
        onPointerDown={(event) => tactile.point(event.clientX, event.clientY, true)}
        onPointerMove={(event) => tactile.point(event.clientX, event.clientY, false)}
        onPointerUp={() => tactile.release()}
        onRotary={(event) => tactile.turn(event.delta)}
      >
        <div
          class="glow"
          style={{ left: CX - GLOW / 2, top: CY - GLOW / 2 - 40, width: GLOW, height: GLOW, opacity: tactile.glow }}
        />

        {tactile.dots.map((dot) => (
          <div
            class="dot"
            style={{
              left: dot.left,
              top: dot.top,
              width: dot.size,
              height: dot.size,
              borderRadius: dot.size / 2,
              backgroundColor: dot.color,
            }}
          />
        ))}

        <div class="row" style={{ top: CY - 152, width: W }}>
          <span class="t-label">STRENGTH</span>
        </div>
        <div class="row readout" style={{ top: CY - 134, width: W }}>
          <span class="t-hero">{tactile.strengthText}</span>
          <span class="t-unit">%</span>
        </div>

        <div class="round arrow" style={{ left: CX - ARROW_DX - ARROW / 2, top: CY - 22 - ARROW / 2 }} onClick={() => tactile.choose(-1)}>
          <img src="icons/prev.png" />
        </div>
        <div class="round arrow" style={{ left: CX + ARROW_DX - ARROW / 2, top: CY - 22 - ARROW / 2 }} onClick={() => tactile.choose(1)}>
          <img src="icons/next.png" />
        </div>
        <div class="row" style={{ top: CY - 44, width: W }} onClick={() => tactile.choose(1)}>
          <span class="t-title">{tactile.name}</span>
        </div>
        <div class="row" style={{ top: CY + 4, width: W }}>
          <span class="t-caption">{tactile.blurb}</span>
        </div>

        <div class="wave" style={{ left: CX - WAVE_W / 2, top: CY + 40, width: WAVE_W, height: WAVE_H }}>
          {tactile.bars.map((bar) => (
            <div class={bar.cls} style={{ width: BAR_W, height: bar.height, marginTop: WAVE_H - bar.height }} />
          ))}
        </div>

        <div
          class={tactile.playing ? "play play-on" : "play"}
          style={{ left: CX - PLAY / 2, top: CY + 104, width: PLAY, height: PLAY }}
          onClick={() => tactile.toggle()}
        >
          {tactile.playing ? <img src="icons/stop.png" /> : <img class="play-icon" src="icons/play.png" />}
        </div>
      </div>
    );
  }
}
