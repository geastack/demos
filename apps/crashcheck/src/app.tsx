import { ReactiveComponent, Store } from "@geastack/core";

class CrashStore extends Store {
  mode = "";
}

const state = new CrashStore();
state.mode = crashcheckStart();
setTimeout(() => crashcheckFrame(), 500);

export class App extends ReactiveComponent {
  template() {
    return (
      <div style={{ width: window.innerWidth, height: window.innerHeight, backgroundColor: "#201013", padding: 40 }}>
        <span style={{ color: "#ff8a79", fontSize: 26, fontFamily: "Barlow SC B" }}>Crash Check</span>
        <span style={{ color: "#e6c9d0", fontSize: 16, fontFamily: "Barlow SC M", marginTop: 12 }}>{`mode: ${state.mode}`}</span>
      </div>
    );
  }
}
