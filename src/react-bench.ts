import { useSyncExternalStore } from "react";
import type { Bench } from "./physics";

export function useBench(bench: Bench) {
  return useSyncExternalStore(bench.subscribe, bench.get, bench.get);
}

export const cm = (metres: number, decimals = 1) => (metres * 100).toFixed(decimals);
export const degrees = (radians: number) => radians * 180 / Math.PI;
export const force = (newtons: number) => newtons.toFixed(1);
export const joules = (energy: number) => energy.toFixed(2);
