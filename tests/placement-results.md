# Reflection 0.1.8 placement diagnostics

Both engines received identical decisive observations for each synthetic listener. Established collections started with mostly local errors. Imports used a deterministic shuffle. Each run included a full bracket and up to one targeted refinement per eight albums. Pairwise accuracy measures agreement with the simulated listener across all album pairs, including unobserved ones. Tau is Kendall rank correlation. Mean travel averages absolute rank movement over all albums and events. Unrelated inversions counts reversals between two albums both absent from the latest event, accumulated across events. Runtime measures the full evidence calculation alone, on the local test machine.

The two established 97-album single-event fixtures reproduced the old alternate-preference drops of 24 and 22 ranks. The new drops were 5 and 4. Unrelated records kept their relative order. These are synthetic tests, separate from the multi-event measurements below.

The fitted log likelihood uses one observation per decisive comparison and a quadratic penalty. Prior precision is 3 for established rankings and 0.5 for neutral imports. The established prior spans min(4, 0.08 × (album count − 1)) log-odds units across participating ranks. Strength ties at seven decimal places retain their starting order. Bracket stage, inferred edges and byes add no likelihood terms. Stage still controls fixture scheduling. Repeated outcomes accumulate, and contradictory results can coexist. Album-level diagnostics are available locally through placementDiagnostic(session, albumId) in placement.js.

| Albums | Starting order | Engine | Events | Pairwise accuracy | Tau | Disagreements | Mean travel | Max travel | Unrelated inversions | Mean update (ms) |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 4 | established | graph | 6 | 1.0000 | 1.0000 | 0 | 0.083 | 1 | 0 | 0.29 |
| 4 | established | BT | 6 | 1.0000 | 1.0000 | 0 | 0.250 | 1 | 0 | 0.40 |
| 4 | import | graph | 6 | 1.0000 | 1.0000 | 0 | 0.417 | 2 | 0 | 0.13 |
| 4 | import | BT | 6 | 1.0000 | 1.0000 | 0 | 0.583 | 3 | 1 | 0.12 |
| 8 | established | graph | 15 | 0.9643 | 0.9286 | 0 | 0.383 | 4 | 3 | 0.12 |
| 8 | established | BT | 15 | 0.7857 | 0.5714 | 3 | 0.250 | 2 | 0 | 0.17 |
| 8 | import | graph | 15 | 0.9643 | 0.9286 | 0 | 0.567 | 4 | 12 | 0.11 |
| 8 | import | BT | 15 | 0.9643 | 0.9286 | 0 | 0.817 | 6 | 13 | 0.16 |
| 16 | established | graph | 32 | 0.8083 | 0.6167 | 0 | 0.535 | 12 | 41 | 0.14 |
| 16 | established | BT | 32 | 0.8000 | 0.6000 | 6 | 0.246 | 3 | 4 | 0.26 |
| 16 | import | graph | 32 | 0.8833 | 0.7667 | 0 | 0.598 | 12 | 53 | 0.13 |
| 16 | import | BT | 32 | 0.8917 | 0.7833 | 0 | 0.871 | 14 | 57 | 0.19 |
| 32 | established | graph | 66 | 0.7419 | 0.4839 | 0 | 0.668 | 28 | 196 | 0.23 |
| 32 | established | BT | 66 | 0.8468 | 0.6935 | 4 | 0.130 | 3 | 9 | 0.31 |
| 32 | import | graph | 66 | 0.8931 | 0.7863 | 0 | 0.574 | 28 | 193 | 0.20 |
| 32 | import | BT | 66 | 0.8911 | 0.7823 | 0 | 0.925 | 31 | 294 | 0.32 |
| 97 | established | graph | 205 | 0.6815 | 0.3630 | 0 | 0.639 | 61 | 2132 | 0.66 |
| 97 | established | BT | 205 | 0.9592 | 0.9184 | 14 | 0.095 | 6 | 78 | 0.66 |
| 97 | import | graph | 205 | 0.8295 | 0.6589 | 0 | 0.679 | 61 | 1997 | 0.62 |
| 97 | import | BT | 205 | 0.8593 | 0.7186 | 7 | 0.883 | 65 | 2676 | 0.76 |
| 100 | established | graph | 211 | 0.6208 | 0.2416 | 0 | 0.697 | 68 | 2616 | 0.65 |
| 100 | established | BT | 211 | 0.9610 | 0.9220 | 9 | 0.095 | 7 | 87 | 0.66 |
| 100 | import | graph | 211 | 0.8655 | 0.7309 | 0 | 0.679 | 70 | 2141 | 0.61 |
| 100 | import | BT | 211 | 0.8790 | 0.7580 | 6 | 0.915 | 71 | 2916 | 0.76 |
| 256 | established | graph | 542 | 0.6668 | 0.3336 | 0 | 0.702 | 254 | 16438 | 2.47 |
| 256 | established | BT | 542 | 0.9630 | 0.9260 | 10 | 0.103 | 14 | 649 | 1.47 |
| 256 | import | graph | 542 | 0.8458 | 0.6915 | 0 | 0.733 | 252 | 19073 | 2.35 |
| 256 | import | BT | 542 | 0.8560 | 0.7120 | 2 | 1.059 | 255 | 28132 | 1.92 |
| 500 | established | graph | 1061 | 0.6457 | 0.2915 | 0 | 0.709 | 486 | 64228 | 7.52 |
| 500 | established | BT | 1061 | 0.9547 | 0.9095 | 28 | 0.107 | 26 | 2793 | 2.82 |
| 500 | import | graph | 1061 | 0.8481 | 0.6963 | 0 | 0.721 | 486 | 67792 | 7.68 |
| 500 | import | BT | 1061 | 0.8565 | 0.7130 | 14 | 1.043 | 487 | 104083 | 3.85 |
