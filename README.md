# Tiny Pokhara

Explore Phewa Lake and the surrounding Pokhara hills in a browser. The first version has a pitched terrain map, building extrusions, landmark camera presets, and shareable camera URLs.

## Run locally

From this directory, run:

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Open http://localhost:3000. The browser needs WebGL and internet access for the renderer, map tiles, and elevation data. No package installation or API key is needed.

Drag to pan, scroll or pinch to zoom, and use the compass or right-drag to rotate and tilt. Select a place to fly to it. Use **Copy view** to share the current camera angle.

## Stack and data

- [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) renders the map and puts the camera in the URL.
- [OpenFreeMap](https://openfreemap.org/) provides the vector basemap built from OpenStreetMap data. Buildings use vector tile heights with a fallback for missing height values.
- [Mapterhorn](https://mapterhorn.com/) provides terrain elevation tiles.
- HTML, CSS, and JavaScript run directly on static hosting.

Landmarks are map markers in this version. Custom landmark meshes and live data can be added separately.

## Deploy to Vercel

Import this repository as a new Vercel project. The included `vercel.json` selects the Other framework preset and serves the project root directly. Once the GitHub repository is connected to Vercel, pushes to the production branch trigger deployments.
