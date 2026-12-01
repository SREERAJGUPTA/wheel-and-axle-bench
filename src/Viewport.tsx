import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box, Hand, RotateCcw } from "lucide-react";
import { benchStatus, type Bench } from "./physics";
import type { FrameSink, StudioOptions, mountStudio } from "./scene/renderer";
import { Projection } from "./Projection";
import { useBench } from "./react-bench";

type Props = {
  bench: Bench;
  options: StudioOptions;
  inside: boolean;
  onFailure: () => void;
  steering: ReactNode;
  onFrame?: FrameSink;
};

function Status({ bench }: { bench: Bench }) {
  const state = useBench(bench);
  const text = benchStatus(state);
  return <span className={`stage-state ${text === "Winding" || text === "Controlled return" ? "moving" : ""}`}>
    <i/>{text}
  </span>;
}

function StartHint({ bench, tip }: { bench: Bench; tip: boolean }) {
  const { hasTurned } = useBench(bench);
  if (hasTurned) return null;
  return <div className={tip ? "drag-help glass" : "grip-reticle"}>
    {tip ? <><Hand size={16}/> <span>Drag the brass handle</span></> : <div/>}
  </div>;
}

export function Viewport({ bench, options, inside, onFailure, steering, onFrame }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const controller = useRef<ReturnType<typeof mountStudio> | null>(null);
  const current = useRef(options);
  current.current = options;
  const [ready, setReady] = useState(false);
  const [compact, setCompact] = useState(false);
  const failed = useRef(false);
  const needsStudio = options.view !== "projection";
  const projectionActive = !needsStudio || !ready;

  useEffect(() => {
    if (!host.current) return;
    const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width < 560));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!needsStudio || controller.current || failed.current) return;
    let active = true;
    const fail = () => {
      failed.current = true;
      setReady(false);
      onFailure();
    };
    void import("./scene/renderer").then((module) => {
      if (!active || !host.current || !hint.current) return;
      controller.current = module.mountStudio(host.current, hint.current, bench, () => current.current, fail, onFrame);
      const reveal = () => {
        if (!active || failed.current) return;
        if (bench.get().phase === "drag") requestAnimationFrame(reveal);
        else setReady(true);
      };
      reveal();
    }).catch(() => { if (active) fail(); });
    return () => { active = false; };
  }, [bench, needsStudio, onFailure, onFrame]);

  useEffect(() => () => controller.current?.dispose(), []);

  return (
    <div className={`stage ${projectionActive ? "is-projection" : ""} ${inside ? "inside" : ""}`}>
      <div className={`scene-host ${projectionActive ? "hidden-scene" : ""}`} ref={host}/>
      {projectionActive && <Projection bench={bench} inside={inside} draft={options.draft} compact={compact}/>}
      <div className="hint-anchor" ref={hint}>{!projectionActive && <StartHint bench={bench} tip={false}/>}</div>
      <div className="stage-top">
        <div className="glass stage-tag">{projectionActive ? <Box size={15}/> : <span className="windlass-mark"/>}<span>{projectionActive ? "Orthographic view" : "Windlass"}</span></div>
        {steering}
      </div>
      <div className="stage-bottom">
        <StartHint bench={bench} tip/>
        <div className="stage-bottom-right">
          <Status bench={bench}/>
          {!projectionActive && <button className="glass button-icon home-view" type="button" aria-label="Reset camera" title="Reset camera" onClick={() => controller.current?.home()}>
            <RotateCcw size={16}/>
          </button>}
        </div>
      </div>
    </div>
  );
}
