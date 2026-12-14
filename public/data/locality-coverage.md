# London road locality coverage

14 December 2026. Each measurement uses the middle vertex of the first line of each unique road ID in the shipped road tiles. Named and numbered roads are included. Unnamed roads, duplicate tile copies and generic labels do not count towards specific coverage. All 60,109 samples use the same coordinates before and after.

The old matcher returned London 31,422 times and no result 2,893 times. The original 95.2% figure included London. Coverage measures the presence of a specific label, not independently verified geographic accuracy. City of London and Westminster count as distinct places.

Run `node scripts/audit-localities.mjs` with Node 24 to repeat the current measurement. The first two result columns preserve the road-only baseline and the initial settlement lookup. The cleaned column records historical coverage before nearest-neighbour fallback and the Greenwich revision. The final column includes that fallback and settlement matches recovered from conflicting road labels. The inspection lists also sample endpoints and every 100 metres on each road part, so their locality counts can overlap.

| Authority | Roads | Road only | Initial settlements | Cleaned | With fallback |
|---|---:|---:|---:|---:|---:|
| Barking and Dagenham | 1214 | 615 (50.7%) | 1000 (82.4%) | 995 (82.0%) | 1214 (100%) |
| Barnet | 2991 | 1671 (55.9%) | 2603 (87.0%) | 2544 (85.1%) | 2991 (100%) |
| Bexley | 1953 | 509 (26.1%) | 1585 (81.2%) | 1636 (83.8%) | 1953 (100%) |
| Brent | 1697 | 492 (29.0%) | 1366 (80.5%) | 1353 (79.7%) | 1697 (100%) |
| Bromley | 3247 | 1686 (51.9%) | 2919 (89.9%) | 2906 (89.5%) | 3247 (100%) |
| Camden | 1459 | 588 (40.3%) | 1334 (91.4%) | 1346 (92.3%) | 1459 (100%) |
| City of London | 476 | 469 (98.5%) | 472 (99.2%) | 475 (99.8%) | 476 (100%) |
| Croydon | 2760 | 778 (28.2%) | 2360 (85.5%) | 2350 (85.1%) | 2760 (100%) |
| Ealing | 2260 | 1683 (74.5%) | 2142 (94.8%) | 2136 (94.5%) | 2260 (100%) |
| Enfield | 2288 | 749 (32.7%) | 1850 (80.9%) | 1833 (80.1%) | 2288 (100%) |
| Greenwich | 1969 | 429 (21.8%) | 1585 (80.5%) | 1669 (84.8%) | 1969 (100%) |
| Hackney | 1379 | 478 (34.7%) | 1273 (92.3%) | 1249 (90.6%) | 1379 (100%) |
| Hammersmith and Fulham | 1056 | 656 (62.1%) | 988 (93.6%) | 983 (93.1%) | 1056 (100%) |
| Haringey | 1479 | 243 (16.4%) | 1178 (79.6%) | 1180 (79.8%) | 1479 (100%) |
| Harrow | 1674 | 843 (50.4%) | 1468 (87.7%) | 1508 (90.1%) | 1674 (100%) |
| Havering | 2272 | 748 (32.9%) | 1890 (83.2%) | 1847 (81.3%) | 2272 (100%) |
| Hillingdon | 2746 | 1512 (55.1%) | 2260 (82.3%) | 2290 (83.4%) | 2746 (100%) |
| Hounslow | 1849 | 688 (37.2%) | 1538 (83.2%) | 1542 (83.4%) | 1849 (100%) |
| Islington | 1372 | 302 (22.0%) | 1177 (85.8%) | 1173 (85.5%) | 1372 (100%) |
| Kensington and Chelsea | 1013 | 887 (87.6%) | 957 (94.5%) | 956 (94.4%) | 1013 (100%) |
| Kingston upon Thames | 1322 | 688 (52.0%) | 1204 (91.1%) | 1201 (90.8%) | 1322 (100%) |
| Lambeth | 1781 | 434 (24.4%) | 1444 (81.1%) | 1487 (83.5%) | 1781 (100%) |
| Lewisham | 1778 | 294 (16.5%) | 1421 (79.9%) | 1402 (78.9%) | 1778 (100%) |
| Merton | 1475 | 574 (38.9%) | 1103 (74.8%) | 1172 (79.5%) | 1475 (100%) |
| Newham | 2000 | 348 (17.4%) | 1719 (86.0%) | 1685 (84.3%) | 2000 (100%) |
| Redbridge | 1795 | 689 (38.4%) | 1557 (86.7%) | 1519 (84.6%) | 1795 (100%) |
| Richmond upon Thames | 1808 | 1146 (63.4%) | 1721 (95.2%) | 1732 (95.8%) | 1808 (100%) |
| Southwark | 2060 | 758 (36.8%) | 1792 (87.0%) | 1817 (88.2%) | 2060 (100%) |
| Sutton | 1668 | 718 (43.0%) | 1463 (87.7%) | 1453 (87.1%) | 1668 (100%) |
| Total | 60109 | 25794 (42.9%) | 52087 (86.7%) | 52059 (86.6%) | 60109 (100%) |
| Tower Hamlets | 1894 | 590 (31.2%) | 1684 (88.9%) | 1663 (87.8%) | 1894 (100%) |
| Waltham Forest | 1716 | 1425 (83.0%) | 1655 (96.4%) | 1651 (96.2%) | 1716 (100%) |
| Wandsworth | 1801 | 314 (17.4%) | 1550 (86.1%) | 1470 (81.6%) | 1801 (100%) |
| Westminster | 1857 | 1790 (96.4%) | 1829 (98.5%) | 1836 (98.9%) | 1857 (100%) |

## Sources including fallback

- Nearest settlement — 8068
- OS road — 22345
- OSM point — 2559
- Nearby OS roads — 2169
- OS point — 7582
- OS + OSM points — 16931
- OSM polygon — 455
