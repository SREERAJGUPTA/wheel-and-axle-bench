import { useEffect, useId, useRef, type PointerEvent } from "react";
import { TurnGesture, type Point } from "./drag";
import { GRIP_PHASE, radii, TRAVEL_LIMIT, TURN, type Bench, type Settings } from "./physics";
import { AXIS_Y, HOOK_ZERO, INDEX_PHASE, SCALE } from "./spatial";
import { cm, useBench } from "./react-bench";

const X = 300;
const Y = 160;
const PIXELS_PER_METRE = 560;
const BASE = Y + (AXIS_Y - HOOK_ZERO) * PIXELS_PER_METRE / SCALE;

function circlePoint(cx: number, cy: number, radius: number, angle: number): Point {
  return { x: cx + radius * Math.cos(angle), y: cy - radius * Math.sin(angle) };
}

export function tracedArc(cx: number, cy: number, radius: number, angle: number) {
  const extent = Math.min(TURN - 0.00001, Math.max(0, angle));
  const start = circlePoint(cx, cy, radius, INDEX_PHASE);
  const end = circlePoint(cx, cy, radius, INDEX_PHASE + extent);
  return `M${start.x} ${start.y} A${radius} ${radius} 0 ${extent > Math.PI ? 1 : 0} 0 ${end.x} ${end.y}`;
}

type Props = { bench: Bench; inside: boolean; draft: Settings | null; compact: boolean };

export function Projection({ bench, inside, draft, compact }: Props) {
  const state = useBench(bench);
  const unique = useId();
  const stage = useRef<SVGSVGElement>(null);
  const handling = useRef<{ id: number; turning: TurnGesture } | null>(null);
  const { angle, settings } = state;
  const { input, output } = radii(settings);
  const rim = settings.wheel * PIXELS_PER_METRE;
  const drum = settings.drum * PIXELS_PER_METRE;
  const loadX = X + output * PIXELS_PER_METRE;
  const loadY = BASE - angle * output * PIXELS_PER_METRE;
  const rulerX = Math.max(X + rim + 62, loadX + 69);
  const grip = circlePoint(X, Y, input * PIXELS_PER_METRE, GRIP_PHASE + angle);
  const wheelMark = circlePoint(X, Y, rim, INDEX_PHASE + angle);
  const drumMark = circlePoint(X, Y, drum, INDEX_PHASE + angle);
  const wood = unique + "-wood";
  const plate = unique + "-plate";
  const brass = unique + "-brass";
  const grid = unique + "-grid";

  function local(event: PointerEvent<SVGSVGElement>) {
    const svg = event.currentTarget;
    const ctm = svg.getScreenCTM();
    return ctm ? new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse()) : { x: 0, y: 0 };
  }

  function toAngle(point: Point) {
    return { angle: Math.atan2(Y - point.y, point.x - X), stable: Math.hypot(point.x - X, point.y - Y) > input * 135 };
  }

  function finish(id?: number) {
    if (!handling.current || id !== undefined && id !== handling.current.id) return;
    const eventID = handling.current.id;
    handling.current = null;
    if (stage.current?.hasPointerCapture(eventID)) stage.current.releasePointerCapture(eventID);
    bench.brake();
  }

  useEffect(() => {
    const onBlur = () => finish();
    const observer = new ResizeObserver(onBlur);
    if (stage.current) observer.observe(stage.current);
    window.addEventListener("blur", onBlur);
    return () => { observer.disconnect(); window.removeEventListener("blur", onBlur); finish(); };
  // This gesture belongs to the mounted vector viewport and its shared bench.
  }, [bench]);

  return (
    <svg ref={stage} className="projection" viewBox={compact ? "120 8 444 465" : "15 4 650 468"}
      role="img" aria-label="Orthographic windlass. Drag the brass handle or use the turn controls."
      data-angle={angle.toFixed(6)}
      onPointerDown={(event) => {
        if (handling.current || !event.isPrimary || event.button !== 0) return;
        const point = local(event);
        const radius = input * PIXELS_PER_METRE;
        const onSweep = state.phase === "auto" && Math.abs(Math.hypot(point.x - X, point.y - Y) - radius) < Math.max(18, radius * 0.34);
        if (!onSweep && Math.hypot(point.x - grip.x, point.y - grip.y) > (event.pointerType === "touch" ? 37 : 26)) return;
        const theta = GRIP_PHASE + angle;
        handling.current = { id: event.pointerId, turning: new TurnGesture(point, toAngle(point),
          { x: -Math.sin(theta), y: -Math.cos(theta) }, Math.max(30, input * PIXELS_PER_METRE)) };
        bench.startDrag();
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={(event) => {
        if (event.pointerId !== handling.current?.id) return;
        const next = local(event);
        bench.dragBy(handling.current.turning.move(next, toAngle(next)));
      }}
      onPointerUp={(event) => finish(event.pointerId)} onPointerCancel={(event) => finish(event.pointerId)}
      onLostPointerCapture={(event) => finish(event.pointerId)}>
      <defs>
        <linearGradient id={wood} x2="0.8" y2="1"><stop stopColor="#d6ab73"/><stop offset="1" stopColor="#8f5e39"/></linearGradient>
        <linearGradient id={brass} x2="0.7" y2="1"><stop stopColor="#f6d88d"/><stop offset="0.55" stopColor="#bb8b3d"/><stop offset="1" stopColor="#87602f"/></linearGradient>
        <linearGradient id={plate} x2="0.9" y2="1"><stop stopColor="#4d6a5e"/><stop offset="1" stopColor="#233e37"/></linearGradient>
        <pattern id={grid} width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 22V0H22" stroke="#b3a386" strokeWidth="0.6" opacity="0.37" fill="none"/></pattern>
      </defs>
      <rect x="-200" y="-60" width="1250" height="620" fill={`url(#${grid})`}/>
      <path d={`M${X - 155} ${Y}h345 M${X} 17V${BASE + 32}`} stroke="#9f9783" strokeDasharray="4 7" fill="none" opacity=".7"/>
      <path d={`M${X-64} 432h128 l-12 -9h-102zM${X-50} 421 L${X-12} ${Y+14}h24l-19 259`} fill="#b6beb0" stroke="#7d9182" strokeWidth="1.2"/>
      <path d="M164 437h389" stroke="#866d50" strokeWidth="3" strokeLinecap="round"/>
      <g opacity={inside ? 0.24 : 1} className="vector-wheel">
        <g transform={`rotate(${-angle * 180 / Math.PI} ${X} ${Y})`}>
          <circle cx={X} cy={Y} r={rim - 7} stroke={`url(#${wood})`} strokeWidth="17" fill="none"/>
          <circle cx={X} cy={Y} r={rim} stroke={`url(#${brass})`} strokeWidth="4.5" fill="none"/>
          <circle cx={X} cy={Y} r={rim - 12} stroke="#b1905c" strokeWidth="1.8" fill="none"/>
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i} transform={`rotate(${i * 60} ${X} ${Y})`}>
              <path d={`M${X - 8} ${Y-8} Q${X-3} ${Y-rim/2} ${X-10} ${Y-rim+12}
              H${X+10} Q${X+3} ${Y-rim/2} ${X+8} ${Y-8}Z`} fill={`url(#${wood})`} stroke="#805b39" strokeWidth="1.2"/>
              <circle cx={X} cy={Y-rim+7} r="2.9" fill="#8d622f" stroke="#e4bd77" strokeWidth="1.2"/>
            </g>
          ))}
        </g>
      </g>
      {settings.drive === "axle" && <circle cx={X} cy={Y} r={rim - 4} fill="none" stroke="#597a70" strokeWidth="5" opacity=".58"/>}
      <circle cx={X} cy={Y} r={drum} fill={`url(#${plate})`} stroke="#997953" strokeWidth="3"/>
      <circle cx={X} cy={Y} r={drum - 5} stroke="#91a395" strokeWidth="1.5" fill="none"/>
      <circle cx={X} cy={Y} r="10" fill="#9eaa9f" stroke="#344d47" strokeWidth="3"/>
      <circle cx={X} cy={Y} r="3" fill="#424c43"/>
      {inside && <>
        <path d={tracedArc(X, Y, rim, angle)} stroke="#ad741d" strokeWidth="3.8" fill="none" strokeLinecap="round"/>
        <path d={tracedArc(X, Y, drum, angle)} stroke="#358473" strokeWidth="3.8" fill="none" strokeLinecap="round"/>
      </>}
      {draft && draft.wheel !== settings.wheel && <circle cx={X} cy={Y} r={draft.wheel * PIXELS_PER_METRE} fill="none" stroke="#9a5260" strokeWidth="2" strokeDasharray="5 4"/>}
      {draft && draft.drum !== settings.drum && <circle cx={X} cy={Y} r={draft.drum * PIXELS_PER_METRE} fill="none" stroke="#2f7e70" strokeWidth="2" strokeDasharray="5 4"/>}
      <path d={`M${loadX} ${Y}V${loadY}`} fill="none" stroke="#5f5039" strokeWidth="4" strokeLinecap="round"/>
      <path d={`M${loadX} ${Y}V${loadY}`} fill="none" stroke="#c5a874" strokeWidth="2.2" strokeDasharray="1.8 2.2" strokeLinecap="round"/>
      <path d={`M${loadX} ${loadY} c16 9 -6 17 -8 9`} fill="none" stroke="#65736b" strokeWidth="3"/>
      <rect x={loadX - 17} y={loadY + 12} width="34" height="22" rx="4" fill={`url(#${brass})`} stroke="#98713c" strokeWidth="1.2"/>
      <text x={loadX} y={loadY + 27} textAnchor="middle" className="projection-load">{settings.weight} N</text>
      <path d={`M${rulerX} ${BASE - TRAVEL_LIMIT * PIXELS_PER_METRE}V${BASE + 6}`} fill="none" stroke="#9a805c" strokeWidth="1"/>
      {Array.from({length: 39}, (_, i) => {
        const y = BASE - i * PIXELS_PER_METRE / 100;
        return <g key={i}><path d={`M${rulerX} ${y}h${i % 5 === 0 ? 12 : 5}`} stroke="#715c42" strokeWidth={i % 5 === 0 ? 1.3 : 0.8}/>
          {i % 5 === 0 && <text x={rulerX + 18} y={y + 4} className="projection-scale">{i}</text>}</g>;
      })}
      <text x={rulerX + 15} y={BASE - TRAVEL_LIMIT * PIXELS_PER_METRE - 9} className="projection-scale">cm</text>
      <path d={`M${loadX+21} ${loadY}H${rulerX+7}`} fill="none" stroke="#508777" strokeWidth="1.5" strokeDasharray="4 5"/>
      <text x={rulerX + 38} y={loadY+5} className="projection-rise">{cm(angle * output)} cm</text>
      <circle cx={wheelMark.x} cy={wheelMark.y} r="6" fill="#df9d3e" stroke="#fff5da" strokeWidth="2"/>
      <circle cx={drumMark.x} cy={drumMark.y} r="5" fill="#489889" stroke="#e1f5ec" strokeWidth="1.5"/>
      {settings.drive === "axle" && <path d={`M${X} ${Y}L${grip.x} ${grip.y}`} stroke="#976c34" strokeWidth="8" strokeLinecap="round"/>}
      <g className="vector-handle">
        {!state.hasTurned && <circle cx={grip.x} cy={grip.y} r="24" fill="none" stroke="#a26743" opacity=".74" strokeDasharray="3 4"/>}
        <circle cx={grip.x} cy={grip.y} r="12" fill={`url(#${brass})`} stroke="#895e2e" strokeWidth="2"/>
        <circle cx={grip.x - 1.8} cy={grip.y-2.2} r="5.5" fill="#eed091"/>
        <circle cx={grip.x} cy={grip.y} r="28" fill="transparent" />
      </g>
    </svg>
  );
}
