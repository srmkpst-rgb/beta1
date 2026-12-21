# The Meridian Atlas

The continent is original. The committed `shared/world.json` is consumed by both client and server. Each entry contains a numeric ID, name, center, polygon, reciprocal neighbors, terrain, hourly resource potential and zone. The array index equals the ID. Neutral land has zone 0. A positive zone reserves a connected triple until its country is created.

The deterministic generator uses a seeded angular coastline, best-candidate point sampling, Delaunay/Voronoi subdivision, polygon clipping and shared-edge adjacency. Disconnected coastal fragments join a neighboring polygon. The generator ranks triples for compactness and spacing. The first two starts touch to make early diplomacy and border play practical. Later starts spread across the continent. The first member of a triple is the capital.

## Rendering and controls

Terrain is painted once into a cached canvas. Triangles, orchards, trees, dunes and mountain facets provide relief. Visible province paths, flags, buildings, fronts, dotted marches and occupation stripes are drawn separately. The camera supports mouse drag, wheel zoom around the cursor, pinch around the midpoint, tap and direct zoom controls. Select the crosshair to return to your capital or the frame icon to fit the continent. Political mode marks nearby unowned expansion candidates with a plus. An unassigned starter province cannot be claimed.

| Terrain | March duration | Defense | Armor attack | Potential |
|---|---:|---:|---:|---|
| Plains | 90% | 100% | 125% | Food |
| Forest | 125% | 125% | 85% | Money |
| Hills | 135% | 130% | 95% | Steel |
| Mountains | 160% | 155% | 65% | Steel |
| Desert | 115% | 105% | 110% | Oil |
| Coastal | 100% | 110% | 100% | Money |

## Regeneration

For a new world, edit the seed and counts in shared/config.ts, run `npm run world`, inspect the result, adapt scenario fixtures and rerun tests. Keep at least three provinces per zone plus open frontier. Tests verify reciprocal edges, all 144 centers, total land area, reachability and 24 disjoint starters. Counts, test coordinates and compactness criteria are tuned for this map. A live map change requires an explicit ownership and geometry migration. The seed intentionally refuses a changed fingerprint.
