# Reflection presentation measurements

Single observations, local HTTP on macOS, isolated headless Chrome 158, eight logical cores. Fictional albums without external artwork. Times are milliseconds; heap is approximate used JavaScript heap in MB sampled after both inspections. Zoom measures dispatch and transform update rather than screen refresh latency.

| Albums | Warm setup | Begin | Decision saved | Bracket switch | Organic switch | Bracket zoom | Heap MB |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 25 | 27.6 | 12.8 | 6.5 | 19.2 | 7.9 | 3.2 | 3.0 |
| 97 | 20.6 | 14.7 | 7.0 | 31.3 | 7.6 | 6.6 | 8.0 |
| 100 | 25.8 | 13.0 | 6.2 | 29.6 | 10.4 | 6.3 | 12.0 |
| 256 | 21.2 | 21.0 | 11.1 | 51.3 | 33.7 | 10.2 | 8.0 |
| 500 | 24.2 | 22.5 | 15.2 | 91.9 | 64.0 | 26.4 | 16.0 |

The 0.1.9 baseline at 500 albums measured 30.2 ms for warm setup, 23.1 ms to begin, 16 ms to save and 13.9 ms to display the previous bracket list. The new connected bracket takes longer to mount. The first-ever empty-profile setup measured 403 ms compared with 386 ms previously; both exceed the 200 ms target. See reflection-performance.md for the previous five-size run. Repeated navigation and cleanup were exercised, but the heap samples are not a long-running leak analysis.

## Version 0.1.11

One local desktop Chrome 158 run at 1440 × 900 with fictional collections and no network artwork. Times are milliseconds from the action to the observable change in the document. They exclude display refresh and are not production network measurements.

| Albums | Warm setup | Begin | Decision saved | Switch to Bracket | Switch to Organic Universe |
|---:|---:|---:|---:|---:|---:|
| 25 | 27.1 | 20.3 | 5.5 | 19.0 | 7.2 |
| 97 | 27.6 | 11.5 | 8.7 | 24.5 | 10.8 |
| 122 | 22.9 | 11.6 | 6.7 | 24.8 | 12.7 |
| 256 | 25.4 | 14.4 | 8.9 | 38.8 | 19.6 |
| 500 | 37.5 | 21.6 | 15.4 | 83.4 | 49.1 |

The first empty-profile setup took 306.7 ms, above the 200 ms target. Each size exercised bracket framing, fit, focus, manual matchup choice, zoom, undo, live ranking updates, Organic camera continuity, mode changes, archive access and return navigation.

## Version 0.1.12 comparison pipeline

Matched local headless Chrome runs, 1440 × 900, 97 fictional albums sharing eight local artwork assets, fifteen consecutive primary-path decisions in Bracket with automatic advance. Values are mean milliseconds. Timing wrappers were applied only to the profiling copy. The stages overlap. The store operation includes ranking and bracket processing. Scene update is part of rendering.

| Measurement | 0.1.11 | 0.1.12 |
|---|---:|---:|
| Synchronous click handler | 0.13 | 0.21 |
| Decision persistence including derived calculations | 10.02 | 5.67 |
| Placement calculation | 0.14 | 0.27 |
| Bracket progression calculation | 0.23 | 0.18 |
| Scene update | 13.93 | 3.35 |
| Session render | 16.97 | 4.88 |
| Click to next comparison in the document | 27.21 | 10.75 |

The old handler showed its saving indicator synchronously, and each render detached and reattached the whole scene. The new renderer keeps the active scene mounted and skips unchanged geometry writes. The indicator appears after 180 ms only if a save is still pending. The next pair still waits for the durable decision. Timing ends at the DOM update and excludes display refresh, delayed layout work, and remote artwork download. Differences in storage latency include run-to-run variation.
