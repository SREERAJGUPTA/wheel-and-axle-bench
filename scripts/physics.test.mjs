import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Bench, DEFAULT_SETTINGS, GROOVE_PITCH, TRAVEL_LIMIT, TURN, angleIncrement, angleLimit, grooveRadius, measure,
} from "../src/physics.ts";

import { TurnGesture } from "../src/drag.ts";

const equal = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);

test("60 N at the 16 cm wheel and 4 cm drum over 5 radians", () => {
  const data = measure(DEFAULT_SETTINGS, 5, 5);
  equal(data.effort, 15);
  equal(data.handTravel, 0.8);
  equal(data.rise, 0.2);
  equal(data.inputWork, 12);
  equal(data.usefulWork, 12);
});

test("bearing resistance is an added torque with its own work", () => {
  const data = measure({ ...DEFAULT_SETTINGS, loss: 0.48 }, 5, 5);
  equal(data.effort, 18);
  equal(data.inputWork, 14.4);
  equal(data.lostWork, 2.4);
  equal(data.efficiency, 5 / 6);
});

test("axle drive exchanges force gain for travel gain", () => {
  const data = measure({ ...DEFAULT_SETTINGS, drive: "axle" }, 1.25, 1.25);
  equal(data.effort, 240);
  equal(data.rise, 0.2);
  equal(data.handTravel, 0.05);
  equal(data.rise / data.handTravel, 4);
});

test("both circles track a full revolution and the angle crosses its branch cut", () => {
  const data = measure(DEFAULT_SETTINGS, TURN, TURN);
  equal(data.wheelArc, TURN * 0.16);
  equal(data.drumArc, TURN * 0.04);
  equal(angleIncrement(179 * TURN / 360, -179 * TURN / 360), 2 * TURN / 360);
});

test("the effective helical length agrees with the displayed winding radius", () => {
  for (const r of [0.025, 0.04, 0.065, 0.23]) {
    equal(Math.hypot(TURN * grooveRadius(r), GROOVE_PITCH), TURN * r);
  }
});

test("brake and stops hold and the next lift has its own accounting", () => {
  const bench = new Bench();
  bench.step(80);
  equal(bench.get().angle, angleLimit(DEFAULT_SETTINGS));
  equal(bench.capture().motion.liftRise, TRAVEL_LIMIT);
  bench.startDrag();
  bench.dragBy(-3);
  bench.brake();
  assert.equal(bench.get().direction, "down");
  equal(bench.get().returnRadians, 3);
  assert.equal(bench.capture(), null);
  bench.dragBy(-2);
  equal(bench.get().angle, angleLimit(DEFAULT_SETTINGS) - 3);
  bench.step(0.5);
  equal(bench.capture().motion.liftRise, 0.02);
  bench.setLoss(0.48);
  equal(bench.get().liftRadians, 0);
  assert.equal(measure(bench.get().settings, bench.get().angle, bench.get().liftRadians).efficiency, null);
  bench.step(-40);
  equal(bench.get().angle, 0);
  bench.configure({ ...DEFAULT_SETTINGS, drive: "axle" });
  equal(bench.get().angle, 0);
  bench.step(Math.PI / 2);
  equal(bench.capture().motion.liftRise, Math.PI * 0.16 / 2);
});

test("the grab offset survives the branch cut and near-centre fallback", () => {
  const toRadians = (degrees) => degrees * TURN / 360;
  const gesture = new TurnGesture({ x: 24, y: 5 }, { angle: toRadians(179), stable: true }, { x: 0, y: -1 }, 80);
  equal(gesture.move({ x: 24, y: 4 }, { angle: toRadians(-179), stable: true }), toRadians(2));
  equal(gesture.move({ x: 6, y: 1 }, { angle: toRadians(6), stable: false }), 3 / 80);
  equal(gesture.move({ x: 7, y: 0 }, { angle: toRadians(54), stable: true }), 1 / 80);
  equal(gesture.move({ x: 9, y: 0 }, { angle: toRadians(58), stable: true }), toRadians(4));
});
