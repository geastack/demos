import { ReactiveComponent, Store } from "@geastack/core";

class LeakStore extends Store {
  report = "";
}

const leaks = new LeakStore();
leaks.report = leakcheckLeakAll();

export class App extends ReactiveComponent {
  template() {
    return (
      <div style={{ width: window.innerWidth, height: window.innerHeight, backgroundColor: "#101320", padding: 40 }}>
        <span style={{ color: "#ffd479", fontSize: 26, fontFamily: "Barlow SC B" }}>Leak Check</span>
        <span style={{ color: "#c9d0e6", fontSize: 16, fontFamily: "Barlow SC M", whiteSpace: "pre", marginTop: 12 }}>{leaks.report}</span>
      </div>
    );
  }
}
