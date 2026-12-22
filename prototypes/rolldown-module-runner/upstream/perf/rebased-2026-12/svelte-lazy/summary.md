# svelte.dev: with and without `lazyEvaluation`

2026-12-22. N = `61f68d34` (option removed), Nlazy = `dbce81a2` (option present, off). 10 pairs, order swapped every pair, one discarded
warm-up each; every run passed 8 files / 93 tests. Script: `../scripts/svelte-lazy.sh`.

| metric       | Nlazy | N     | N−Nlazy mean | standard error |
| ------------ | ----- | ----- | ------------ | -------------- |
| wall s       | 5.88  | 5.87  | −0.01        | 0.07           |
| load ms/file | 426.7 | 423.5 | −3.2         | 11.6           |

No measurable difference.
