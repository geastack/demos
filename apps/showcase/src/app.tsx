import { ReactiveComponent } from "@geastack/core";
import "./styles/app.css";
import { App as EmberApp } from "./apps/ember/app";
import { App as NeonApp } from "./apps/neon/app";
import { App as NimbusApp } from "./apps/nimbus/app";
import { App as SonoraApp } from "./apps/sonora/app";
import { App as WanderApp } from "./apps/wander/app";
import { EMBER, key, NEON, NIMBUS, SONORA, showcase, WANDER } from "./showcase";

const W = window.innerWidth;
const H = window.innerHeight;

// Only the app on screen is mounted (showcase.ts); switching unmounts it.
export class App extends ReactiveComponent {
  template() {
    return (
      <div class="sc-root" style={{ width: W, height: H }} onKeyDown={(event) => key(event.keyCode)}>
        {showcase.current === NEON ? <NeonApp /> : null}
        {showcase.current === EMBER ? <EmberApp /> : null}
        {showcase.current === SONORA ? <SonoraApp /> : null}
        {showcase.current === WANDER ? <WanderApp /> : null}
        {showcase.current === NIMBUS ? <NimbusApp /> : null}
      </div>
    );
  }
}
