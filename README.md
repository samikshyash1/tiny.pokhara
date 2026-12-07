# Tiny Pokhara · सानो पोखरा

Tiny Pokhara is an explorable miniature of Pokhara rendered with React Three Fiber. The opening camera looks over central Pokhara and Phewa Lake from Lakeside. Explore supports orbit, pan, tilt and zoom. Camera gestures and place focusing update the URL, and **View controls → Copy view link** shares the current view. Legacy `#view=zoom/latitude/longitude/bearing/pitch` links remain supported. **Reset view** returns to the opening view.

## Run

Use Node.js 22.12 or newer.

```sh
npm install
npm run dev
npm test
npm run build
```

The 3D scene needs WebGL 2 and access to the geographic tile hosts. Landmark search and information remain available without WebGL. The Vercel configuration builds the Vite project and serves `dist`.

## Geography and architecture

- [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies the building footprints, roads, lake outlines, waterways, aeroways and woodland polygons through [OpenFreeMap's OpenMapTiles vector service](https://github.com/hyperknot/openfreemap/blob/main/README.md). A background worker decodes and clips tile buffers, projects the geometries, and streams bounded chunks, starting near the linked viewpoint or Lakeside Road.
- [Mapterhorn](https://mapterhorn.com/data-access/) supplies Terrarium elevation tiles, with [Tilezen on AWS](https://registry.opendata.aws/terrain-tiles/) as a fallback. The terrain uses a spaced grid with elevations decoded from real samples. The elevation sampler blends adjacent tile edge samples. Roads, water and foundations share the terrain surface.
- [Geofabrik's Nepal extract](https://download.geofabrik.de/asia/nepal.html) is an option for a future reproducible, self-hosted dataset with access to raw OSM tags. [Overture Buildings](https://docs.overturemaps.org/guides/buildings/) can supplement coverage after deduplicating overlaps and preserving source attribution.
- [src/geo/config.js](src/geo/config.js) defines the WGS84 anchor and coverage. [src/geo](src/geo) handles source ingestion and projection to local UTM metres. [src/world](src/world) converts features into Three.js geometry and manages the camera and rendering. Buildings share one geometry per tile. Nearby façades use procedural windows and distant buildings use simple shading.

Building details distinguish mapped heights, floor-count estimates and fallback estimates. Roof shapes, façade finishes, tree placement within mapped woods, road widths, bridge decks and water levels are visual approximations. Caves and Seti Gorge use sourced surface markers because the terrain grid cannot resolve cave interiors or the narrowest parts of the gorge. The displayed extent is the project coverage area.

## Rendering and traversal

The 3D renderer loads separately from the interface and in parallel with geographic requests. Building geometry is batched by tile, distant building materials omit façade detail, and forest tree instances share mesh and material resources. Explore renders on demand by default. Enable **Animate clouds and water** for moving clouds and subtle surface ripples.

Drive becomes available when the Lakeside road spawn is valid. Sail becomes available when the Phewa Lake spawn is covered by a loaded water polygon. Walk and Fly also open from Lakeside.
