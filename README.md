# District Explorer

A responsive London map built with React, TypeScript, Vite, Tailwind and MapLibre. Includes eight ceremonial counties and all 32 London boroughs, Underground lines and postcode districts, with search, independent selection, category bulk actions, focus controls and London reset. No deployment or backend.

## Run

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. Run `npm test` for data/utility checks and `npm run build` for typechecking and production output. `npm run preview` serves the production build.

## Data and architecture

See public/data/sources.md for provenance and licence. County and borough polygons share boundaries from the ONS December 2024 full-extent local authority district dataset. Run `node scripts/prepare-boroughs.mjs` to regenerate both layers.

App owns independent search and selection state. MapView owns one MapLibre instance and filters shared category layers. Camera movement is explicit. The mobile drawer changes available map height; ResizeObserver updates the map canvas. No selections are persisted across reloads.

## Verification

Six automated checks cover complete official IDs, searching, independent selection, geographic bounds and closed finite rings. Typecheck and production build pass; npm audit reports no vulnerabilities. The MapLibre production bundle triggers Vite's size advisory (approximately 371 kB gzipped including application code).

Browser visual, accessibility, WebGL failure and cold/warm frame-rate verification have not been performed in this environment. Before release, exercise the acceptance table in district-explorer-mvp.md on desktop/mobile and profile one/all selected boroughs. Basemap delivery depends on OpenFreeMap and a network connection.

## Underground objects

All 11 Underground lines are available in their own collapsible group and in search. Bulk actions are scoped to their group; selections share stable IDs and remain synchronized between list/search/map. Route centrelines load independently of borough data. Lines render above borough overlays, with a white casing and standard line colours. Focus fits every branch, while reset retains Greater London bounds. No stations, live status, Overground, DLR or Elizabeth line are added.

`npm test` includes route validity, all-line coverage, metadata consistency, mixed selection and key branch proximity checks. Source revision, ODbL terms and geometry limitations are documented in public/data/sources.md. Browser interaction/performance and independent full route auditing have not been completed.

### Geometry repair

The route pipeline now uses original OSM variants, avoiding the previous processed source's proximity-based branch welds. It preserves detailed curves, chooses representative corridors, removes duplicate edges and applies bounded five-metre corner rounding. MapLibre does not simplify the route source further. Run `node scripts/prepare-underground.mjs` to reproduce the geometry and relation provenance manifest. There are now 16 passing tests, including Oval/Leytonstone regressions. Visual and performance validation in a browser remain outstanding; see the source notes for remaining approximation limits.

### Both-direction update

The latest pipeline includes both passenger directions, drops only exact whole-path duplicates, and removes the earlier corridor selection and edge-splitting algorithms. It retains small bounded corner rounding. `underground-provenance.json` now includes direction and passenger-relation metadata plus upstream fixme notes. Twenty tests pass. The larger data export retains both tracks and overlapping passenger patterns; browser performance remains to be measured.

## Postcode districts

The Postcode districts group contains 302 selectable districts across all 23 postcode areas with positive-area overlap with Greater London. It starts collapsed with no selections. Districts have natural code order, search results, group-specific bulk actions and full-geometry relocate controls. A translucent area-colour fill with transparent diagonal lines and a solid outline uses a fixed colour per postcode area. The stripes repeat every 16 screen pixels: zoom leaves them unchanged, while panning shifts them with the map. The polygons are bundled and load independently of the borough and Underground datasets.

`node scripts/prepare-postcodes.mjs` rebuilds the data from Wikipedia's attached KML pages. Used KML files are archived in `data-sources/postcodes/`; source URLs, revisions, retrieval date, omissions and licence are in `public/data/postcodes-sources.json`. These community-maintained boundaries are approximate. See `public/data/sources.md` for details.


## National Rail

The National Rail operators group selects passenger track by operator. Each of the 14 entries shows its full mapped passenger network, including services entirely outside London. The index supplies the operator colours and zoom bounds. Track geometry loads on first selection.

See the [data preparation notes](public/data/sources.md#national-rail) for the source and rebuild command.
