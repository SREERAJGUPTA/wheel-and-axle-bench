import type { Bench } from "./physics";

export function makeSound(bench: Bench) {
  const context = new AudioContext();
  const volume = context.createGain();
  volume.gain.value = 0;
  volume.connect(context.destination);
  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const seeded = noise.getChannelData(0);
  for (let i = 0; i < seeded.length; i += 1) seeded[i] = Math.random() * 2 - 1;
  const rope = context.createBufferSource();
  rope.buffer = noise;
  rope.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 780;
  filter.Q.value = 0.63;
  rope.connect(filter).connect(volume);
  rope.start();
  let prior = bench.get().angle;
  let lastEvent = context.currentTime;
  let silence: number | undefined;
  const unsubscribe = bench.subscribe(() => {
    const current = bench.get();
    const now = context.currentTime;
    const angle = current.angle;
    const change = angle - prior;
    const velocity = Math.min(7, Math.abs(change) / Math.max(0.016, now - lastEvent));
    window.clearTimeout(silence);
    const moved = current.direction !== null && Math.abs(change) > 0.001;
    volume.gain.setTargetAtTime(moved ? velocity * 0.0055 : 0, now, 0.035);
    if (moved && Math.floor(angle / 0.37) !== Math.floor(prior / 0.37)) {
      const click = context.createOscillator();
      const strike = context.createGain();
      click.type = "sine";
      click.frequency.setValueAtTime(515, now);
      click.frequency.exponentialRampToValueAtTime(240, now + 0.055);
      strike.gain.setValueAtTime(Math.min(0.033, 0.014 + velocity * 0.004), now);
      strike.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      click.connect(strike).connect(context.destination);
      click.start(now); click.stop(now + 0.09);
    }
    silence = window.setTimeout(() => volume.gain.setTargetAtTime(0, context.currentTime, 0.045), 125);
    prior = angle;
    lastEvent = now;
  });
  void context.resume();
  return () => {
    window.clearTimeout(silence);
    unsubscribe();
    rope.stop();
    void context.close();
  };
}
