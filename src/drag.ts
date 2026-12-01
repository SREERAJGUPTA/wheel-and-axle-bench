import { angleIncrement, clamp } from "./physics.ts";

export type Point = { x: number; y: number };
export type AngleSample = { angle: number; stable: boolean };

/** Consecutive samples preserve the grab offset and remove the branch-cut jump. */
export class TurnGesture {
  private position: Point;
  private sample: AngleSample;
  private tangent: Point;
  private pixelsPerRadian: number;

  constructor(position: Point, sample: AngleSample, tangent: Point, pixelsPerRadian: number) {
    this.position = position;
    this.sample = sample;
    this.tangent = tangent;
    this.pixelsPerRadian = pixelsPerRadian;
  }

  move(next: Point, sample: AngleSample) {
    const useAngle = this.sample.stable && sample.stable;
    const linear = ((next.x - this.position.x) * this.tangent.x
      + (next.y - this.position.y) * this.tangent.y) / this.pixelsPerRadian;
    const delta = useAngle ? angleIncrement(this.sample.angle, sample.angle) : clamp(linear, -0.38, 0.38);
    this.position = next;
    this.sample = sample;
    return delta;
  }
}
