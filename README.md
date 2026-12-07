# Tiny Pokhara · सानो पोखरा

Phase 1 is the geographic foundation for an explorable miniature of Pokhara. React Three Fiber renders the terrain, buildings, streets and water as scene geometry. The camera opens above Lakeside Road and can orbit, pan, tilt and zoom. Existing `#view=zoom/latitude/longitude/bearing/pitch` links open their saved viewpoints within the geographic coverage. Reset view returns to Lakeside Road.

## Run

Use Node.js 22.12 or newer.

```sh
npm install
npm run dev
npm test
npm run build
```

The browser needs WebGL 2 and access to the geographic tile hosts. The Vercel configuration builds the Vite project and serves `dist`.

## Geography and architecture

- [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies the building footprints, roads, lake outlines and waterways through [OpenFreeMap's OpenMapTiles vector service](https://github.com/hyperknot/openfreemap/blob/main/README.md). A background worker decodes and clips tile buffers, projects the geometries, and streams bounded chunks, starting near the linked viewpoint or Lakeside Road.
- [Mapterhorn](https://mapterhorn.com/data-access/) supplies Terrarium elevation tiles, with [Tilezen on AWS](https://registry.opendata.aws/terrain-tiles/) as a fallback. The terrain uses a spaced grid with elevations decoded from real samples. Roads, water and foundations share the terrain sampler.
- [Geofabrik's Nepal extract](https://download.geofabrik.de/asia/nepal.html) is an option for a future reproducible, self-hosted dataset with access to raw OSM tags. [Overture Buildings](https://docs.overturemaps.org/guides/buildings/) can supplement coverage after deduplicating overlaps and preserving source attribution.
- [src/geo/config.js](src/geo/config.js) defines the WGS84 anchor and coverage. [src/geo](src/geo) handles source ingestion and projection to local UTM metres. [src/world](src/world) converts features into Three.js geometry and manages the camera and rendering. Buildings share one geometry per tile. Nearby façades use procedural windows and distant buildings use simple shading.

Source height attributes take precedence over estimates. Road widths, bridge decks, building colors and the water surface above the DEM are visual approximations. The terrain grid cannot resolve cave interiors or the narrowest parts of Seti Gorge. The displayed geographic extent is a prototype boundary, not the Pokhara municipal boundary.

## Development phases

1. Geographic foundation. Terrain, roads, buildings, and water stream into the 3D scene. The camera also accepts legacy MapLibre links.
2. Landmarks and exploration. The working tree includes modeled landmarks, place cards, and category search backed by the loaded tiles.
3. Traversal and atmosphere. The working tree includes prototype Walk, Drive, Sail, and Fly modes, plus Open-Meteo weather and a day/night override. The Activity toggle enables cloud motion. Explore renders on demand by default.

Phases 2 and 3 still need browser playtesting with live tiles, including touch controls and checking where road and water coverage support traversal.
