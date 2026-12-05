# Reflection 0.1.9 browser measurements

Local HTTP server, macOS, headless Chrome 158, isolated profile reporting eight logical cores. These are individual desktop observations using fictional metadata. Navigation readiness was measured from navigation start to the first functional setup or ranking rows. Cold collection navigations bypassed both the HTTP cache and the service worker. A separate first launch with an empty browser profile and initial database setup took 386 ms. The 200 ms target was missed for that first launch.

| Albums | Cold setup | Warm setup | Begin | Acknowledge click | Ranking saved and view updated | Switch to bracket | Return to Rankings | Archive summaries |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 25 | 37.7 | 21.1 | 17.3 | 0.5 | 6.6 | 4.9 | 72.5 | 4.7 |
| 97 | 24.4 | 20.8 | 10.7 | 0.2 | 5.9 | 4.4 | 28.9 | 5.2 |
| 100 | 23.1 | 23.8 | 13.8 | 0.2 | 6.1 | 5.1 | 33.9 | 4.6 |
| 256 | 26.3 | 25.7 | 17.8 | 0.2 | 11.4 | 10.6 | 29.0 | 4.9 |
| 500 | 22.7 | 30.2 | 23.1 | 0.2 | 16.0 | 13.9 | 31.4 | 5.1 |

Times are milliseconds. Acknowledgement measures the synchronous click handler updating the saving status, not display hardware latency. Each row used a newly seeded collection and a first decisive comparison. Longer individual active sessions and real artwork can have different costs.

## History profile

A 97-album collection with 80 completed sessions and 15,520 comparison events took 149.6 ms to reach setup on 0.1.8 and 30.2 ms on 0.1.9. A separate timing of the old full-store read measured 10.1 ms; recalculating the historical orders took 54.9 ms. The closed history contained 16,000 elements. The corresponding new core-store read took 0.8 ms. Initial navigation calculated zero historical rankings and produced zero archive elements. The reported 30-second delay was not reproduced on this fixture.

## Persistence and calculation

Pending decisions are journaled locally before calculation. One version-checked IndexedDB transaction writes the event, ranking, layout and next pairing. Subsequent store reads recover interrupted decisions idempotently. The session baseline stays fixed. Completed event histories are stored separately; full backups join them inside a read transaction. Resume checks membership and order, and preserves intervening spatial edits.

Only the active evidence revision is cached. Changing presentation or opening results reuses that model. Same-Same and skip refresh the graph and scheduler and reuse previously fitted strengths when available. Measured comparison latency supported keeping the synchronous model on the main thread. No background worker or polling loop was introduced.
