# District Explorer

A responsive map built with React, TypeScript, Vite, Tailwind and MapLibre. Explore boundaries, postcode districts, roads and transport services, search or build custom queries, and display your current location. The application runs in the browser without an application server.

## Run

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. Run `npm test` for data/utility checks and `npm run build` for typechecking and production output. `npm run preview` serves the production build.

## Data and architecture

See data-sources/sources.md for provenance and licence. County and borough polygons share boundaries from the ONS December 2024 full-extent local authority district dataset. Run `node scripts/prepare-boroughs.mjs` to regenerate both layers.

The application shell in `src/app` coordinates selection, the catalogue, details and queries. Feature code and its tests live together in `src/features`. The map owns one MapLibre instance. A resize observer keeps it aligned with the mobile drawer. Camera movement is explicit and selections reset on reload.

The stylesheet entry point in `src/styles` controls cascade order. Rail preparation writes the generated corridor index to `src/data`. Run data preparation commands from the project root. Shared route helpers and their tests live in `scripts/shared`.

## Verification

Run `npm test` for application and route-processing tests, `npm run build` for typechecking and production output, and `python scripts/test_postcode_cleanup.py` with Shapely 2 installed for postcode geometry checks. See the [refactor audit](docs/refactor-audit.md) for measurements and coverage limits. Live basemap delivery depends on OpenFreeMap and a network connection.

## Underground objects

All 11 Underground lines are available in their own group and in search. Bulk actions are scoped to their group. Stable IDs keep the list, search and map in sync. Route centrelines load independently of borough data. Lines render above borough overlays, with a white casing and standard line colours. Focus fits every branch, while reset retains Greater London bounds.

`npm test` includes route validity, all-line coverage, metadata consistency, mixed selection and key branch proximity checks. Source revision, ODbL terms and geometry limitations are documented in data-sources/sources.md. Browser interaction/performance and independent full route auditing have not been completed.

### Geometry repair

The route pipeline now uses original OSM variants, avoiding the previous processed source's proximity-based branch welds. It preserves detailed curves, chooses representative corridors, removes duplicate edges and applies bounded five-metre corner rounding. MapLibre does not simplify the route source further. Run `node scripts/prepare-underground.mjs` to reproduce the geometry and relation provenance manifest. There are now 16 passing tests, including Oval/Leytonstone regressions. Visual and performance validation in a browser remain outstanding; see the source notes for remaining approximation limits.

### Both-direction update

The latest pipeline includes both passenger directions, drops only exact whole-path duplicates, and removes the earlier corridor selection and edge-splitting algorithms. It retains small bounded corner rounding. `underground-provenance.json` now includes direction and passenger-relation metadata plus upstream fixme notes. Twenty tests pass. The larger data export retains both tracks and overlapping passenger patterns; browser performance remains to be measured.

## Postcode districts

The Postcode districts group contains 2,753 selectable districts across 120 postcode areas in England, Scotland and Wales. It starts collapsed with no selections. Districts have natural code order, search results, group-specific bulk actions and full-geometry relocate controls. The polygons are bundled and load independently of the borough and Underground datasets.

`node scripts/prepare-postcodes.mjs` rebuilds the polygons, shared borders and source manifest from the supplied GeoJSON in `data-sources/postcodes/`. Both former CR9 components are now part of CR0. The original 296 source districts take precedence over the Great Britain additions in `gb/`. The [coverage manifest](public/data/postcodes-sources.json) lists the 116 unsuccessful downloads still missing after the merge. Northern Ireland is excluded.


## National Rail

The National Rail operators group selects passenger track by operator. Each of the 14 entries shows its full mapped passenger network, including services entirely outside London. The index supplies the operator colours and zoom bounds. Track geometry loads on first selection.

See the [data preparation notes](data-sources/sources.md#national-rail) for the source and rebuild command.
