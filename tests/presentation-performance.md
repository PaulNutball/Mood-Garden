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
