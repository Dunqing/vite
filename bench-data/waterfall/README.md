# Waterfall chart: module runner fetches, main vs prefetch

15-module TypeScript graph (`node gen.mjs`, ~100 lines per module, depth up to 5). `record-w.mjs <vite package dir> <on|off> <out.json>` runs a ModuleRunner in a worker with fetchModule over postMessage (as in Vitest), after warming the transformer with one unrelated module, and records each fetchModule round trip and each module's evaluation as seen in the worker.

- main: vitejs/vite 342ad04 build (module runner identical to 7ef42b1), prefetch off
- pf: Dunqing/vite feat/module-runner-prefetch 83f5102 build

5 runs each, alternating. Totals (ms): main 128.0, 123.5, 120.8, 156.3, 114.0 (median 123.5, wmain-2.json); pf 108.0, 90.2, 103.1, 111.9, 85.4 (median 103.1, wpf-3.json). The chart (`node chart.mjs wmain-2.json wpf-3.json <light|dark> out.svg`, PNG via shot.cjs) shows the median run of each side.
