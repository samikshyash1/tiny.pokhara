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

- [Three.js](https://threejs.org/) renders procedural models of Tal Barahi, Bindhyabasini, the World Peace Pagoda, Pumdikot, and Matepani Gumba. The models approximate the landmarks’ architecture and follow the map’s terrain elevation.
- Lakeside and the surrounding city use mapped building footprints, with height-based wall colors and a rooftop layer at street-level zoom.

Select a landmark marker or a place button to see its description and fly to it. The place cards link to the Nepal Tourism Board or Pokhara’s municipal tourism guide.

## Deploy to Vercel

Import this repository as a new Vercel project. The included `vercel.json` selects the Other framework preset and serves the project root directly. Once the GitHub repository is connected to Vercel, pushes to the production branch trigger deployments.
