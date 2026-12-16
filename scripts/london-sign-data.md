# London street sign data

[OS Open Names](https://www.ordnancesurvey.co.uk/products/os-open-names), GB CSV downloaded 14 December 2026. Contains OS data © Crown copyright and database right 2026. Available under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Settlement data also includes © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), licensed under the ODbL, from the [Geofabrik Greater London extract](https://download.geofabrik.de/europe/united-kingdom/england/greater-london.html) dated 30 November 2026. The combined [settlement database](../public/data/settlements.json.gz) is available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

To refresh, save the [latest GB CSV archive](https://api.os.uk/downloads/v1/products/OpenNames/downloads?area=GB&format=CSV&redirect) as .data-temp/opname_csv_gb.zip. The original archive MD5 was bba5aa44ba375d39de60584099e335cd. From the project root, run the following with the local Greater London PBF path.

    uv run --with osmium --with shapely python scripts/extract-osm-places.py .data-temp/london-261130.osm.pbf
    node scripts/prepare-localities.mjs
    node scripts/audit-localities.mjs

The compressed road-localities.json.gz file contains arrays of road name, WGS84 longitude and latitude, cleaned POPULATED_PLACE, POPULATED_PLACE_TYPE (URI fragment), OS borough and section flag (1 for Section Of Named Road, 0 for Named Road). Coordinates use the OSGB36 Helmert transformation and may differ by several metres from a precise grid transformation. Rejected names are blanked so their road locations still limit the search for neighbouring streets.

The shared rules in scripts/locality-rules.json control exclusions, whitelisted names and aliases. Preprocessing keeps OS Town, Village and Suburban Area records after filtering. Other Settlement requires a geometric mean bounding-box span of at least 1,200 metres or explicit review. OSM town, village and suburb features supplement OS. OSM neighbourhoods require explicit review and land-use, building and natural features are excluded. The per-record decisions are saved to .data-temp/locality-audit.tsv. No manual reference points are added. For OS names ending in Heath, Woods or Common, a same-name OSM park, protected area or woodland in the same borough excludes the label unless a qualifying OSM place corroborates it. Royal Arsenal West remains explicitly excluded as a residential development.

The audit checks a sample point on each named road in the four boroughs whose signs use place names.

London and Greater London never count as localities. A direct match uses the nearest labelled record with the same normalised name and borough within 350 metres of the selected point. Conflicting specific direct labels within 30 metres of the best distance give no result. Inference considers up to five distinct nearby street names in the borough within 200 metres. Among specific votes, the nearest must be within 100 metres, the first three must agree and at least 80% must support the result.

If street evidence is insufficient, the app checks filtered OSM place polygons and indexed settlement points. A more specific centre within 400 metres supported by both OS and OSM may refine a broader road label if its own centre is over 900 metres away. Search radii depend on settlement type or OS extent and are capped at 1,200 metres. OS Town, Village and Suburban Area have priority, with distance penalties of 30 metres for other OS records and 90 metres for OSM. Cross-borough candidates need OS support, have a 100 metre penalty and are limited to 850 metres. A coarse bank check reduces matches across the Thames. Close competing scores defer to the fallback when there is no clear road match. These limits are heuristics. OS extents are not locality boundaries. No licensed OS NGD polygons are included.

If the preceding checks leave a road unmatched, a latitude index finds the nearest filtered settlement point by approximate ground distance. This final step keeps the Thames bank check but has no distance limit or borough restriction. The internal record marks this estimate as low confidence. Only the generated street sign displays the place name.

Confidence is qualitative. Nearby direct matches (within 150 metres) and unambiguous polygon matches are high. More distant direct matches, street consensus, two-source point matches and single-source points within 250 metres are medium. Other accepted single-source points are low.
