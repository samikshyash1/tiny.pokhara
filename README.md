# Tiny Pokhara · सानो पोखरा

Tiny Pokhara is an explorable miniature of Pokhara rendered with React Three Fiber. The opening camera looks over central Pokhara and Phewa Lake from Lakeside. Explore supports orbit, pan, tilt and zoom. Camera gestures and place focusing update the URL, and **View controls → Copy view link** shares the current view. Legacy `#view=zoom/latitude/longitude/bearing/pitch` links remain supported. **Reset view** returns to the opening view.

## Run

Use Node.js 22.13+ on the 22.x line, or Node.js 24 or newer.

```sh
npm install
npm run dev
npm run lint
npm test
npm run build
```

The 3D scene needs WebGL 2 and access to the geographic tile hosts. Landmark search and information remain available without WebGL. The Vercel configuration builds the Vite project and serves `dist`.

## Geography and architecture

- [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies the building footprints, roads, lake outlines, waterways, aeroways and woodland polygons through [OpenFreeMap's OpenMapTiles vector service](https://github.com/hyperknot/openfreemap/blob/main/README.md). A background worker decodes and clips tile buffers, projects the geometries, and streams bounded chunks, starting near the linked viewpoint or Lakeside Road.
- [Mapterhorn](https://mapterhorn.com/data-access/) supplies Terrarium elevation tiles, with [Tilezen on AWS](https://registry.opendata.aws/terrain-tiles/) as a fallback. The terrain uses a 33 m grid when all downloaded elevation tiles support it and a 42 m grid with lower-resolution tiles. The elevation sampler blends adjacent tile edge samples. Roads and foundations use the same terrain sampler.
- [Geofabrik's Nepal extract](https://download.geofabrik.de/asia/nepal.html) is an option for a future reproducible, self-hosted dataset with access to raw OSM tags. [Overture Buildings](https://docs.overturemaps.org/guides/buildings/) can supplement coverage after deduplicating overlaps and preserving source attribution.
- [src/geo/config.js](src/geo/config.js) defines the WGS84 anchor and coverage. [src/geo](src/geo) handles source ingestion and projection to local UTM metres. [src/world](src/world) converts features into Three.js geometry and manages the camera and rendering. Buildings share one geometry per tile. Nearby façades use procedural windows and distant buildings use simple shading. Building picks resolve the exact feature by triangle range. Terrain picks traverse the heightfield grid.

Building details distinguish tagged heights, tileset render heights, floor-count estimates and footprint-based height estimates. The latter use simple area bands when the tileset height is indistinguishable from its default. Building colors and outline suppression use the tileset attributes where available. Roof shapes, façade finishes, tree placement within mapped woods, road widths, and bridge decks are visual approximations. Identified Phewa and Begnas tile polygons use approximate published elevations of [742 m](https://www.mdpi.com/2073-4441/17/2/238) and [650 m](https://www.mdpi.com/2673-4834/2/2/16). Other water polygons follow the elevation mesh. Caves and Seti Gorge use sourced surface markers because the terrain grid cannot resolve cave interiors or the narrowest parts of the gorge. The displayed extent is the project coverage area.

## Rendering and traversal

The 3D renderer loads separately from the interface and in parallel with geographic requests. Building geometry is batched by tile, distant building materials omit façade detail, and forest tree instances share mesh and material resources. Explore renders on demand by default. Enable **Animate clouds and water** for moving clouds and subtle surface ripples. Enable **Shadows** for nearby buildings and landmarks during daytime.

Click terrain, a building, a road, water, or a landmark to focus on it and display its details. Use search to jump to named places, and save frequently visited locations from their cards.

Walk uses WASD and mouse or touch look. Drive uses WASD and Space to brake. Sail uses WASD, and hull checks keep the boat on mapped water. Fly uses WASD, Q/E for altitude, and Shift to boost. Drive prefers a nearby road and falls back to Lakeside. Sail starts near Lakeside on Phewa Lake. Walk waits for mapped collision data and can start near the Explore target. Flight can start from the Explore target.
