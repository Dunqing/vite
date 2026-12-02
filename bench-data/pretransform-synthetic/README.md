# Synthetic 1,000-module graph: SSR preTransformRequests and the prefetch hand-off

pre.txt: `PRE=1 node run-pre.mjs <vite dir> <graph> <inproc|worker>` sets environments.ssr.dev.preTransformRequests. Sides: main (342ad04 build), mainpre, branch (0bf75df-equivalent build, no limit), branchpre. 4 rounds.

nohand.txt: main vs cur (0bf75df-equivalent build) vs nohand (same build with the hand-off disabled: every import calls cachedModule). 4 rounds.

Lines: `<round> <side> <kind> <run.mjs JSON>`.
