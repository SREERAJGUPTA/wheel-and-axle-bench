import { useEffect, useRef, useState, type ReactNode } from "react";
import { AudioLines, ChevronDown, CircleHelp, Columns2, CornerDownRight, Gauge, Plus, ScanLine, Settings2, X } from "lucide-react";
import { angleLimit, DEFAULT_SETTINGS, DRUM_SIZES, EPSILON, GRIP_PHASE, LOADS, measure, radii, TURN, WHEEL_SIZES, type Bench, type Settings, type Trial } from "./physics";
import { tracedArc } from "./Projection";
import { cm, degrees, force, joules, useBench } from "./react-bench";
import { INDEX_PHASE } from "./spatial";

export type Panel = "gauge" | "setup" | "paths" | "guide";

function Stat({ label, value, unit, className }: { label: string; value: string | number; unit?: string; className?: string }) {
  return <div className={`stat ${className ?? ""}`}><span>{label}</span><div>{value}{unit && <small>{unit}</small>}</div></div>;
}

export function Inspector({ panel, setPanel, inside, children }: {
  panel: Panel; setPanel: (panel: Panel) => void; inside: boolean; children: ReactNode;
}) {
  return <aside className={`inspector inspector-${panel}`} aria-label="Bench controls and measurements">
    <div className="inspector-tabs" aria-label="Bench panels">
      <button type="button" className={panel === "gauge" ? "selected" : ""} aria-pressed={panel === "gauge"} onClick={() => setPanel("gauge")}><Gauge size={16}/> Gauge</button>
      <button type="button" className={panel === "setup" ? "selected" : ""} aria-pressed={panel === "setup"} onClick={() => setPanel("setup")}><Settings2 size={16}/> Change Radius</button>
      {inside && <button type="button" className={panel === "paths" ? "selected" : ""} aria-pressed={panel === "paths"} onClick={() => setPanel("paths")}><ScanLine size={16}/> Paths</button>}
      <button type="button" className={`guide-tab ${panel === "guide" ? "selected" : ""}`} aria-label="How It Works" aria-pressed={panel === "guide"} title="How It Works" onClick={() => setPanel("guide")}><CircleHelp size={20}/></button>
    </div>
    <div className="panel-scroll">{children}</div>
  </aside>;
}

export function GaugePanel({ bench, showGuide, revealLoss }: { bench: Bench; showGuide: () => void; revealLoss: number }) {
  const work = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (revealLoss && work.current) work.current.open = true; }, [revealLoss]);
  const state = useBench(bench);
  const { settings, angle, liftRadians, returnRadians, direction } = state;
  const data = measure(settings, angle, liftRadians);
  const angleDegrees = degrees(angle);
  const dialAngle = -115 + (angle % TURN) / TURN * 230;
  const readForce = force(data.effort);
  const forwardDrive = settings.drive === "wheel";
  return <div className="panel gauge-panel">
    <div className="measure-title"><h2>Measurements</h2><span className="small-pill"><i/>{settings.loss > 0 ? "With losses" : "Ideal rig"}</span></div>
    <div className="effort-meter">
      <div>
        <p>Required effort</p>
        <div className="force-number" data-testid="effort">{readForce}<small>N</small></div>
        <span className="muted">for a steady lift</span>
      </div>
      <svg viewBox="0 0 94 91" className="gauge-dial" role="img" aria-label={`Shaft angle ${angleDegrees.toFixed(1)} degrees`}>
        <path d="M20 69A35 35 0 1 1 74 69" stroke="#cfbc9b" strokeWidth="1.5" fill="none"/>
        {Array.from({ length: 13 }, (_, index) => <path key={index} d={index % 3 ? "M47 13v4" : "M47 12v7"} transform={`rotate(${-120 + index * 20} 47 48)`} stroke={index % 3 ? "#c9b28b" : "#876846"} strokeWidth="1.3"/>)}
        <path d="M47 51V22" transform={`rotate(${dialAngle} 47 48)`} fill="none" stroke="#8a5159" strokeWidth="2.5" strokeLinecap="round"/>
        <circle cx="47" cy="48" r="4.5" fill="#87555b"/><circle cx="47" cy="48" r="1.75" fill="#f7e8d1"/>
        <text x="47" y="72" textAnchor="middle">ANGLE</text>
      </svg>
    </div>
    <div className="metrics">
      <Stat label="Shaft rotation" value={angleDegrees.toFixed(1)} unit="°"/>
      <Stat label="Load rise" value={cm(data.rise)} unit="cm"/>
      <Stat label="Hand travel" value={cm(data.handTravel)} unit="cm"/>
      <Stat label="Ideal advantage" value={data.ratio.toFixed(2)} unit="×"/>
    </div>
    <div className="drive-note">
      <span className="drive-glyph"><CornerDownRight size={17}/></span>
      <div><strong>{forwardDrive ? "Wheel drives axle" : "Axle drives wheel"}</strong>
      <span>{cm(data.input)} cm input · {cm(data.output)} cm output</span></div>
    </div>
    <details className="work-details" ref={work}>
      <summary><AudioLines size={16}/><span>Work &amp; resistance</span><ChevronDown size={16}/></summary>
      <div className="loss-fields">
        <label className="slider-label" htmlFor="resistance"><span>Bearing resistance</span><strong>{settings.loss.toFixed(2)} N·m</strong></label>
        <input id="resistance" type="range" min="0" max="1.2" step="0.02" value={settings.loss}
          onChange={(event) => bench.setLoss(event.currentTarget.valueAsNumber)}/>
        <p className="micro">Changing resistance starts a fresh work measurement at this height.</p>
        <div className="comparison-effort">
          <Stat label="Ideal effort" value={force(data.idealEffort)} unit="N"/>
          <Stat label="Practical effort" value={readForce} unit="N"/>
        </div>
        <div className="work-list">
          <p className="work-stroke">{direction === "down" && liftRadians > EPSILON ? "Last upward stroke" : "Upward stroke"}</p>
          <div><span>Input work</span><strong>{joules(data.inputWork)} J</strong></div>
          <div><span>Useful work</span><strong>{joules(data.usefulWork)} J</strong></div>
          <div><span>Dissipated energy</span><strong>{joules(data.lostWork)} J</strong></div>
          <div><span>Efficiency</span><strong>{data.efficiency === null ? "—" : (data.efficiency * 100).toFixed(2) + "%"}</strong></div>
        </div>
        {direction === "down" && <p className="micro">Controlled return · {cm(data.output * returnRadians)} cm paid out</p>}
      </div>
    </details>
    <button className="text-button guide-link" type="button" onClick={showGuide}>How It Works</button>
  </div>;
}

function RadiusSelect({ label, value, sizes, min, max, change }: {
  label: string; value: number; sizes: readonly number[]; min: number; max: number; change: (r: number) => void;
}) {
  const id = label.toLowerCase().replace(" ", "-");
  return <fieldset className="radius-field">
    <legend>{label}</legend>
    <div className="slider-buttons">
      {sizes.map((size) => <button key={size} className={value === size ? "picked" : ""} type="button" aria-pressed={value === size} onClick={() => change(size)}>{cm(size, size === 0.055 ? 1 : 0)} cm</button>)}
    </div>
    <label className="slider-label" htmlFor={id}><span>Adjust radius</span><strong>{cm(value)} cm</strong></label>
    <input id={id} type="range" min={min * 1000} max={max * 1000} step="1" value={Math.round(value * 1000)}
      aria-valuetext={`${cm(value)} centimetres`} onChange={(event) => change(event.currentTarget.valueAsNumber / 1000)}/>
    {label === "Wheel radius" && <p className="micro diameter-label">Wheel diameter {cm(value * 2)} cm</p>}
  </fieldset>;
}

export function SetupPanel({ bench, draft, mutate, apply }: {
  bench: Bench; draft: Settings | null; mutate: (settings: Settings) => void; apply: () => void;
}) {
  const state = useBench(bench);
  const settings = draft ?? state.settings;
  const edited = Object.entries(settings).some(([key, value]) => value !== state.settings[key as keyof Settings]);
  const props = { settings, change: <K extends keyof Settings>(key: K, value: Settings[K]) => mutate({ ...settings, [key]: value }) };
  return <div className="panel setup-panel">
    <h2>Change Radius</h2>
    <RadiusSelect label="Wheel radius" value={settings.wheel} sizes={WHEEL_SIZES} min={0.1} max={0.23} change={(value) => props.change("wheel", value)}/>
    <RadiusSelect label="Drum radius" value={settings.drum} sizes={DRUM_SIZES} min={0.025} max={0.065} change={(value) => props.change("drum", value)}/>
    <label className="field-label">Drive direction
      <select value={settings.drive} onChange={(event) => props.change("drive", event.currentTarget.value as Settings["drive"])}>
        <option value="wheel">Wheel drives axle</option><option value="axle">Axle drives wheel</option>
      </select>
    </label>
    <label className="field-label">Load weight
      <select value={settings.weight} onChange={(event) => props.change("weight", Number(event.currentTarget.value))}>
        {LOADS.map((weight) => <option key={weight} value={weight}>{weight} N</option>)}
      </select>
    </label>
    <button type="button" className="button primary wide" disabled={!edited} onClick={apply}>Apply &amp; zero the rig</button>
    <p className="micro setup-note">{edited ? "Dashed rings preview the new radii. Applying starts a fresh measurement." : "New settings start a fresh measurement."}</p>
  </div>;
}

function ArcSample({ wheel, drum, angle }: { wheel: number; drum: number; angle: number }) {
  const size = 54;
  const small = size * drum / wheel;
  const end = INDEX_PHASE + angle;
  return <svg className="path-plot" viewBox="0 0 280 135" role="img" aria-label="Two points sweep the same angle on concentric circles">
    <path d="M60 67h160M140 5v124" stroke="#c9ba9e" strokeWidth="1" strokeDasharray="2 5"/>
    {[{ radius: size, tint: "#ae7427" }, { radius: small, tint: "#368170" }].map(({ radius, tint }) => <g key={tint}>
      <circle cx="140" cy="67" r={radius} stroke={tint} strokeOpacity=".34" strokeDasharray="3 4" fill="none"/>
      <path d={tracedArc(140, 67, radius, angle)} stroke={tint} strokeWidth="3" strokeLinecap="round" fill="none"/>
      <circle cx={140 + radius * Math.cos(end)} cy={67 - radius * Math.sin(end)} r="4.5" fill={tint} stroke="#fcf7eb" strokeWidth="1.5"/>
    </g>)}
    <circle cx="140" cy="67" r="2.8" fill="#625645"/>
  </svg>;
}

function Bands({ wheel, drum, angle, scale, reduced }: { wheel: number; drum: number; angle: number; scale: number; reduced: boolean }) {
  const [progress, setProgress] = useState(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) { setProgress(1); return; }
    let frame = 0;
    const started = performance.now();
    const animate = (now: number) => {
      const t = Math.min(1, (now - started) / 740);
      setProgress(t * t * (3 - 2 * t));
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [reduced]);
  const start = 43;
  const maxX = 250;
  const multiplier = (maxX - start) / scale;
  const lengthLabel = (x: number) => (x * 100).toFixed(0);
  return <svg className="path-plot bands" viewBox="0 0 280 135" role="img" aria-label="Wheel and axle distances unwrapped on the same scale">
    <g opacity={Math.max(0, progress * 1.5 - 0.45)}>
      {[0, 1, 2, 3, 4].map((tick) => {
        const x = start + (maxX - start) * tick / 4;
        return <g key={tick}>
          <path d={`M${x} 17V109`} stroke="#b5a589" strokeDasharray="2 5"/>
          <text x={x} y="125" textAnchor="middle">{lengthLabel(scale * tick / 4)}</text>
        </g>;
      })}
      <text x="266" y="125" textAnchor="middle">cm</text>
    </g>
    {[{ radius: wheel, tint: "#b17a2c", y: 36 }, { radius: drum, tint: "#368170", y: 86 }].map(({ radius, tint, y }) => {
      const len = radius * angle * multiplier;
      const curvature = Math.min(TURN, angle) * (1 - progress);
      const curveStart = start + (1 - progress) * 70;
      const line = Array.from({ length: 65 }, (_, i) => {
        const fraction = i / 64;
        const theta = curvature * fraction;
        const x = curveStart + (curvature > 0.001 ? Math.sin(theta) * len / curvature : len * fraction);
        const bottom = y + (curvature > 0.001 ? (1 - Math.cos(theta)) * len / curvature : 0) * 0.46;
        return `${x.toFixed(2)},${bottom.toFixed(2)}`;
      }).join(" ");
      return <g key={tint}><path d={`M${start} ${y}H${maxX}`} stroke={tint} opacity={0.20 * progress} strokeWidth="8" strokeLinecap="round"/>
        <polyline points={line} stroke={tint} strokeWidth={4 + 4 * progress} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      </g>;
    })}
  </svg>;
}

export function PathsPanel({ bench, unwrapped, setUnwrapped, reduced }: {
  bench: Bench; unwrapped: boolean; setUnwrapped: (value: boolean) => void; reduced: boolean;
}) {
  const { angle, settings } = useBench(bench);
  const data = measure(settings, angle, 0);
  const scale = settings.wheel * Math.max(TURN, angleLimit(settings));
  const waiting = !unwrapped && angle + EPSILON < TURN / 2;
  return <div className="panel path-panel">
    <h2>Same Angle,<br/>Two Distances</h2>
    <p className="muted path-intro">Follow the two index marks as you turn the handle.</p>
    {unwrapped ? <Bands wheel={settings.wheel} drum={settings.drum} angle={angle} scale={scale} reduced={reduced}/>
      : <ArcSample wheel={settings.wheel} drum={settings.drum} angle={angle}/>}
    <div className="path-angle"><span>Shared angle</span><strong>{degrees(angle).toFixed(1)}° <small>· {angle.toFixed(2)} rad</small></strong></div>
    <div className="path-values">
      <div><span><i/>Wheel <small>r = {cm(settings.wheel)} cm</small></span><strong>{cm(data.wheelArc, 2)} cm</strong></div>
      <div><span><i/>Axle <small>r = {cm(settings.drum)} cm</small></span><strong>{cm(data.drumArc, 2)} cm</strong></div>
    </div>
    <button type="button" disabled={waiting} className="button primary wide" onClick={() => setUnwrapped(!unwrapped)}>
      <Columns2 size={16}/>{unwrapped ? "Show the arcs" : "Unwrap the Paths"}
    </button>
    <p className="micro">{unwrapped ? "Both bands share one ruler. Turn backward to shorten them." : waiting ? "Turn at least half a revolution to unwrap the paths." : "Compare the two arcs on a straight ruler."}</p>
  </div>;
}

function ForceDiagram({ settings }: { settings: Settings }) {
  const data = measure(settings, 0, 0);
  const radius = 45;
  const small = radius * settings.drum / settings.wheel;
  const input = settings.drive === "wheel" ? radius : small;
  const output = settings.drive === "wheel" ? small : radius;
  const x = 91; const y = 79;
  const handleX = x + input * Math.cos(GRIP_PHASE);
  const handleY = y - input * Math.sin(GRIP_PHASE);
  const lineX = x + output;
  const endX = handleX - 25 * Math.sin(GRIP_PHASE);
  const endY = handleY - 25 * Math.cos(GRIP_PHASE);
  return <svg viewBox="0 0 300 176" className="force-diagram" role="img" aria-label="Tangential effort at the handle, tension downward on the drum, and tension up and weight down on the load">
    <defs>
      <marker id="force-arrow-plum" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="#965060"/></marker>
      <marker id="force-arrow-teal" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="#347567"/></marker>
    </defs>
    <circle cx={x} cy={y} r={radius} fill="none" stroke="#9f764c" strokeWidth="2.7"/>
    <circle cx={x} cy={y} r={small} fill="#dcc9aa" stroke="#765c42" strokeWidth="1.6"/>
    <path d={`M${x} ${y}L${handleX} ${handleY} M${x} ${y}H${lineX}`} stroke="#765c42" strokeWidth="1" strokeDasharray="3 3"/>
    <circle cx={x} cy={y} r="3" fill="#48483d"/>
    <circle cx={handleX} cy={handleY} r="3.5" fill="#ad7737"/>
    <path d={`M${handleX} ${handleY}L${endX} ${endY}`} stroke="#965060" strokeWidth="2.4" markerEnd="url(#force-arrow-plum)"/>
    <text x={endX + 6} y={endY - 3} className="diagram-plum">Effort</text>
    <path d={`M${lineX} ${y}v27`} stroke="#347567" strokeWidth="2.2" markerEnd="url(#force-arrow-teal)"/>
    <text x={lineX + 8} y={y + 33} className="diagram-teal">T on drum</text>
    <rect x="205" y="75" width="25" height="25" rx="4" fill="#b89153"/>
    <text x="217.5" y="92" textAnchor="middle" className="diagram-weight">{settings.weight}</text>
    <path d="M217.5 75V38" stroke="#347567" strokeWidth="2.2" markerEnd="url(#force-arrow-teal)"/>
    <text x="228" y="45" className="diagram-teal">T on load</text>
    <path d="M217.5 100v38" stroke="#965060" strokeWidth="2.2" markerEnd="url(#force-arrow-plum)"/>
    <text x="228" y="143" className="diagram-plum">Weight</text>
    <text x="8" y="161" className="diagram-caption">rᵢₙ {cm(data.input)} cm  ·  rₒᵤₜ {cm(data.output)} cm</text>
  </svg>;
}

export function GuidePanel({ bench }: { bench: Bench }) {
  const state = useBench(bench);
  const data = measure(state.settings, state.angle, state.liftRadians);
  return <div className="panel guide-panel">
    <h2>How It Works</h2>
    <p className="muted">The wheel and drum share a rigid shaft. Both turn through the same angle, so the point farther from the axis travels farther.</p>
    <ForceDiagram settings={state.settings}/>
    <h3>From turning moments</h3>
    <p>The effort acts tangent to the handle’s circle. Its perpendicular distance from the shaft is the input radius.</p>
    <div className="equation">F × r<sub>in</sub> = W × r<sub>out</sub></div>
    <p>At steady speed the rope tension equals the load weight. With ideal bearings, the moments balance. Here, {state.settings.weight} N × {cm(data.output)} cm ÷ {cm(data.input)} cm gives <strong>{force(data.idealEffort)} N</strong>.</p>
    <h3>From equal ideal work</h3>
    <div className="equation">F × r<sub>in</sub> × Δθ = W × r<sub>out</sub> × Δθ</div>
    <p>A point travels r × |Δθ| with θ in radians. For the same nonzero turn, the ideal force advantage and the hand-to-load travel ratio are both <strong>{data.ratio.toFixed(2)}</strong>.</p>
    <h3>Rope and resistance</h3>
    <p>The rope stays in one groove layer. The effective radius includes the shallow pitch measured at the rope centreline. The diagram shows the tangent in the wheel plane.</p>
    <p>Resistance adds a torque during the lift. It dissipates τ<sub>loss</sub> × |Δθ| joules. Lowering is a controlled return.</p>
  </div>;
}

function TrialTable({ trials, remove }: { trials: Trial[]; remove: (id: number) => void }) {
  return <div className="trial-table-wrap"><table className="trial-table">
    <thead><tr><th scope="col">Trial</th><th scope="col">Load</th><th scope="col">Effort</th><th scope="col">Hand travel</th><th scope="col">Load rise</th><th scope="col">Input work</th><th scope="col">Useful work</th><th scope="col"><span className="sr-only">Remove</span></th></tr></thead>
    <tbody>{trials.map(({ id, settings, motion }) => <tr key={id}>
      <th scope="row"><span>{cm(motion.input)} cm input</span><small>{cm(motion.output)} cm output{settings.loss > 0 ? ` · ${settings.loss.toFixed(2)} N·m loss` : ""}</small></th>
      <td>{settings.weight} N</td><td>{force(motion.effort)} N</td><td>{cm(motion.liftTravel)} cm</td>
      <td>{cm(motion.liftRise)} cm</td><td>{joules(motion.inputWork)} J</td><td>{joules(motion.usefulWork)} J</td>
      <td><button type="button" className="button-icon clear-trial" aria-label={`Remove trial ${id}`} onClick={() => remove(id)}><X size={14}/></button></td>
    </tr>)}</tbody>
  </table></div>;
}

function ExampleArt({ kind }: { kind: "well" | "screwdriver" }) {
  return kind === "well"
    ? <svg viewBox="0 0 160 87" role="img" aria-label="Well windlass with a wide crank and a small spool lifting a bucket">
      <path d="M27 72V23l47-18 47 18v49M21 26l53-21 56 21" stroke="#8d6b48" strokeWidth="4" fill="none" strokeLinecap="round"/>
      <path d="M27 37h101m-58 4v25" stroke="#3d6e61" strokeWidth="2.6"/>
      <circle cx="118" cy="39" r="21" fill="none" stroke="#a67034" strokeWidth="3"/>
      <circle cx="118" cy="39" r="5" fill="#a67034"/>
      <path d="M118 39l14-15h12" stroke="#a67034" strokeWidth="3" fill="none" strokeLinecap="round"/>
      <rect x="60" y="31" width="21" height="13" rx="3" fill="#50695d"/>
      <path d="M63 65h14l-2 13H65z" fill="#9c7d51"/><path d="M38 69h18m27 0h26M37 80h74" stroke="#af9d85" strokeWidth="3" strokeLinecap="round"/>
    </svg>
    : <svg viewBox="0 0 160 87" role="img" aria-label="Screwdriver with a wide wooden grip and narrow steel tip">
      <path d="M75 45h57l12-6v12l-12-3H75z" fill="#627873"/>
      <path d="M17 35Q23 26 41 29l34 2 11 10v12L73 58l-34 2q-18 2-22-7z" fill="#b4824b" stroke="#8e6039" strokeWidth="2"/>
      <path d="M26 40h44m-44 9h44" stroke="#e0b77e" strokeWidth="2.3" strokeLinecap="round"/>
      <path d="M52 18c-14 0-25 10-25 20m23-25 5 5-5 5m78 35c-3 5-8 7-14 7" stroke="#8c555e" strokeWidth="2" strokeLinecap="round" fill="none"/>
    </svg>;
}

export function CompareShelf({ bench, trials, capture, remove, demo }: {
  bench: Bench; trials: Trial[]; capture: () => void; remove: (id: number) => void;
  demo: (settings: Settings, angle: number, openLoss?: boolean) => void;
}) {
  const state = useBench(bench);
  const ready = state.phase === "brake" && state.direction === "up" && state.liftRadians > EPSILON;
  const same = { ...DEFAULT_SETTINGS, weight: 60 };
  return <section className="comparison-section" aria-labelledby="compare-title">
    <div className="section-heading"><div><h2 id="compare-title">Compare trials</h2>
      <p>Lift, then capture the trial to keep its readings.</p></div>
      <button className="button primary" type="button" disabled={!ready} onClick={capture}><Plus size={17}/> Capture trial</button>
    </div>
    {trials.length > 0 && <TrialTable trials={trials} remove={remove}/>}
    <div className="demo-grid">
      <article className="experiment">
        <h3>Same load, two wheels</h3><p>Keep the load at 60 N and the rise at 20 cm. Compare each handwheel’s effort and travel.</p>
        <div className="experiment-actions">
          <button className="button secondary" type="button" onClick={() => demo({ ...same, wheel: 0.12 }, 5)}>Lift with 12 cm</button>
          <button className="button secondary" type="button" onClick={() => demo({ ...same, wheel: 0.22 }, 5)}>Lift with 22 cm</button>
        </div>
      </article>
      <article className="experiment">
        <h3>Reverse the drive</h3><p>Turn the small crank a quarter revolution. The large drum pulls four times as much rope and needs four times the load force.</p>
        <div className="experiment-actions"><button type="button" className="button secondary" onClick={() => demo({ ...same, drive: "axle" }, TURN / 4)}>Reverse &amp; turn ¼</button></div>
      </article>
      <article className="experiment">
        <h3>See the effect of losses</h3><p>Lift the same load through 20 cm with 0.48 N·m of bearing resistance. Compare useful work with energy lost.</p>
        <div className="experiment-actions"><button type="button" className="button secondary" onClick={() => demo({ ...same, loss: 0.48 }, 5, true)}>Lift with resistance</button></div>
      </article>
    </div>
    <details className="everyday">
      <summary>The wheel and axle in everyday tools<ChevronDown size={17}/></summary>
      <div className="example-pair">
        <article><ExampleArt kind="well"/><div><h3>Well windlass</h3><p>A long crank turns a narrow drum. The hand sweeps a larger circle while the rope lifts a bucket a shorter distance.</p></div></article>
        <article><ExampleArt kind="screwdriver"/><div><h3>Screwdriver</h3><p>A wide handle gives the hand a larger radius. The shaft turns through the same angle and applies that torque at the tip.</p></div></article>
      </div>
    </details>
  </section>;
}
