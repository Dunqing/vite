# Waterfall chart: module runner fetches, main vs prefetch

15-module TypeScript graph (`node gen.mjs`, ~100 lines per module, depth up to 5). `record-w.mjs <vite package dir> <on|off> <out.json>` runs a ModuleRunner in a worker with fetchModule over postMessage (as in Vitest), after warming the transformer with one unrelated module, and records each fetchModule round trip and each module's evaluation as seen in the worker.

- main: vitejs/vite 342ad04 build (module runner identical to 7ef42b1)
- pf: Dunqing/vite feat/module-runner-prefetch 0bf75df build (no concurrency limit)

5 runs each, alternating. Totals (ms): main 124.3, 114.8, 109.7, 137.9, 104.8 (median 114.8, wmain-2.json); pf 78.1, 68.5, 94.7, 79.4, 82.3 (median 79.4, wpf-4.json). The chart (`node chart.mjs wmain-2.json wpf-4.json <light|dark> out.svg`, PNG via shot.cjs) shows the median run of each side. An earlier version of this chart used 83f5102 (16-fetch limit).
