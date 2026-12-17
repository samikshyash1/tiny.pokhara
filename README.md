# Tiny Pokhara · सानो पोखरा

The default scene opens at sunrise in Walk on Lakeside Road. Open **View** to choose **Sunrise**, **Day** or **Night**. Choosing a preset stops the accelerated cycle. Rain is optional and the live weather report is independent of the simulated sky.

Use WASD and mouse or touch look, Shift to run, V to toggle first person, and Escape to dismiss menus. Drive offers a motorcycle, scooter and car. Explore supports orbit, zoom, layer controls, favorites and shared camera URLs. Existing #view links open in Explore.

Search loads the full snapshot independently from visible tiles. Select a destination to preview walking or driving routes from your prior position. Distances cover the graph only. The two gaps indicate the distance to the nearest graph nodes. Travel time uses fixed estimates of 1.4 m/s walking and 6.9 m/s driving. This is a simulation with incomplete access data.

See [geography and limitations](docs/geography.md) and [data licensing](public/city/README.md). Use the map information button for credits.

## Run

Use Node.js 22.13+ on the 22.x line, or Node.js 24 or newer.

```sh
npm install
npm run dev
npm run lint
npm test
npm run build
```

The 3D scene needs WebGL 2 and the bundled public assets. Landmark search and information remain available without WebGL. The Vercel configuration builds the Vite project and serves `dist`.


## Validation

Run `npm test`, `npm run lint` and `npm run build`. For the optional offline browser check, install Playwright for Python and Chrome locally, create the ignored data directory and run `python3 scripts/smoke.py` after building. Weather requests are intentionally blocked in this test.

## Loading

The versioned geographic snapshot is served from public/city. Missing manifests or ?legacy select the older OpenFreeMap vector loader. City and skyline elevation tiles are served locally with remote elevation fallback for the city. Weather and optional photos require network access. The View menu provides environmental controls. Disable pedestrians and traffic, rain and animation for on-demand Explore rendering.

Audio is opt-in. Use ♫ for channel levels and H for the driving horn. Melodies and effects are synthesized in Web Audio. The original Nepali dialogue in public/voices was synthesized offline using eSpeak NG via scripts/voices.py.

## Street controls

Open **View** to set walking pace and choose an outfit. Hold Shift to run temporarily. On touchscreens the movement pad also has a Run toggle. Open **Drive** to select Motorcycle, Scooter, Car or Microbus. Use W/S for forward and reverse, A/D to steer, Space to brake and H to sound the horn with audio enabled.

Street life runs near the active location. The simulation uses local connected routes, mapped access tags and illustrative signal timing. Large vehicles use simplified collision bounds. See the geography notes for accuracy limits.
