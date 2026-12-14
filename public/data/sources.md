# Boundary sources

The 32 London boroughs, the City of London, Greater London and its six surrounding ceremonial counties use the [ONS December 2024 full-extent local authority district boundaries](https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_December_2024_Boundaries_UK_BFE/FeatureServer/0). Contains OS data © Crown copyright and database right 2024. Contains public sector information licensed under the Open Government Licence v3.0.

Run `node scripts/prepare-boroughs.mjs` to build both levels from the same district edges. Districts are dissolved into ceremonial counties including their unitary authorities. Greater London comprises the 32 boroughs and surrounds the separate City of London county. [OS ceremonial county definitions](https://docs.os.uk/os-downloads/products/areas-and-zones-portfolio/boundary-line/guide-to-ceremonial-county-boundaries)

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

## Postcode districts

The supplied Google Maps boundary export is archived in `data-sources/postcodes/`, with one GeoJSON file per available district. The importer excludes duplicate codes SE1P and NW1W. It removes solid rectangular components and otherwise preserves each district’s largest polygon and removes detached polygons fully covered by a single polygon of another district. Partially overlapping pieces retain their original coordinates. WC1A and WC1R are inferred from the enclosed gaps between the surrounding supplied districts. E20 uses the E20 placemark from the [Wikipedia E postcode area KML](https://en.wikipedia.org/w/index.php?oldid=1327761907), converted to GeoJSON (Wikipedia contributors, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)). E15 includes the previously unassigned enclosed area surrounding E20. The original download report is retained for reference.

Run `node scripts/prepare-postcodes.mjs` to regenerate the postcode polygons, shared borders between postcode areas and [coverage manifest](postcodes-sources.json).

Small enclosed square gaps are split between the surrounding postcode boundaries. The detector uses local ground metres, at least three visible corners and a fitted side length of 4–16 metres. For gaps with a narrow protrusion, it fits a square to a surviving straight edge and checks how much of the gap that square covers. It skips candidates intersecting mapped water, waterways or natural terrain in the regional OpenStreetMap extracts. The repair and exclusion GeoJSON files are archived in `data-sources/`. Terrain checks use data from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

After changing district boundaries, run `node scripts/prepare-postcodes.mjs --gap-inputs`. Then run `python scripts/prepare-postcode-gaps.py .data-temp/postcodes-base.geojson .data-temp/coverage.json <regional PBF files>` with Shapely 2.1+, GEOS 3.12+ and pyosmium. Supply the extracts for Greater London, Berkshire, Buckinghamshire, Essex, Hertfordshire, Kent, Surrey and West Sussex. Finally run the normal postcode build. The nearest-boundary partition samples segments at intervals of at most 25 cm.

## TfL modes

[Download the bundled route geometry](tfl-modes.geojson). Track and cableway geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distributed under ODbL 1.0. The three rail networks use the OSM geometry exported by tfl-components at the revision in the [source manifest](tfl-modes-sources.json). The cableway uses archived OSM way 731763350, version 24, with its original nodes. Contains public sector information supplied by Transport for London under the Open Government Licence v3.0.

Rebuild with `node scripts/prepare-tfl-modes.mjs`. The manifest identifies each input path and records the distance from each inbound and outbound TfL stop to the nearest exported vertex. This compares stop coverage, not live service or track alignment between stops.

## Track member audit

Underground, Elizabeth line, DLR and tram overlays now render individual passenger-route member ways. This supersedes the flattened-path imports described above. The route-member snapshot in `data-sources/route-member-ways.json.gz` records relation and way versions, member IDs and node coordinates from the OSM API. Each map path follows a single way and is rounded only within that way. Distinct tracks and genuine loops are retained. A way shared by several routes of the same line is drawn once. The cable car uses its separately archived OSM way.

## London Overground

[Download the six Overground lines](overground.geojson). Service names come from the [TfL Overground catalogue](https://api.tfl.gov.uk/Line/Mode/overground). Route relation IDs and line colours come from the [pinned route index](https://github.com/ghcpuman902/tfl-components/blob/f4b8f8db28bacac3386dcaed178a955175805a33/data/geography/overground-geometry.json). Each line draws its mapped passenger track ways individually, including branches in both directions. Geometry © OpenStreetMap contributors (ODbL). Contains public sector information supplied by Transport for London under the Open Government Licence v3.0.

Rebuild with `node scripts/prepare-overground.mjs`. The bundled snapshot in `data-sources/overground-ways.json.gz` records the retrieval date, relation and way versions, and node coordinates.

## London bus routes

The [route index](bus-index.json) contains all 677 public routes in the TfL bus catalogue used for this import. The [geometry](bus-routes.geojson) uses the TfL iBus base version 20261127, valid from 26 November to 22 December 2026. Each feature follows one contract, direction and run in source sequence order. Night and other contract variants use the public service number from the matching iBus Line table. The [manifest](bus-sources.json) records runs, URLs and contracts outside the public catalogue. The seven single-direction routes (628, 685, H2, H9, H10, H18 and H19) also have only one published direction in the TfL Unified API.

Contains public sector information supplied by Transport for London under the Open Government Licence v3.0. [TfL iBus specification](https://ibus.data.tfl.gov.uk/ibus-static-data-documentation.pdf).

The bus overlay follows road centrelines from the 30 November 2026 regional OpenStreetMap extracts. Bus-accessible roads, slip roads, and mapped station roads are matched to the ordered TfL observations during preparation. Unmatched spans retain their TfL observations. The [fallback report](bus-road-fallbacks.json) lists those spans longest first, using inclusive zero-based observation indices within each ordered run. Distance percentages are weighted by original TfL trace length. Road geometry © OpenStreetMap contributors, distributed under ODbL 1.0. [Geofabrik England downloads](https://download.geofabrik.de/europe/united-kingdom/england/) · [OSM copyright](https://www.openstreetmap.org/copyright).

To rebuild from archived inputs:

1. Run `node scripts/prepare-buses.mjs GEOMETRY.zip LINE.zip CATALOGUE.json --trace .data-temp/tfl.geojson`.
2. Download the dated regional PBFs listed under `alignment.snapshots` in the manifest, verifying their SHA-256 hashes. Use the Greater London extract for the local filename `london-261130.osm.pbf`. Each region's Geofabrik download directory contains its dated extracts.
3. Run `uv run --with osmium python scripts/extract-bus-roads.py .data-temp/tfl.geojson .data-temp/bus-road-network.gz PBF_PATHS`, replacing PBF_PATHS with the individual downloaded filenames. Use Python 3.11 or newer.
4. Run `node --max-old-space-size=6500 scripts/prepare-buses.mjs GEOMETRY.zip LINE.zip CATALOGUE.json .data-temp/bus-road-network.gz`. This regenerates the rendered geometry, route bounds, source manifest and fallback report. The browser loads only the prepared geometry when a bus route is selected.

## National Rail

The [operator catalogue](national-rail-index.json) lists the selectable brands. The [geometry](national-rail.geojson) uses passenger-route track members from the 30 November 2026 [Geofabrik Great Britain extract](https://download.geofabrik.de/europe/great-britain-261130.osm.pbf). Geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under ODbL 1.0. The [source manifest](national-rail-sources.json) records the input checksum, selected scope, and contributing OSM relation IDs and names.

Every mapped passenger route identified with a listed brand is eligible across Great Britain, including Southeastern High Speed and Luton DART. Track is deduplicated within each operator, with separate paths for distinct ways. Service coverage reflects the mapped passenger relations in the extract. The 13 mainline colours use the operator entries in the [2 December 2026 GB Transit feed](https://github.com/planarnetwork/gb-transit/releases/tag/feed-2026-12-02). DART uses gold.

From the repository root, run `uv run --with osmium python scripts/prepare-national-rail.py PATH_TO_GREAT_BRITAIN.osm.pbf` with Python 3.11 or later. Selectable brands and matching aliases are maintained in `data-sources/national-rail-operators.json`.

## Stations

The four station groups use a [bundled station catalogue](stations.geojson). Underground, Overground, DLR, Elizabeth line and tram station memberships come from the [TfL Unified API](https://api.tfl.gov.uk/). Contains public sector information supplied by Transport for London under the Open Government Licence v3.0.

National Rail service memberships use public passenger calls in the [2 December 2026 GB Transit National Rail feed](https://github.com/planarnetwork/gb-transit/releases/tag/feed-2026-12-02), derived from Rail Delivery Group timetable data and Department for Transport NaPTAN station locations. Platforms are rolled up to parent stations. Source hub and station codes link interchange markers. Cable car and DART stops are excluded. The menu and station markers use the supplied [National Rail artwork](../icons/transport/rail.svg).

Run `python scripts/prepare-stations.py` from the project root to download or reuse cached inputs and rebuild the catalogue. The [station source manifest](station-sources.json) lists the release, input URLs and SHA-256 checksums.
Station roundel artwork is bundled from Wikimedia Commons: [Underground](https://commons.wikimedia.org/wiki/File:Underground.svg), [Overground](https://commons.wikimedia.org/wiki/File:Overground_roundel.svg), [DLR](https://commons.wikimedia.org/wiki/File:DLR_roundel.svg), [Elizabeth line](https://commons.wikimedia.org/wiki/File:Elizabeth_line_roundel.svg) and [Trams](https://commons.wikimedia.org/wiki/File:Tramlink_roundel.svg). The map adds a white outline to each TfL mark.

## Bus stops and stands

The bundled bus stop catalogue uses the 27 November 2026 TfL iBus stop points and per-contract patterns for the routes listed in the bus source manifest. Run `python scripts/prepare-bus-stops.py` to rebuild it. Source files come from the [TfL iBus release](https://ibus.data.tfl.gov.uk/#Base_Version_20261127/). Contains public sector information supplied by Transport for London under the Open Government Licence v3.0.

Passenger stops are linked through in-service patterns. Stand memberships also include route turning manoeuvres. A location is a **Bus stop** if any in-service pattern calls there before its final call, including at the start of a journey. All other included locations are labelled **Bus stand**. Stands with no matching passenger or turning pattern remain individually selectable. Garage journeys, virtual points and timetable-only locations are excluded. Coverage depends on the stand names, classifications and coordinates supplied by TfL. [iBus data model](https://ibus.data.tfl.gov.uk/ibus-static-data-documentation.pdf) and [TfL stop types, Appendix A](https://tfl.gov.uk/cdn/static/cms/documents/live-bus-arrivals-api.pdf#page=31).

## Selectable roads

Road geometry and names are derived from the 30 November 2026 Geofabrik London OpenStreetMap extract and clipped to the Greater London and City of London county polygons. Rebuild the local road tiles with `python scripts/prepare-roads.py .data-temp/london-261130.osm.pbf` using pyosmium and Shapely. The derived road database is available under the Open Database Licence. [OpenStreetMap attribution and licence](https://www.openstreetmap.org/copyright)

## Greenwich street nameplates

Colours sampled from council artwork on page 1 of the [Greenwich street sign layout and specification](https://www.royalgreenwich.gov.uk/download/downloads/id/1260/street_sign_layout_and_specification.pdf). The border stroke and street lettering use RGB (0, 0, 0), displayed as #000000. The white plate uses paper white (1, 1, 1), displayed as #FFFFFF. The postcode outlines and the borough lettering each use RGB (0.823, 0.137, 0.164), which rounds to sRGB #D2232A. The supplied coat of arms retains its embedded colours. The digital plate uses the requested Helvetica Bold street lettering and Georgia Italic borough lettering.

## Lewisham street nameplates

The [Lewisham Council street naming protocols](https://lewisham.gov.uk/myservices/planning/street-naming/street-naming-and-numbering-protocols) specify a white plate, black 90 mm Frutiger street lettering and 40 mm borough and postcode lettering in CMYK 100/70/0/0. The digital sign uses the supplied Frutiger Bold at the same 90:40 ratio. Its blue, #004DFF, is a simple unprofiled screen conversion of that print specification.

## Road towns and localities

[OS Open Names](https://www.ordnancesurvey.co.uk/products/os-open-names), GB CSV downloaded 14 December 2026. Contains OS data © Crown copyright and database right 2026. Available under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Settlement data also includes © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under the ODbL, from the [Geofabrik Greater London extract](https://download.geofabrik.de/europe/united-kingdom/england/greater-london.html) dated 30 November 2026. The combined [settlement database](settlements.json.gz) is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

To refresh, save the [latest GB CSV archive](https://api.os.uk/downloads/v1/products/OpenNames/downloads?area=GB&format=CSV&redirect) as .data-temp/opname_csv_gb.zip. The original archive MD5 was bba5aa44ba375d39de60584099e335cd. From the project root, run the following with the local Greater London PBF path.

    uv run --with osmium --with shapely python scripts/extract-osm-places.py .data-temp/london-261130.osm.pbf
    node scripts/prepare-localities.mjs
    node scripts/audit-localities.mjs Greenwich

The compressed road-localities.json.gz file contains arrays of road name, WGS84 longitude and latitude, cleaned POPULATED_PLACE, POPULATED_PLACE_TYPE (URI fragment), OS borough and section flag (1 for Section Of Named Road, 0 for Named Road). Coordinates use the OSGB36 Helmert transformation and may differ by several metres from a precise grid transformation. Rejected names are blanked so their road locations still limit the search for neighbouring streets.

The shared rules in scripts/locality-rules.json control exclusions, whitelisted names and aliases. Preprocessing keeps OS Town, Village and Suburban Area records after filtering. Other Settlement requires a geometric mean bounding-box span of at least 1,200 metres or explicit review. OSM town, village and suburb features supplement OS. OSM neighbourhoods require explicit review and land-use, building and natural features are excluded. The per-record decisions are saved to .data-temp/locality-audit.tsv. No manual reference points are added. For OS names ending in Heath, Woods or Common, a same-name OSM park, protected area or woodland in the same borough excludes the label unless a qualifying OSM place corroborates it. Royal Arsenal West remains explicitly excluded as a residential development.

The optional borough argument selects the supplementary inspection files only. It does not affect the London-wide matcher. The evidence table counts each road once per locality. A road counts as fallback only when all its samples assigned to that locality use the nearest settlement. The records column lists gazetteer entries sharing the name, including namesakes in other boroughs.

London and Greater London never count as localities. A direct match uses the nearest labelled record with the same normalised name and borough within 350 metres of the selected point. Conflicting specific direct labels within 30 metres of the best distance give no result. Inference considers up to five distinct nearby street names in the borough within 200 metres. Among specific votes, the nearest must be within 100 metres, the first three must agree and at least 80% must support the result.

If street evidence is insufficient, the app checks filtered OSM place polygons and indexed settlement points. A more specific centre within 400 metres supported by both OS and OSM may refine a broader road label if its own centre is over 900 metres away. Search radii depend on settlement type or OS extent and are capped at 1,200 metres. OS Town, Village and Suburban Area have priority, with distance penalties of 30 metres for other OS records and 90 metres for OSM. Cross-borough candidates need OS support, have a 100 metre penalty and are limited to 850 metres. A coarse bank check reduces matches across the Thames. Close competing scores defer to the fallback when there is no clear road match. These limits are heuristics. OS extents are not locality boundaries. No licensed OS NGD polygons are included.

If the preceding checks leave a road unmatched, a latitude index finds the nearest filtered settlement point by approximate ground distance. This final step keeps the Thames bank check but has no distance limit or borough restriction. The internal record marks this estimate as low confidence. The panel shows only the place name.

Confidence is qualitative. Nearby direct matches (within 150 metres) and unambiguous polygon matches are high. More distant direct matches, street consensus, two-source point matches and single-source points within 250 metres are medium. Other accepted single-source points are low. See [coverage by borough](locality-coverage.md).
