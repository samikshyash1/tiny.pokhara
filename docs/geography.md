# City snapshot and implementation status

The snapshot covers the configured rectangle in src/geo/config.js. The compiler retains original OSM IDs and tags, builds complete polygons before assigning them to tiles, and splits water and woodland for display. Buildings use representative-point ownership. A single containing footprint can supply a spatial link to a place. Containment alone does not verify a tenant. Projected geometry uses the existing local UTM 44N convention across the entire boundary with positive X east and negative Z north. Height values are offset by 800 metres.

## Rebuild

Use Python 3 with osmium 4.4.0, shapely 2.2.0, pyproj 3.8.0 and Pillow. Python packages and the raw extract are not browser dependencies. At the project root, download the Geofabrik Nepal .osm.pbf into data/raw/nepal.osm.pbf. Check the publisher checksum. Run the following with the Python packages on your path.

```sh
python3 scripts/geo/build.py
python3 scripts/geo/elevation.py
npm test
```

For the original snapshot use the timestamp and hash in public/city/manifest.json. The latest download changes over time. The compiler derives its directory from the source SHA-256 and a schema revision. Increment that revision if changing the export format. Review the output and remove obsolete versions from deployment only after comparison. Source bounds and origin in the compiler must agree with src/geo/config.js. The local tile inventory is specific to these bounds.

## Validation and limitations

- The source contains 118,530 building polygons including parts, 7,910 road ways and 12,216 named records. Only 410 building polygons carry height tags and 2,519 have mapped floor counts. These counts do not imply field verification.
- All 80 tiles are checked for feature ownership and the place index is checked for valid references. Tests exercise routes from Lakeside to seven further study areas. Hallan Chowk is represented by a mapped bus stop. The junction of Barahi Path and Lakeside Marg is a nearby search suggestion for Barahi Chowk. The local name remains unconfirmed. Sources for curated locations are in src/geo/places.js.
- Outside the building ownership tile, very large geometry depends on adjacent loaded tiles. The area prefilter can omit large polygons that begin far outside the region. Very small architectural parts may round to zero in the two-decimal area summary. Vertex geometry is preserved.
- Elevation is a coarse surface, with no survey-grade alignment or known vertical datum reconciliation. The two lake levels are approximate values from references for [Phewa](https://www.mdpi.com/2073-4441/17/2/238) and [Begnas](https://www.mdpi.com/2673-4834/2/2/16). Distant northern terrain uses a lower resolution mesh. Snow tint is illustrative.
- Architecture, local shopfront treatment, pedestrian roles, vehicle behavior, weather effects and the accelerated lighting cycle are procedural. They are not reconstructions from photographs or observed activity. Individual fixtures use available tags. No signal nodes were found in this snapshot.
- The graph uses shared nodes, one-way rules, access filtering and simple via-node turn restrictions. Complex conditional rules and via-way restrictions are unsupported. The graph can retain approaches beyond the render bounds. Tunnels are omitted from the surface renderer. Manual driving uses nearby road geometry and cannot guarantee turn legality. Ambient vehicles choose randomized local trips on connected, direction-filtered segments. At trip ends or prolonged obstructions they recycle. They do not evaluate turn restriction relations. Pedestrian movement lacks full destination planning.
- Remaining work includes surveyed facades, purpose-built rigged assets, more realistic intersections and lane changes, entrance-based routing, signal validation, independent field checks, cross-device profiling and long-session performance measurements. The browser smoke test verifies interaction, not real-time hardware performance.

The additional site boundaries in src/geo/sites.json are derived from the same OSM extract (ODbL, © OpenStreetMap contributors). Keys are way IDs. Rings use local projected metres. Gate designs on mapped access roads, garden furniture, planting and facade details are illustrative.

Signal heads and stop lines are simulated on qualifying multi-arm mapped junctions. Their locations and timing are illustrative. They are not surveyed signal installations.

For the architectural palette, the [Pokhara Valley picture guide](https://www.tushitanepal.com/files4download/Pokhara%20Valley%20Book%20Final.pdf#page=9) documents exposed brick, dark wood and projecting balconies near the Old Bazaar and colorful signs and umbrellas in Lakeside. These are visual references. The neighborhood blend around Bindhyabasini, paint age and small details are estimates, with mapped colors taking priority.
