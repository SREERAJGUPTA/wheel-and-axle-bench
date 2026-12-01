# Wheel & Axle Bench verification

Release 1.0.0 · 28 November 2026

`npm run build` and the seven independent model tests in `npm test` passed.

| Check | Verified result |
| --- | --- |
| Ideal lift, 16 cm input radius, 4 cm output radius, 60 N load, 5 rad | 15 N effort, 0.80 m hand travel, 0.20 m rise, 12 J input and 12 J useful work |
| Same lift with 0.48 N·m resistance | 18 N effort, 14.40 J input, 12.00 J useful, 2.40 J dissipated, 83.33% efficiency |
| Reversed ideal drive, 4 cm input, 16 cm output, 60 N load | 240 N effort. At 0.20 m rise the hand travels 0.05 m. A quarter turn on the bench shows 6.3 cm input and 25.1 cm output. |
| One full revolution, 16 cm and 4 cm index radii | 100.53 cm and 25.13 cm on a common straight scale. Stepping back 5° shortens both bands. |
| Same 60 N load and 20 cm rise | 12 cm wheel gives 20.0 N effort over 60 cm. The 22 cm wheel gives 10.9 N over 110 cm. Both ideal trials use 12.00 J. |

## Browser checks

- The first direct drag lifted the load 4.92 cm. The next continuous drag crossed the ±180° boundary to 234.9°. The rendered shaft, both index marks, rope endpoint and load height agreed with the model at sampled points.
- Grabbing the handle stopped a running demonstration. Release, touch cancellation, lost pointer capture, a viewport resize during a drag, and the travel stops all engaged the brake. Keyboard steps, radius preview and apply, trial capture, reverse drive, the force panel and mute controls passed.
- The 390 × 844 touch viewport and 1920 × 1080 classroom viewport were exercised. The cutaway and orthographic projection kept the shaft angle. Reduced-motion operation and automatic vector fallback in the WebGL-disabled browser also passed.
- The production build loaded from `/mechanics-workshop/wheel-and-axle/`. After caching, it reloaded offline and completed a 3D quarter turn.

## Frame timings

Chromium Headless 133.0.6943.0 on Linux, AMD EPYC 9V74 with 9 logical CPUs and 10 GiB visible to the test process. WebGL used ANGLE Vulkan SwiftShader, a software renderer. The desktop viewport was 1440 × 980 at DPR 1. The software tier used an 865 × 443 buffer when stationary and a smaller buffer during active rendering. Each row uses three warmed one-turn demonstrations. The cutaway row includes its camera and transparency transition.

| View | Sampled frames | Median frame interval | 95th percentile | 95th percentile CPU draw submission |
| --- | ---: | ---: | ---: | ---: |
| Operating view | 100 | 50.0 ms | 83.4 ms | 1.6 ms |
| Cutaway | 62 | 83.3 ms | 166.6 ms | 1.6 ms |

The software renderer stayed below the 60 fps target in both views. Performance on a physical school laptop remains unverified.

## Screenshots

- `01-ready-to-turn.jpg` shows the first view before any interaction.
- `02-first-interaction.jpg` shows the first direct lift.
- `03-cutaway.jpg` shows the two index marks in the translucent face.
- `04-unwrapped-paths.jpg` shows the exact full-turn distance comparison.
- `05-mobile-bench.jpg` shows the touch viewport after a drag.
