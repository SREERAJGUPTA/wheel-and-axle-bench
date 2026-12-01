import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createRoot } from "react-dom/client";
import { Box, Layers3, Maximize, Minus, Plus, RotateCcw, Volume2, VolumeX } from "lucide-react";
import dmSans from "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2?url";
import fraunces from "@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2?url";
import { makeSound } from "./audio";
import { CompareShelf, GaugePanel, GuidePanel, Inspector, PathsPanel, SetupPanel, type Panel } from "./Panels";
import { Bench, TURN, type Settings, type Trial } from "./physics";
import { Viewport } from "./Viewport";
import type { FrameSink, StudioOptions } from "./scene/renderer";
import "./style.css";

for (const [name, url] of [["DM Sans", dmSans], ["Fraunces", fraunces]]) {
  const font = new FontFace(name, `url(${url}) format("woff2")`, { weight: "100 1000", display: "swap" });
  document.fonts.add(font);
  void font.load().catch(() => {});
}

const params = new URLSearchParams(location.search);
const diagnostics = params.has("diagnostics");
type Samples = Record<"turn" | "cutaway", { interval: number; cpu: number }[]>;
const fine = TURN / 72;

function percentile(xs: number[], p: number) {
  const sorted = xs.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)]?.toFixed(1) ?? "—";
}

function Diagnostics({ frames }: { frames: Samples }) {
  const [result, setResult] = useState("");
  const sample = () => {
    setResult((["turn", "cutaway"] as const).map((mode) => {
      const measurements = frames[mode];
      const times = measurements.map((entry) => entry.interval);
      return `${mode} · ${times.length} frames · p50 ${percentile(times, 0.5)} ms · p95 ${percentile(times, 0.95)} ms · draw CPU p95 ${percentile(measurements.map((entry) => entry.cpu), 0.95)} ms`;
    }).join("\n"));
  };
  return <details className="diagnostics"><summary>Frame diagnostics</summary><div className="diagnostics-controls">
    <button className="button secondary" type="button" onClick={sample}>Read frame times</button>
    <button className="button secondary" type="button" onClick={() => { frames.turn.length = 0; frames.cutaway.length = 0; setResult(""); }}>Clear samples</button>
    </div><pre>{result}</pre></details>;
}

function App() {
  const bench = useMemo(() => new Bench(), []);
  const [panel, setPanel] = useState<Panel>("gauge");
  const [inside, setInside] = useState(false);
  const [unwrapped, setUnwrapped] = useState(false);
  const [projection, setProjection] = useState(params.get("view") === "2d");
  const [failed, setFailed] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [narrow, setNarrow] = useState(() => matchMedia("(max-width: 690px), (pointer: coarse)").matches);
  const [sound, setSound] = useState(false);
  const [draft, setDraft] = useState<Settings | null>(null);
  const [trials, setTrials] = useState<Trial[]>([]);
  const [lossDemo, setLossDemo] = useState(0);
  const soundControl = useRef<(() => void) | null>(null);
  const benchElement = useRef<HTMLDivElement>(null);
  const frames = useRef<Samples>({ turn: [], cutaway: [] });
  const effectiveProjection = projection || failed;
  const high = !narrow && params.get("quality") !== "low";
  const view = effectiveProjection ? "projection" : inside ? "inside" : "operate";
  const options: StudioOptions = useMemo(() => ({ view, high, reduced, draft: panel === "setup" ? draft : null }),
    [view, high, reduced, panel, draft]);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const layout = matchMedia("(max-width: 690px), (pointer: coarse)");
    const onMotion = () => { setReduced(motion.matches); bench.setReducedMotion(motion.matches); };
    const onLayout = () => setNarrow(layout.matches);
    onMotion();
    motion.addEventListener("change", onMotion);
    layout.addEventListener("change", onLayout);
    return () => {
      motion.removeEventListener("change", onMotion);
      layout.removeEventListener("change", onLayout);
      soundControl.current?.();
      bench.brake();
    };
  }, [bench]);

  const onFailure = useCallback(() => setFailed(true), []);
  const recordFrames: FrameSink = useCallback((mode, interval, cpu) => {
    const bucket = frames.current[mode];
    if (bucket.length < 1400) bucket.push({ interval, cpu });
  }, []);

  function toggleSound() {
    if (soundControl.current) {
      soundControl.current();
      soundControl.current = null;
      setSound(false);
    } else {
      try {
        soundControl.current = makeSound(bench);
        setSound(true);
      } catch {
        setSound(false);
      }
    }
  }

  function toggleInside() {
    if (inside) setPanel(panel === "paths" ? "gauge" : panel);
    else setPanel("paths");
    setInside(!inside);
  }

  function changePanel(value: Panel) {
    setPanel(value);
    if (value !== "setup") setDraft(null);
  }

  function configure(settings: Settings) {
    bench.configure(settings);
    setDraft(null);
    setUnwrapped(false);
  }

  function runDemo(settings: Settings, angle: number, openLoss?: boolean) {
    configure(settings);
    setPanel("gauge");
    if (openLoss) setLossDemo((value) => value + 1);
    bench.advanceTo(angle);
    benchElement.current?.scrollIntoView({ behavior: reduced ? "instant" : "smooth", block: "nearest" });
  }

  function keyTurn(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      bench.step((event.key === "ArrowRight" ? 1 : -1) * fine * (event.shiftKey ? 3 : 1));
    } else if (event.key === "Escape") {
      bench.brake();
    }
  }

  const isFullScreenAvailable = document.fullscreenEnabled;
  return <>
    <header className="topbar">
      <div className="top-inner">
        <div className="brand"><img src={import.meta.env.BASE_URL + "sakura.svg"} width="34" height="34" alt=""/>
          <div><span>Sakura Atelier</span><small>The Mechanics Workshop</small></div>
        </div>
        <div className="top-actions">
          <button className={`button toolbar-action ${effectiveProjection ? "toolbar-on" : ""}`} type="button"
            aria-pressed={effectiveProjection} aria-label="Projection view" title="Projection view" disabled={failed}
            onClick={() => setProjection(!projection)}><Box size={17}/><span>Projection view</span></button>
          <button className="button button-icon toolbar-action" type="button" aria-pressed={sound} aria-label={sound ? "Mute sound" : "Enable sound"} title={sound ? "Mute sound" : "Enable sound"}
            onClick={toggleSound}>{sound ? <Volume2 size={19}/> : <VolumeX size={19}/>}</button>
          {isFullScreenAvailable && <button className="button button-icon toolbar-action fullscreen" type="button" aria-label="Toggle fullscreen" title="Toggle fullscreen"
            onClick={() => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); }}><Maximize size={17}/></button>}
        </div>
      </div>
    </header>

    <main className="page">
      <section className="intro">
        <div className="eyebrow"><i/> Simple machines</div>
        <h1>Wheel &amp; Axle <em>Bench</em></h1>
        <p>Turn the handle and feel how a simple machine trades force for distance.</p>
      </section>
      <div className="bench-layout" ref={benchElement}>
        <section className="instrument" aria-label="Windlass bench">
          <Viewport bench={bench} options={options} inside={inside} onFailure={onFailure} onFrame={diagnostics ? recordFrames : undefined}
            steering={<button type="button" className={`glass button cutaway ${inside ? "cutaway-active" : ""}`} aria-pressed={inside} onClick={toggleInside}>
              <Layers3 size={17}/><span>{inside ? "Close cutaway" : "See Inside"}</span></button>}/>
          <div className="turn-rail" onKeyDown={keyTurn}>
            <div className="turn-caption">
              <strong>Turn</strong><span>Drag the handle or step the wheel</span>
            </div>
            <div className="turn-buttons" aria-label="Turn controls">
              <div className="fine-buttons">
                <button type="button" className="button secondary fine-button" aria-label="Turn backward 5 degrees" title="Turn backward 5 degrees" onClick={() => bench.step(-fine)}><Minus size={15}/><span>5°</span></button>
                <button type="button" className="button secondary fine-button" aria-label="Turn forward 5 degrees" title="Turn forward 5 degrees" onClick={() => bench.step(fine)}><Plus size={15}/><span>5°</span></button>
              </div>
              <button type="button" className="button secondary" onClick={() => bench.advanceBy(TURN / 4)}>¼ turn</button>
              <button type="button" className="button primary one-turn" onClick={() => bench.advanceBy(TURN)}>1 turn</button>
              <button type="button" className="button button-icon reset-button" title="Reset the shaft and load" aria-label="Reset rig"
                onClick={() => { bench.zero(); setUnwrapped(false); }}><RotateCcw size={17}/><span>Reset</span></button>
            </div>
          </div>
          {failed && <p className="fallback-note">The bench is running in interactive projection view.</p>}
        </section>
        <Inspector panel={panel} setPanel={changePanel} inside={inside}>
          {panel === "gauge" && <GaugePanel bench={bench} showGuide={() => changePanel("guide")} revealLoss={lossDemo}/>}
          {panel === "setup" && <SetupPanel bench={bench} draft={draft} mutate={setDraft} apply={() => { if (draft) configure(draft); }}/>}
          {panel === "paths" && <PathsPanel bench={bench} unwrapped={unwrapped} setUnwrapped={setUnwrapped} reduced={reduced}/>}
          {panel === "guide" && <GuidePanel bench={bench}/>}
        </Inspector>
      </div>
      <CompareShelf bench={bench} trials={trials} capture={() => {
        const trial = bench.capture();
        if (trial) setTrials((values) => [...values, trial]);
      }} remove={(id) => setTrials((values) => values.filter((trial) => trial.id !== id))} demo={runDemo}/>
      {diagnostics && <Diagnostics frames={frames.current}/>}
      <footer><span>Sakura Atelier</span><span>The Mechanics Workshop</span></footer>
    </main>
  </>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Bench root not found");
createRoot(root).render(<App/>);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const url = new URL(import.meta.env.BASE_URL + "sw.js", location.href);
    void navigator.serviceWorker.register(url).catch(() => {});
  });
}
