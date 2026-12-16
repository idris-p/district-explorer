# Bus route alignment review

All 677 routes and 1,548 runs were checked. Geometry changed on 849 runs across 437 routes. The comparison maps use the actual previous and updated lines over the same local road tiles at identical scales. They are browser-rendered road diagrams, without the interactive app's basemap. Route data from Transport for London. Road data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

| Measure | Before | After |
| --- | ---: | ---: |
| Unmatched trace sections | 1,052 | 409 |
| Unmatched trace distance | 66,569 m | 31,481 m |
| Estimated distance over 5 m from roads | 26,744 m | 12,827 m |

[All runs ranked by improvement](audit.csv) | [Comparison overview](overview.png)

The matcher retains original TfL observations where it cannot establish a supported connection. The independent distance check samples each segment at intervals of at most 12 m against the December 14 road graph. Distances are rounded per run and summed, including repeated services. Peak deviations saturate at 30 m. Heading flags indicate possible wrong-way movement near road centrelines and require manual review. Neither measure proves a bus uses the correct road at a grade-separated crossing.

## Remaining discrepancies

- 202 routes retain unmatched sections. The longest is 782 m on SL7. Other unresolved examples include EL3 and U9. The full list is in [the fallback register](../public/data/bus-road-fallbacks.json).
- The 108 and N108 southbound Silvertown variants have a 123 m unresolved link near the southern exit. The available road connection would add about 1.4 km, so the original link remains.
- The 243 and N243 each gained 8 m of estimated off-road distance near Old Street. The December graph prohibits the right turn between OSM ways 195363388 and 680813035. The conflicting trace remains flagged.

## Before and after

### Silvertown Tunnel

The 129 now stays in the northbound bore throughout the crossing.

![Silvertown Tunnel](01.png)

### Silvertown Tunnel · northern approach

The 108 joins the westbound approach along the curved ramp.

![Silvertown Tunnel · northern approach](02.png)

### Silvertown Tunnel · southern approach

The 129 follows the southern exit ramp through the interchange.

![Silvertown Tunnel · southern approach](03.png)

### Silvertown Tunnel · river crossing

The SL4 follows the northbound bore around the bend.

![Silvertown Tunnel · river crossing](04.png)

### Carpenters Road

The 108 follows the junction curve without the eastward spur.

![Carpenters Road](05.png)

### Ariel Way

The 228 follows the sweeping bend past the bus station.

![Ariel Way](06.png)

### North Circular Road

The 325 follows the roundabout instead of cutting across its centre.

![North Circular Road](07.png)

### Barking Riverside

The EL1 follows the continuous bend past the side streets.

![Barking Riverside](08.png)

### Hunters Way

The 313 follows the road around the block.

![Hunters Way](09.png)

### Lewisham Road

The 199 stays on the connecting road up to the junction.

![Lewisham Road](10.png)

### North Woolwich Road

The 241 follows the curve into the junction.

![North Woolwich Road](11.png)

### Hogarth Flyover

The 209 stays on the approach road through the junction.

![Hogarth Flyover](12.png)
