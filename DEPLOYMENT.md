# Running Mood Garden

Mood Garden uses static HTML, CSS and browser modules. Vercel serves the workspace at the site root and runs the functions in `api/`. Each browser keeps its own archive in IndexedDB.

## Local preview

From the project directory, run `python3 -m http.server 4173 --bind 127.0.0.1` and open [Mood Garden](http://127.0.0.1:4173/). Reuse the same host, port and browser profile to access existing rankings. The static preview supports manual entry, public catalog search, backup, the universe and offline installation. Spotify sign-in needs the Vercel functions.

## Deploy with GitHub and Vercel

1. Copy these files, including `api/`, `assets/`, `sw.js` and the manifest, into the root of the Mood Garden repository. Commit them to the branch used for a Vercel preview. Exclude private archive exports and local environment files.
2. In Vercel, use the existing Mood Garden project and connected GitHub repository. For a new project, import that repository. Set its root to the directory containing `index.html`, choose **Other** for the framework, leave the build command empty and use the project root as the output directory. The application has no build or dependency-install step. [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build)
3. For optional Spotify access, configure `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` and `SPOTIFY_REDIRECT_URI` in Vercel. Set the redirect URI to the exact HTTPS production root, including the trailing slash, and register that same URI in the Spotify application. To test OAuth on a preview, give that environment its own registered callback. The token exchange runs in the function, and its short-lived session cookie is HttpOnly.
4. Open the preview. Create a collection, search for an album, add it and follow **Universe**. Check installation and offline reopening before promoting the preview or merging to the production branch. Use one stable HTTPS domain for ongoing access to the same archive.

## Find and identify albums

**Add albums → Search** uses MusicBrainz release groups and Cover Art Archive artwork. Enter a title, an artist, or words from both. A MusicBrainz account is optional. **Manual** accepts a title, artist, optional release year and optional HTTPS artwork link. Spotify search becomes available in the catalog selector when connected, and **Import** accepts saved albums and playlist links.

Mood Garden first matches provider identifiers, then checks for a single matching artist and album title with compatible release years. Different known years stay distinct. Ambiguous records can be reviewed in the ranking. A missing sleeve leaves the album available to rank.

## Install and use offline

Open the live site online once. On a supported desktop browser, choose its install-app command. On iPhone or iPad, open the website in Safari and use **Share → Add to Home Screen**. Keep the app open until the Rankings sidebar shows **Offline ready**. Rankings and Universe share a service worker that caches both views, their scripts, the sample sleeves and the icons.

You can create collections, enter albums manually, move ranks, explore the universe and use JSON backups offline. The app downloads saved external artwork while online. Availability depends on the source, download completion and free browser storage. A browser can reclaim cached data under storage pressure. [Browser storage limits](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

## Edit a collection in Universe

Drag a cover to place it. Higher cover centers rank first, and covers at equal heights retain their previous order. Shift-click to toggle individual records or drag a rectangle in empty space to select a group. Select **Pan** or hold Space over the canvas to navigate. The selection toolbar changes cover sizes around their centers and applies organization actions to the selected covers.

Undo and redo are shared between Rankings and Universe and retain the last 32 edits per collection on the device. Backups include the current layout and camera position. Restoring a backup starts a fresh edit history. Existing ranking archives receive a one-time pyramid placement that follows their saved order.

## Move an archive to another site or device

In Rankings, open **Archive backup** in the sidebar. On narrow screens first open **Collections**. **Export complete archive** saves the album records, artwork references, collections, ranking order and relationship records. Keep this file private. To restore, select the JSON file, review the counts, then choose **Replace local archive**. Use **Export collection → Mood Garden collection JSON**, then **Import collection…** on the destination, for a shareable single ranking. Choose **Import as new collections** to keep existing collections and layouts. Export the destination archive first if you want to keep a separate copy. Artwork downloads resume when online.

On the first visit to Phase 2 at the **same origin**, the app copies the Phase 1 local archive into IndexedDB, retaining the original local-storage entry. Close older Phase 1 tabs before editing. A different hostname, port, browser profile or device has its own archive. To move your localhost rankings to production, export on localhost and import on the live URL. Publication distributes the application and the fictional sample collection. Each visitor supplies their own listening history.

## Updates

When changing a cached page, script, style or image, update the release number in `version.js` and include any new shell dependency in its file list. The browser installs the shell as a unit. Close older Mood Garden windows and reopen to use the new version. Shell cache updates preserve IndexedDB and the separate artwork cache. [Service worker lifecycle](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

## Release numbers

The numbered public alpha begins at 0.1.3. Use major.minor.patch numbers. Increment patch for fixes and refinements, minor for a new feature release, and major for a breaking release. Before publishing, update the single release number in `version.js` and add a concise entry to `CHANGELOG.md`, then tag the tested commit as vMAJOR.MINOR.PATCH.

## Preserve each release

Before editing, compare local working files with the clean, tagged checkout. Preserve any differences separately as a development snapshot. In that Git checkout run:

    python3 scripts/archive-release.py --dest "/path/outside/the/website/Version Archive" --tests "Verified checks" --issues "Known limitations"

The default destination is Version Archive beside the Git checkout. The script verifies committed source bytes, requires the matching tag, and refuses to overwrite a release. After testing, update version.js and CHANGELOG.md, commit, tag, deploy, verify the live files, and run the archive command again. Keep JSON collection backups separately from source archives.

Library sort and direction are preferences for the current browser and site. A collection backup retains available release dates at their original precision. Older records continue to sort by their known year. Closing older site tabs allows the updated offline shell to activate.

## Collection files and transfer services

Each collection stores ordered shared album IDs and its own spatial records. Duplicate collection copies the exact order and coordinates. Add to appends missing IDs in source rank order. Create new collection from a selection lays out a fresh pyramid. Collection JSON retains the selected albums’ coordinates, including gaps. Import creates a new collection, preserves existing metadata, and matches stable identifiers. The separate archive backup includes private history and remains compatible with earlier backups.

Album and playlist CSVs use UTF-8, comma-separated fields, doubled quotation marks and CRLF records. Album CSV prefixes formula-like cells with an apostrophe for spreadsheets. Track CSV retains literal titles for matching and includes title, artist, album and isrc. Countdown reverses album blocks only. Plain text and album CSV keep the original collection ranks. JSON always uses canonical order.

MusicBrainz track lookups begin on Prepare playlist. Each confirmed edition and its ordered tracks are cached in a separate local IndexedDB database. Cached exports work offline. Uncached lookups require the Vercel function (use Vercel's local development server for this capability) and network access. This endpoint needs no credentials. Automatic matching processes the whole selection before review. Inspect suggestions, override editions, or skip unresolved albums before downloading. Review all and Strict automatic are available in the export panel. Partial downloads include “partial” in the filename.

Upload a playlist CSV to Soundiiz or TuneMyMusic, review the track matches, select a streaming destination and create the playlist there. Soundiiz documents one file up to 2 MB at a time. TuneMyMusic offers column mapping. Destination availability, pricing, transfer limits and handling of repeated tracks are service-specific. [Soundiiz CSV specification](https://support.soundiiz.com/hc/en-us/articles/360010006793-What-is-the-CSV-format-to-import-playlists-and-favorites) · [TuneMyMusic file importer](https://www.tunemymusic.com/transfer/file-to-spotify)

## Statistics metadata and layouts

Statistics reads the local archive and confirmed track cache. **Coverage → Improve metadata** uses the existing Vercel track-metadata function and needs a network connection for uncached fields. The check can be scoped to a collection, rank range, Album Library or selected albums. An unavailable field is eligible again after 30 days or by explicit retry. The calendar uses the stored release date at its known precision. Album genre statistics use genre classifications from the release or its group. Other catalog tags stay separate.

Each dashboard preset remembers its own chart settings in this browser. Complete backups include those preferences. D3 Hierarchy 3.1.2 is bundled locally for circle packing and proportional treemaps. Its ISC notice is in assets/vendor. No runtime CDN or dependency installation is required.

## Alpha 0.1.17 release notes

The production shell uses the version from `version.js` and caches the local Newsreader font. Include the font and its license when packaging. Close older Mood Garden tabs and reopen the production URL to activate a waiting service worker. Keep site data intact. The artwork cache, IndexedDB archive, local preferences and backup formats are unchanged.

Verification used isolated Chrome profiles, emulated phone layouts and simulated playlist responses. Live Spotify authentication and physical mobile touch interactions still need separate checks.
