/** SI units throughout. Positive rotation winds rope onto the output drum. */
export const TURN = 2 * Math.PI;
export const TRAVEL_LIMIT = 0.38;
export const GROOVE_PITCH = 0.006;
export const INITIAL_WRAP = 1.35;
export const GRIP_PHASE = 0.47;
export const EPSILON = 1e-9;

export type Drive = "wheel" | "axle";
export type Settings = Readonly<{
  wheel: number;
  drum: number;
  weight: number;
  loss: number;
  drive: Drive;
}>;

export const DEFAULT_SETTINGS: Settings = { wheel: 0.16, drum: 0.04, weight: 60, loss: 0, drive: "wheel" };
export const WHEEL_SIZES = [0.12, 0.16, 0.22] as const;
export const DRUM_SIZES = [0.03, 0.04, 0.055] as const;
export const LOADS = [30, 60, 90, 120] as const;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function radii(settings: Settings) {
  return settings.drive === "wheel"
    ? { input: settings.wheel, output: settings.drum }
    : { input: settings.drum, output: settings.wheel };
}

export function angleLimit(settings: Settings) {
  return TRAVEL_LIMIT / radii(settings).output;
}

export function angleIncrement(previous: number, current: number) {
  const difference = current - previous;
  return Math.atan2(Math.sin(difference), Math.cos(difference));
}

/** Radial coordinate of the rope centreline for a groove of known effective radius. */
export function grooveRadius(effectiveRadius: number) {
  return Math.sqrt(effectiveRadius ** 2 - (GROOVE_PITCH / TURN) ** 2);
}

export function measure(settings: Settings, angle: number, liftingRadians: number) {
  const { input, output } = radii(settings);
  const ratio = input / output;
  const torque = settings.weight * output;
  const idealEffort = torque / input;
  const effort = (torque + settings.loss) / input;
  const lift = Math.max(0, liftingRadians);
  const usefulWork = torque * lift;
  const lostWork = settings.loss * lift;
  const inputWork = usefulWork + lostWork;
  return {
    input, output, ratio, torque, idealEffort, effort,
    practicalAdvantage: settings.weight / effort,
    wheelArc: settings.wheel * Math.abs(angle),
    drumArc: settings.drum * Math.abs(angle),
    handTravel: input * angle,
    rise: output * angle,
    liftTravel: input * lift,
    liftRise: output * lift,
    inputWork, usefulWork, lostWork,
    efficiency: inputWork > EPSILON ? usefulWork / inputWork : null,
  };
}

export type Phase = "brake" | "drag" | "auto";
export type Direction = "up" | "down" | null;
export type BenchState = Readonly<{
  settings: Settings;
  angle: number;
  liftRadians: number;
  returnRadians: number;
  direction: Direction;
  phase: Phase;
  hasTurned: boolean;
}>;
export type Trial = Readonly<{
  id: number;
  settings: Settings;
  motion: ReturnType<typeof measure>;
}>;

const initial = (settings: Settings, hasTurned = false): BenchState => ({
  settings, angle: 0, liftRadians: 0, returnRadians: 0, direction: null, phase: "brake", hasTurned,
});

export class Bench {
  private state = initial(DEFAULT_SETTINGS);
  private listeners = new Set<() => void>();
  private animation: number | null = null;
  private trialNumber = 0;
  private reduceMotion = false;

  get = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(patch: Partial<BenchState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private cancelAuto() {
    if (this.animation !== null) cancelAnimationFrame(this.animation);
    this.animation = null;
  }

  configure(settings: Settings) {
    this.cancelAuto();
    this.update(initial({ ...settings }, this.state.hasTurned));
  }

  zero = () => this.configure(this.state.settings);

  setReducedMotion(reduced: boolean) {
    this.reduceMotion = reduced;
  }

  setLoss(loss: number) {
    if (!Number.isFinite(loss)) return;
    const value = clamp(loss, 0, 1.2);
    if (value === this.state.settings.loss) return;
    this.cancelAuto();
    this.update({
      settings: { ...this.state.settings, loss: value },
      liftRadians: 0, returnRadians: 0, direction: null, phase: "brake",
    });
  }

  startDrag() {
    this.cancelAuto();
    if (this.state.phase !== "drag") this.update({ phase: "drag" });
  }

  brake = () => {
    this.cancelAuto();
    if (this.state.phase !== "brake") this.update({ phase: "brake" });
  };

  setAngle(angle: number) {
    if (!Number.isFinite(angle)) return;
    const { settings, angle: before, direction, liftRadians, returnRadians } = this.state;
    const after = clamp(angle, 0, angleLimit(settings));
    const delta = after - before;
    if (Math.abs(delta) <= EPSILON && after !== 0 && after !== angleLimit(settings)) return;
    if (delta === 0) return;
    this.update({
      angle: after,
      hasTurned: true,
      direction: delta > 0 ? "up" : "down",
      liftRadians: delta > 0 ? (direction === "up" ? liftRadians : 0) + delta : liftRadians,
      returnRadians: delta < 0 ? (direction === "down" ? returnRadians : 0) - delta : 0,
    });
  }

  dragBy(delta: number) {
    if (this.state.phase === "drag") this.setAngle(this.state.angle + delta);
  }

  step(delta: number) {
    this.brake();
    this.setAngle(this.state.angle + delta);
  }

  advanceBy(delta: number) {
    this.advanceTo(this.state.angle + delta);
  }

  advanceTo(target: number) {
    if (!Number.isFinite(target)) return;
    this.cancelAuto();
    const start = this.state.angle;
    const end = clamp(target, 0, angleLimit(this.state.settings));
    if (this.reduceMotion || Math.abs(end - start) <= EPSILON || typeof requestAnimationFrame === "undefined") {
      this.setAngle(end);
      this.brake();
      return;
    }
    const duration = clamp(Math.abs(end - start) * 265, 350, 2100);
    const started = performance.now();
    this.update({ phase: "auto" });
    const tick = (now: number) => {
      const t = clamp((now - started) / duration, 0, 1);
      const eased = t * t * (3 - 2 * t);
      this.setAngle(start + (end - start) * eased);
      if (t < 1 && this.state.phase === "auto") this.animation = requestAnimationFrame(tick);
      else this.brake();
    };
    this.animation = requestAnimationFrame(tick);
  }

  capture(): Trial | null {
    const { direction, liftRadians, angle, settings, phase } = this.state;
    if (direction !== "up" || liftRadians <= EPSILON || phase !== "brake") return null;
    return { id: ++this.trialNumber, settings, motion: measure(settings, angle, liftRadians) };
  }
}

export function benchStatus(state: BenchState) {
  if (state.angle >= angleLimit(state.settings) - EPSILON) return "Upper stop";
  if (state.angle <= EPSILON && state.hasTurned && state.direction === "down") return "Lower stop";
  if (state.phase === "brake") return "Brake holding";
  if (state.direction === "down") return "Controlled return";
  return "Winding";
}
