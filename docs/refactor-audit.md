# District Explorer refactor audit

The baseline includes the local changes present before the refactor. Measurements used Node 24, production Vite builds and headless Chrome on the same Windows machine. Treat these as local observations.

## Measurements

| Workload | Before | After |
| --- | ---: | ---: |
| Toggle the first Ashcroft Court result, median of 10 | 116.5 ms | 67 ms |
| Change the search prefix, median of 8 | 41 ms | 34 ms |
| First navigation to matching result | 2.94 s | 2.48 s |
| Repeat navigation to matching result | 2.55 s | 2.51 s |
| Median frame interval during a map drag | 16.7 ms | 16.7 ms |
| Generate display geometry for all 48 rail services | 802 ms | 589 ms |
| Main JavaScript, gzip | 540.44 kB | 540.50 kB |
| CSS, gzip | 17.09 kB | 17.06 kB |

Chrome used a blank MapLibre style with local application data and software WebGL. Timings include browser automation and two animation frames after each click or input. The search sequence repeated Ash, Ashc, Ashcroft and Ashcroft Court twice. A separate run measured 116 ms and 67 ms for the same toggles. Navigation samples are too few to establish a startup improvement. Browser routing disabled normal HTTP caching. Heap snapshots from the two runs were lower after the change, but garbage collection was uncontrolled.

The rail benchmark used the median of five calls after warmup with all four datasets loaded. Serialised output matched for zero services, one service, two overlapping operators and all services together. The largest case produced 139,462 features. The single-service case measured 1.4 ms before and 1.6 ms after.

## Changes and checks

- Catalogue conversion, grouping, sorting and search normalisation now follow dataset changes. Selection changes reuse those results. Marker order and query cancellation behaviour are preserved.
- Layer insertion reads the full map style only when a label anchor is needed. Marker changes no longer reapply unrelated filters. Rail display skips unused corridor parsing and reuses colour blends within each render.
- The sign registry preserves boundary ordering and local variants. All 33 signs produced identical markup before and after the shared font-loading change for Upper High Street with SW1 and W1 postcodes and with unavailable postcodes.
- Desktop and mobile search screenshots at 1280 and 390 pixels wide matched byte for byte, as did the desktop query builder. The browser timing comparison preceded the final sign-only extraction. Bundle figures include it.
- The production build passed. The suite grew from 144 to 148 Vitest checks. Eight Python postcode tests passed. Existing map data, tile URLs, attribution, historical comparisons and archive materials were retained. Identical tile contents can belong to different coordinates.

## Remaining checks

Vite still warns about the main chunk. MapLibre and the raw corridor index remain bundled. The browser checks do not establish performance with live tiles, real mobile GPUs, GPS hardware or denied WebGL. Full data regeneration, a screen reader review and long-running memory profiling were outside the measured cases.
