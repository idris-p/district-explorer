# Boundary sources

Source: Greater London Authority / Ordnance Survey, London Boroughs (OS Boundary-Line extract, 1:10,000 scale).
https://data.london.gov.uk/dataset/london-boroughs-e55pw

Download: https://data.london.gov.uk/download/e55pw/9502cdec-5df0-46e3-8aa1-2b5c5233a31f/London_Boroughs.gpkg
Retrieved 26 November 2026. Catalogue identifies 2018 boundaries; GeoPackage records last_change 2019-07-04. These are not asserted to be the latest legal boundaries.
Layer: london_boroughs, all 33 authorities including City of London. Includes Thames water within administrative polygons, unlike the previous London_Borough_Excluding_MHW dataset.
Licence: Open Government Licence v3.0, https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/
Contains public sector information licensed under the Open Government Licence v3.0. Contains OS data © Crown copyright and database right 2018.

Preparation: scripts/prepare-boroughs.mjs downloads the GeoPackage, reads its 2D WKB polygons with Node 24 SQLite, normalizes official codes/names and reprojects EPSG:27700 to WGS84 using Mapshaper. No simplification or geometry cleaning is applied. Export has 45,856 vertices and is approximately 1.87 MB. The source retains substantially more geometry than the previous 20%-vertex simplified export.

Regression tests verify Thames coverage near Westminster and Tower Bridge, alongside all 33 IDs and finite closed rings. Browser visual verification remains outstanding.

Basemap: OpenFreeMap Positron, https://openfreemap.org/ , with OpenMapTiles and OpenStreetMap attribution supplied by the style. Basemap requires internet connectivity; administrative boundaries are hidden.

## Underground centrelines

Bundled file: underground.geojson (28 segments, 11 lines). Rebuild with `node scripts/prepare-underground.mjs`.
Source: https://github.com/ghcpuman902/tfl-components/blob/f4b8f8db28bacac3386dcaed178a955175805a33/public/data/geography/tube-geometry.json
Pinned revision: f4b8f8db28bacac3386dcaed178a955175805a33. Retrieved 25 November 2026.
Origin declaration: https://github.com/ghcpuman902/tfl-components/blob/f4b8f8db28bacac3386dcaed178a955175805a33/data/geography/ORIGIN.md

Track geometry © OpenStreetMap contributors, licensed under ODbL 1.0: https://opendatacommons.org/licenses/odbl/1-0/ and https://www.openstreetmap.org/copyright . This bundled adapted route dataset is distributed under ODbL 1.0; download underground.geojson alongside this source notice. Line names and colour metadata credit Transport for London (TfL Open Data).

The upstream dataset merges directional tracks into geographical centrelines, retaining passenger branches. It was derived from OSM route variants, copied upstream in August 2026. We retained its 2,372 vertices without further simplification, removed station features, and normalized IDs/names. This is not survey-grade tunnel geometry or live service data. Shared routes overlap; route geometry can contain upstream generalisation and small discontinuities. The dataset includes full outer branches beyond Greater London.

Automated verification checks all 11 IDs and proximity to key branch endpoints/extensions (400 m tolerance, a coarse completeness check rather than a claimed positional accuracy). Full independent OSM/TfL route-by-route auditing and browser visual inspection remain outstanding.

## Route geometry repair (25 November 2026)

This supersedes the earlier 28-segment centreline export described above. The preparation script now reads the original OSM route variants at the same pinned revision:
https://github.com/ghcpuman902/tfl-components/blob/f4b8f8db28bacac3386dcaed178a955175805a33/data/geography/tube-geometry.json

The former upstream centreline contained aggressive branch welding and sparse geometry around Oval and Leytonstone. We no longer use that processed dataset. Selection now prefers long continuous original routes, retaining a further variant when it adds more than 100 metres of corridor not already represented within 30 metres and a parallel-tangent threshold of 0.94. Exact repeated edges are removed; no new straight connections are drawn and no branch ends are moved to nearby tracks. Separate genuine source alignments may remain where merging would distort geography. This is a representative-track approximation to a centreline, not an averaged track survey.

Quadratic corner rounding uses a maximum five-metre trimming radius, capped at one quarter of either adjacent segment, with original path endpoints retained. All generated corner points remain within five metres of their original vertex. MapLibre GeoJSON tolerance is zero. The output has 72 paths and 77,059 vertices. The machine-readable underground-provenance.json records all chosen source relations and the pinned revision.

Regression checks cover original branch coverage, added local detail, removal of the old Oval attachment, finite paths and bounded corner smoothing. Browser before/after inspection, a complete independent junction audit and all-lines performance profiling remain unverified. Raw OSM geometry can still contain inaccuracies; this pipeline avoids concealing them with large geometric displacements.

## Both-direction rendering (26 November 2026, current pipeline)

This supersedes the representative-corridor selection described above. All 208 raw passenger-route paths are now considered; 37 exact whole-path duplicates are removed, producing 171 paths with 215,667 vertices. Both directions remain part of the same line toggle. Distinct parallel tracks are preserved even when very close together. Shared stretches are not cut into fragments. No distance matching, tangent matching, longest-route selection, welding or artificial offsets remain.

Direction and service evidence comes from the same pinned revision's data/geography/osm-cache/tube-route-stops.json. All 96 source relations have passenger subway tags and explicit termini; none are tagged as depot, inactive or non-passenger routes. The importer rejects those categories and stops for missing/ambiguous metadata. It records all accepted direction labels, relation IDs, exact-duplicate mappings, exclusions and source fixme notes in underground-provenance.json. Underlying way-level depot classification is not present in this cache; no independent way-by-way service audit has been performed. Permanent service eligibility reflects the pinned OSM snapshot, not live closures.

Only whole-path exact duplicates (including the same geometry reversed) are merged; both relation directions remain in provenance. Existing bounded five-metre corner rounding and original endpoints are retained. Coloured strokes remain opaque, with round caps/joins and source tolerance zero. Tests verify both directions per line, Northern central branches, exclusion rules, parallel-track preservation, branch coverage and local geometry regressions. Browser visual and all-lines performance checks remain unverified.

