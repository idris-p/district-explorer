# District Explorer — MVP Implementation Plan

## 1. Objective

Build a fast, responsive interactive map of London that allows users to search for and selectively display London borough boundaries. Establish a reusable geographical object system for future datasets without implementing those datasets yet.

## 2. MVP requirements

- Display an interactive, geographically accurate street map centred on Greater London.
- Support smooth panning and fractional zooming using vector tiles.
- Include all 32 London boroughs and the City of London (33 local authorities in total).
- Toggle individual boundaries using checkboxes.
- Select or deselect all boroughs with a single control.
- Search borough names case-insensitively; clicking a search result enables the corresponding borough.
- Display selected boroughs with a translucent fill and a clear outline.
- Keep selections intact when searching, panning or zooming.
- Provide a responsive interface for desktop and mobile.

**Defaults:** Start with no boroughs selected, use a muted basemap, and preserve the current camera when toggling objects. Provide a separate action to zoom to a borough and a control to reset the view to London.

### Out of scope

Postcodes, transport networks, UK-wide boundaries, location inspector, street sign previews, spatial queries, accounts, saved maps, custom exports and a backend. These can be added later.

## 3. Technology stack

| Component | Choice | Reason |
|---|---|---|
| Frontend | React + TypeScript | Component-based UI and typed geographical objects |
| Build tool | Vite | Lightweight development and static builds |
| Styling | Tailwind CSS | Responsive layout and consistent styling |
| Map renderer | MapLibre GL JS | GPU-accelerated vector rendering and flexible overlays |
| Basemap | OpenFreeMap Positron | Muted vector street map; no API key for public endpoint |
| Boundary data | GeoJSON | Simple, interoperable vector format |
| State | React useState | Sufficient for 33 selectable objects |
| Search | Native string filtering | No external search library necessary |
| Hosting | Vercel | Static frontend deployment |

No backend or database is required. OpenFreeMap is an external runtime dependency; its availability and tile delivery performance affect the basemap. Review its terms and attribution requirements before launch.

## 4. Project setup

```bash
npm create vite@latest district-explorer -- --template react-ts
cd district-explorer
npm install
npm install maplibre-gl
npm install tailwindcss @tailwindcss/vite
npm install -D @types/geojson
npm run dev
```

Add the Tailwind Vite plugin alongside the React plugin in `vite.config.ts`, and include `@import "tailwindcss";` in the application stylesheet. Import MapLibre's stylesheet in the map component.

## 5. Suggested directory structure

```text
 district-explorer/
 ├── public/
 │   └── data/
 │       ├── boroughs.geojson
 │       └── sources.md
 ├── src/
 │   ├── components/
 │   │   ├── MapView.tsx
 │   │   ├── Sidebar.tsx
 │   │   ├── BoroughList.tsx
 │   │   └── SearchBar.tsx
 │   ├── map/
 │   │   ├── config.ts
 │   │   ├── boroughLayers.ts
 │   │   └── camera.ts
 │   ├── types/
 │   │   └── geography.ts
 │   ├── utils/
 │   │   └── search.ts
 │   ├── App.tsx
 │   ├── main.tsx
 │   └── index.css
 ├── scripts/
 │   └── prepare_boroughs.py    # Optional offline data processing
 └── README.md
```

Keep map-specific imperative operations separate from React UI components. Avoid introducing a generic plugin architecture before a second dataset actually exists.

## 6. Obtain and prepare boundary data

Download London local authority polygons from one of these sources:

- [London Datastore](https://data.london.gov.uk/)
- [ONS Open Geography Portal](https://geoportal.statistics.gov.uk/)

Prefer a consistent release of local authority district boundaries, with an appropriate level of simplification for a web map. Include the City of London alongside the 32 boroughs.

Prepare a single GeoJSON FeatureCollection containing 33 features. Each feature should have a stable official geographic code, a display name and Polygon or MultiPolygon geometry. Reproject to WGS84 (EPSG:4326), with coordinates in longitude/latitude order. Use QGIS or Python with GeoPandas if the original download is a shapefile or needs cleaning.

Validate that all geometries are valid, all IDs are unique, and all 33 authorities are present. If simplification is needed, prefer a source that preserves shared boundaries or a topology-aware approach to avoid visible gaps between adjacent boroughs. Retain attribution, release date, licence and source URL in `public/data/sources.md`.

Example feature structure (geometry omitted):

```json
{
  "type": "Feature",
  "id": "E09000012",
  "properties": {
    "id": "E09000012",
    "name": "Hackney",
    "category": "borough"
  },
  "geometry": null
}
```

The `null` geometry above is illustrative only; actual features must contain valid polygon geometries.

## 7. Data model and state

```ts
import type { FeatureCollection, Polygon, MultiPolygon } from "geojson";

export interface BoroughProperties {
  id: string;
  name: string;
  category: "borough";
}

export type BoroughData = FeatureCollection<
  Polygon | MultiPolygon,
  BoroughProperties
>;
```

In `App.tsx`, load the dataset once and derive the list of borough metadata from its features. Maintain selection and search state independently:

```ts
const [selectedIds, setSelectedIds] = useState<string[]>([]);
const [query, setQuery] = useState("");
```

Use official geographic IDs rather than names for selection and map filters. Search results are derived from the full list, not stored as separate state. Map camera state should remain in MapLibre rather than updating React on every animation frame.

## 8. Implement the map

Create one MapLibre instance when `MapView` mounts, and destroy it on unmount. Use a container with explicit dimensions, such as `flex-1 min-w-0 h-full` within a full-height layout.

```ts
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const map = new maplibregl.Map({
  container: containerElement,
  style: "https://tiles.openfreemap.org/styles/positron",
  center: [-0.1276, 51.5072],
  zoom: 9.5,
  pitch: 0,
  bearing: 0,
  dragRotate: false,
  pitchWithRotate: false,
});

map.touchZoomRotate.disableRotation();
map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
```

The initial camera above is a starting point. Once borough data is loaded, fit to the combined Greater London bounds with sensible padding so the whole area is visible on different screen sizes.

In React, initialise the map in an effect with stable dependencies and store the instance in a ref. Do not recreate it when selection or search changes. Register overlays after the style loads; remove event listeners and call `map.remove()` on cleanup. If data and map readiness arrive in either order, coordinate them before adding layers and applying the latest selection.

### Borough layers

Load the entire FeatureCollection as one GeoJSON source. Use two rendering layers for all boroughs rather than one layer per borough.

```ts
map.addSource("boroughs", {
  type: "geojson",
  data: boroughData,
});

const hiddenFilter: maplibregl.FilterSpecification = [
  "in", ["get", "id"], ["literal", []]
];

map.addLayer({
  id: "borough-fill",
  type: "fill",
  source: "boroughs",
  filter: hiddenFilter,
  paint: {
    "fill-color": "#00884b",
    "fill-opacity": 0.15,
  },
});

map.addLayer({
  id: "borough-outline",
  type: "line",
  source: "boroughs",
  filter: hiddenFilter,
  paint: {
    "line-color": "#00884b",
    "line-width": 2,
  },
});
```

Consider inserting overlays below the basemap's place-label layers so road and place names remain legible. Determine the insertion layer from the actual loaded style rather than assuming a fixed layer ID.

### Update visibility

Whenever the selected IDs change, apply a filter to both layers:

```ts
function updateVisibleBoroughs(
  map: maplibregl.Map,
  selectedIds: string[]
) {
  const filter: maplibregl.FilterSpecification = [
    "in", ["get", "id"], ["literal", selectedIds]
  ];

  for (const layerId of ["borough-fill", "borough-outline"]) {
    if (map.getLayer(layerId)) {
      map.setFilter(layerId, filter);
    }
  }
}
```

Call this function when selection changes and immediately after the layers are first created. This keeps the geometry loaded and avoids repeated network requests or source replacement.

## 9. Implement the interface

Desktop: a fixed-width, scrollable sidebar alongside a full-height map. Mobile: a collapsible bottom sheet or drawer, leaving enough space to interact with the map. Use a resize observer or call `map.resize()` when the map container changes size.

```text
+----------------------+----------------------------------+
| District Explorer    |                                  |
| [ Search boroughs ]  |                                  |
|                      |                                  |
| [ ] Select all       |        Interactive map           |
| 2 of 33 selected     |                                  |
| [ ] Barking ...      |        Selected boundaries       |
| [x] Camden           |                                  |
| [x] Hackney          |                             [+]  |
| [ ] Islington        |                             [-]  |
| ...                  |                   [Reset view]   |
+----------------------+----------------------------------+
```

### Selection behaviour

- Display boroughs alphabetically, using native accessible checkboxes.
- Individual checkboxes toggle only their corresponding object.
- The select-all checkbox controls all 33 boroughs, irrespective of the current search query, and is indeterminate when only some are selected.
- Show the total selection count and a clear-all action.
- Do not move the camera for ordinary toggles or select-all.

```ts
function toggleBorough(id: string) {
  setSelectedIds(prev =>
    prev.includes(id) ? prev.filter(value => value !== id) : [...prev, id]
  );
}

function toggleAll(allIds: string[]) {
  setSelectedIds(prev =>
    allIds.every(id => prev.includes(id)) ? [] : [...allIds]
  );
}
```

### Search behaviour

Filter the list as the user types:

```ts
const normalise = (value: string) => value.trim().toLowerCase();
const matchingBoroughs = boroughs.filter(borough =>
  normalise(borough.name).includes(normalise(query))
);
```

A matching result remains a selectable object. Activating a search result should enable it without deselecting other objects; its checkbox can subsequently disable it. Provide a clear-search button and an empty-results message. Searching alone should not change map selections.

For v1, a searchable borough list is sufficient; a separate global search index and dropdown can be introduced when more categories are added.

### Zoom to borough

Provide an explicit focus button on each row. Compute the bounding box from all coordinates of the corresponding Polygon or MultiPolygon (or precompute it during data preparation), then call `map.fitBounds(bounds, { padding: 40, duration: 500 })`. Respect reduced-motion preferences and account for any overlapping mobile drawer.

## 10. Performance and visual quality

Smoothness is a primary acceptance criterion, not an optional refinement.

- Use vector tiles rather than raster imagery for the basemap.
- Fetch and parse borough data once per application load.
- Maintain one map instance and two shared borough rendering layers.
- Update visibility with `setFilter`, not repeated `setData` calls.
- Do not trigger React renders or custom data requests on every pan/zoom frame.
- Keep polygon complexity reasonable; measure GeoJSON size before simplifying further.
- Use a muted basemap, consistent outline widths and subtle translucent fills.
- Disable unnecessary 3D pitch and rotation for a clean 2D experience.
- Test repeated zooming with both one borough and all 33 enabled.

Vector tiles still load over the network as users move or zoom. A renderer alone cannot guarantee immediate detail at every zoom level. Test OpenFreeMap on cold and warm caches; consider an alternative vector tile provider only if observed performance is insufficient.

**Performance targets:** Aim for near-display-refresh-rate interaction (e.g. 60 fps on a typical 60 Hz desktop), visible selection updates within roughly 100 ms after initial data load, and no persistent blank tiles on a stable connection. These are targets to measure, not guarantees across devices and networks.

## 11. Error handling and accessibility

- Show a loading state until the map and borough dataset are ready.
- Display a clear error and retry action if boundary loading fails.
- Distinguish fatal map/style failures from transient individual tile errors.
- Keep required basemap and data attribution visible.
- Ensure keyboard-accessible search, checkboxes and controls with clear focus states.
- Honour reduced-motion preferences for camera transitions.
- Maintain sufficient colour contrast and usable mobile touch targets.
- Check behaviour when WebGL is unavailable; display a helpful fallback message rather than a blank screen.

## 12. Implementation order

### Milestone 1 — Basemap
- [ ] Scaffold React/TypeScript/Vite and install dependencies.
- [ ] Render OpenFreeMap Positron using MapLibre.
- [ ] Configure London camera, navigation controls and responsive sizing.
- [ ] Confirm smooth panning and zooming before adding other features.

### Milestone 2 — Boundaries
- [ ] Download, normalise and validate all 33 local authority features.
- [ ] Add the GeoJSON source and shared fill/outline layers.
- [ ] Verify geographic alignment and label visibility.

### Milestone 3 — Selection and search
- [ ] Build sidebar and searchable borough list.
- [ ] Implement individual toggles, select all, clear all and selection count.
- [ ] Connect selection state to MapLibre filters.
- [ ] Add focus and reset-camera controls.

### Milestone 4 — Polish and release
- [ ] Add mobile layout, loading states and error handling.
- [ ] Test performance, accessibility and boundary correctness.
- [ ] Add attribution and source documentation.
- [ ] Run `npm run build` and test `npm run preview`.
- [ ] Deploy static Vite build to Vercel.

## 13. Acceptance tests

| Test | Expected result |
|---|---|
| Initial load | Greater London is visible, no custom boroughs selected |
| Select Hackney | Only Hackney appears as an overlay |
| Select Camden too | Both boroughs appear independently |
| Deselect Hackney | Camden remains visible |
| Select all | All 33 authorities appear |
| Clear all | All custom borough overlays disappear |
| Search `hack` or `HACKNEY` | Hackney is shown in matching results |
| Search with no match | Empty state appears, existing selection remains |
| Select a search result | Borough enabled without clearing existing selection |
| Select all during search | All 33 selected, not just filtered results |
| Zoom and pan repeatedly | Selections persist and map remains responsive |
| Rapidly toggle all | Final map state matches checkbox state |
| Focus a borough | Camera fits that borough's entire geometry |
| Reset view | Camera returns to Greater London without clearing selection |
| Resize window / mobile drawer | Map resizes correctly without clipping |
| Network or WebGL failure | Appropriate feedback appears |

Unit-test search and selection utilities if extracted; manually test map interactions and visual performance in desktop and mobile browsers. Browser performance profiling is more meaningful here than a large unit-test suite.

## 14. Future extensibility

The first version should establish a simple pattern: **geographical data → selectable object → selection state → map rendering**.

When adding postcodes, Underground lines or other categories, generalise the borough metadata into a geographical object registry supporting points, lines and polygons. Keep logical objects distinct from MapLibre rendering layers, and use shared layers by geometry/category where appropriate. Add spatial queries, location inspection and representative street sign generation only after the core exploration experience works well.

The architecture can evolve without requiring a backend until dataset size, dynamic queries or user persistence actually justify one.
