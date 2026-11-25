# District Explorer

A responsive London borough map built with React, TypeScript, Vite, Tailwind and MapLibre. Includes all 33 local authorities, search, independent selection, select/clear all, explicit borough focus and London reset. No deployment or backend.

## Run

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. Run `npm test` for data/utility checks and `npm run build` for typechecking and production output. `npm run preview` serves the production build.

## Data and architecture

See public/data/sources.md for provenance and licence. The bundled GeoJSON is historical 2011 statistical geometry, simplified with shared topology. To reproduce, extract the linked archive under .data-official and run `node scripts/prepare-boroughs.mjs`.

App owns independent search and selection state. MapView owns one MapLibre instance and updates two shared layers with filters. Camera movement is explicit. The mobile drawer changes available map height; ResizeObserver updates the map canvas. No selections are persisted across reloads.

## Verification

Six automated checks cover complete official IDs, searching, independent selection, geographic bounds and closed finite rings. Typecheck and production build pass; npm audit reports no vulnerabilities. The MapLibre production bundle triggers Vite's size advisory (approximately 371 kB gzipped including application code).

Browser visual, accessibility, WebGL failure and cold/warm frame-rate verification have not been performed in this environment. Before release, exercise the acceptance table in district-explorer-mvp.md on desktop/mobile and profile one/all selected boroughs. Basemap delivery depends on OpenFreeMap and a network connection.
