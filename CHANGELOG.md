# Mood Garden releases

## 0.1.17

The approved redesign unifies navigation, typography and controls across Rankings, Library, Universe, Reflection, Statistics and Original cosmos. Reflection previews selected covers, and Statistics adds interactive record labels and a metadata coverage meter. Album artwork now uses a dedicated 2px radius and fits inside square frames without cropping. Existing spatial transforms and interface rounding remain intact.

The offline shell includes the bundled Newsreader font. No archive or backup migration is required. Visual image exports remain scheduled for Alpha 0.1.18.

## 0.1.16

Statistics now opens with a customizable visual dashboard. Six saved layouts support independent sources and rank ranges, chart settings, focus, resizing, duplication and reordering. Shared charts cover artist diversity, era and genre distributions, rankings, overlap, Reflection and metadata coverage. Select a mark or legend to inspect its albums and build a collection.

Improve Metadata explicitly retrieves missing album fields from MusicBrainz, retains the distinction between original and edition dates, and saves each completed album locally. Recently unresolved fields can be retried. Full backups carry enriched metadata and dashboard preferences.

## 0.1.15
Statistics explores the library or a canonical rank range, with artist, genre, era, release-month and metadata coverage views. Compare group representation with rank preferences, inspect shared and unique collection members and relative-order agreement, and explore recorded Reflection history on demand. Chart results can be saved to collections. Reliable cached release listings contribute known tracks and runtime, and additional catalog lookups require an explicit action.

## 0.1.14
Stability maintenance validates the saved library at startup, preserves unresolved Reflection decisions for download, and restores validated backups with a retained copy of the previous archive. Full exports flag missing historical sessions and require acknowledgment for partial downloads. Playlist cache connections can retry after failure. Imports use stable identity evidence, and Rankings reuses the identity index within each search result batch. Project guidance is in AGENTS.md.

Hotfix: Rankings keeps the header, sidebar and collection tools in place while albums scroll to either end of the list.

Hotfix: Rankings fills the available viewport below the toolbar, including after resizing. The same album list handles edge scrolling during drag.

Playlist preparation works through the entire selection before opening inline review. Automatic matching considers identity, release group, edition, artist, release type, official status, track count, year and format. It compares a shortlist of ordered track listings. Automatic, Review all and Strict automatic preferences are saved locally. Manual overrides and matching evidence are stored per library album. Unresolved albums require a choice or explicit skip.

Rankings now scrolls the collection list during a single-album drag near either vertical edge. The insertion indicator follows the visible row under a stationary pointer. Drops use the existing ranking, persistence and undo/redo operations.

## 0.1.13
Rankings can duplicate a collection with its exact Universe arrangement, append selected albums to another collection with undo, or create a collection with a fresh layout from a selection. Collections share library albums and keep independent rankings and positions.

Export a whole collection or selection as ranked album CSV, countdown or ranked text, playlist track CSV, or portable Mood Garden JSON. Original rank labels survive filtering and countdown. Individual collection imports preserve artwork references, positions and sizes, resolve stable album identities and create a separate collection. The existing complete backup remains available.

Playlist preparation runs on demand. Confirm a MusicBrainz edition, reuse its cached track listing, or explicitly skip unresolved albums and download a partial playlist. The download includes guidance for Soundiiz and TuneMyMusic. Shared utilities expose ranked membership, album metadata, export snapshots and collection operations for future Statistics work.

## 0.1.12
Reflection opens directly in its sidebar with an empty workspace. Spatial presentations share larger, adaptive square covers. New decisions omit notes and retain compatibility with historical notes. Organic Universe emphasizes the current pair at 150% and offers horizontal collision cleanup with a separate undo. Bracket focus places the current fixture near the left edge while retaining user zoom.

Required fixtures now determine the session endpoint. Deferred fixtures can be reopened explicitly. Completing the final or reset final opens saved Reflection Results with the full collection ranking, actual event markers, final undo, and completed bracket inspection. Users can reopen archived completed results from Previous Reflections. Comparisons keep their recovery journal and transactional ranking update. Stable scene nodes stay mounted during progression. See tests/presentation-performance.md for timings.

## 0.1.11
Album Library uses full-height rows with artwork, membership, and details together. Filter and Sort work together. Library order remains the default. Title, artist, release year, release date, and date added support both directions. Unknown dates stay last. Year-only and month-only dates keep their precision. Matching keys use album title, artist, then identifier to resolve ties. Sort preferences are stored on the device.

Rankings gives the collection name its own heading and groups Select all with Add albums. Reflection shares one control sidebar across all three presentations. Minimal places the comparison in the main workspace. Bracket and Organic Universe keep it in the sidebar. The bracket opens on the active fixture and offers explicit focus and fit controls. Manual advance retains the recorded comparison until another is chosen.

## 0.1.10
Rankings, Universe and Reflection share the compact Universe navigation. Rankings opens directly on the selected collection. Universe selection actions sit beside Select all. Reflection can display the saved spatial arrangement or a connected bracket behind its shared comparison controls. Inspect either background, choose an eligible bracket fixture, and switch between automatic and manual progression. Release archives are generated from clean tagged source with scripts/archive-release.py.

## 0.1.9
Reflection opens at setup. New sessions use the current collection ranking as their fixed baseline. Each decisive response saves the ranking and vertical Universe order together with the comparison. Nearby Rankings and Mixed add fresh seeding options. Start fresh preserves the saved ranking. Restoring the pre-session ranking requires confirmation. Resume explicitly continues a compatible session.

Previous Reflections lists summaries on demand and loads individual histories for review, export or deletion. Older backups remain importable. Calculation results are reused across presentation changes and review. The placement formula is unchanged.

## 0.1.8
Reflection estimates placement from regularized Bradley–Terry strengths. Each decisive event contributes once, including repeated comparisons. Brackets schedule comparisons. The graph identifies cycles and placement disagreements for follow-up. Established and previously accepted rankings use a Gaussian prior centered on their rank; recognizable append-only imports use a neutral prior. Ambiguous collection histories default to established. Same-Same, skips and byes supply no decisive observations.

Review now has a wide, scrollable results table with original and emerging positions, artwork, signed movement, chronological comparison markers, path records and placement details. Expand Placement to move an album or enter a participating rank. Rows also support dragging. Manual adjustments have their own undo history.

## 0.1.7
Reflection now builds a directed preference graph from the ordered session history. Consistent direct decisions and their transitive implications constrain the emerging order. Contradictory groups are identified during review. Inside each group, the balance of recorded preferences determines a provisional placement, followed by supporting evidence and original order for ties.

Among eligible groups, supporting evidence uses the 0.1.6 smoothed path ratios (Primary 1.4, Rediscovery and supplemental 1 each), stage progression and opponent strength. The confidence multiplier is max(0, decisive comparisons − 1) / (decisive comparisons + 4). A single decision establishes its edge immediately. Original order breaks otherwise equivalent placements. Finalists follow the same constraints.

One continuous session replaces depth settings. Deferred fixtures leave other branches available. Refinement considers contradictions, equal resonance, unsupported nearby placements and skipped pairings. Listeners may revisit a fixture explicitly and finish with unresolved placements. Finishing a bracket no longer pins its finalists or interrupts reflection.

Active structured sessions retain their seeds, fixtures, notes and decisions. Historical results remain available with a separate recalculation action.

## 0.1.6
Collection switching in Reflection, undoable bulk removal in Rankings, and seeded primary and rediscovery paths with evidence-weighted placement. Existing adaptive sessions retain their original engine.

## 0.1.5
Reflection sessions, adaptive pairings, private notes, three presentation modes, emerging rank review, and portable session history. Collection search now stays inline.

## 0.1.4
Collection search in Rankings and Universe, individual and complete archive backups, two-axis trackpad panning, cursor-centered pinch zoom, and a contextual collection heading. Pyramid is the new default layout. Iceberg remains available.

## 0.1.3
Collection management, library filtering and bulk selection, and a more compact Universe workspace.

### Reflection placement in 0.1.6

Structured sessions persist the seed order and replay recorded fixture decisions. Empty slots advance automatically and add no evidence. A second decisive non-preference ends standard progression. If the Rediscovery finalist is preferred in the first final, a second final settles the placement.

Each path uses a centered preference ratio, (preferences − non-preferences) / (decisions + 4). The four neutral observations temper small samples. Primary evidence has weight 1.4, Rediscovery and supplemental/final evidence each have weight 1. The model adds 0.045 per furthest decisive stage in each path and 0.1 times mean decisive-opponent evidence. It blends this evidence with the starting order, weighted by the number of decisive comparisons versus six prior observations. Original order breaks ties. A completed final fixes the first two positions before manual refinement.

Same-Same and skips defer a fixture. Other ready fixtures proceed independently. If every remaining fixture depends on a deferred decision, review offers explicit revisits and optional placement comparisons. Quick offers approximate review after a primary bracket's worth of responses. Deep suggests review after the bracket and additional placement comparisons. Open continues until the listener chooses review.
