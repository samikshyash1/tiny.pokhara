# Tiny Pokhara · सानो पोखरा

Choose a character and outfit in the opening preview. **View → Edit character** reopens the wardrobe. The wardrobe includes everyday wear and Nepali dress. Daura suruwal comes with an istakot and a dhaka topi. Saree, kurta suruwal, gunyu cholo and Gurung dress are also available. Accessories include a pote necklace, a pashmina shawl and a doko basket. A short note in English and Nepali explains each one. **Face** zooms the preview to the head. Pedestrians wear clothes that suit their gender. Older residents more often wear traditional dress and topi.

Before entering, choose how to go (**Walk** or **Microbus**) and the time of day: **Now** (the clock in Pokhara), **Morning**, **Golden hour** or **Dusk**. The scene opens on Lakeside Road. Open **View** to choose **Sunrise**, **Day** or **Night**. Choosing a preset stops the accelerated cycle. **Surprise showers** is on by default. Every few minutes a shower drizzles in, pours and eases off, and most people open an umbrella. **Steady rain** keeps it raining. The chip at the bottom left shows the time and live weather in Pokhara from Open-Meteo. When it is really raining in Pokhara, it rains in the city too.

The search box opens a landmarks menu with Nepali names: **Take the tour** visits each landmark in turn, **Surprise me** jumps to a random one, and landmarks you walk past or open are ticked as visited on this device.

There are two ways to get around for now: **Walk** and **Microbus**. Use WASD and mouse or touch look, Shift to run, V to toggle first person, B to catch the microbus, and Escape to dismiss menus. Choosing a landmark previews it from above; press **Walk** to go back to the street. Existing #view links open in that preview.

Search loads the full snapshot independently from visible tiles. Select a destination to preview a walking route from your prior position. Distances cover the graph only. The two gaps indicate the distance to the nearest graph nodes. Travel time uses fixed estimates of 1.4 m/s walking and 6.9 m/s driving. This is a simulation with incomplete access data.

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

Sound starts when you press **Enter Pokhara**. Use **Sound on** to mute it and ♫ for channel levels and H for the driving horn. Streets carry one clear Nepali conversation from nearby pedestrians at a time, sometimes with a second, faint one further off, plus occasional vendor calls near stalls and a soft murmur in big crowds. Showers bring rain, drips and thunder, and people remark on the weather and take shelter. Inside the microbus the khalasi calls stops and passengers chat. Music, rain and effects are synthesized in Web Audio. Under ♫, **Bus music** plays a song you pick from your device on the microbus instead; the browser keeps it locally and it is never uploaded.

The original Nepali dialogue in public/voices (listed in public/voices/index.json) was synthesized offline with Piper's ne_NP google medium voice by scripts/voices.py. That voice was trained on OpenSLR 43 (Google, CC BY-SA 4.0); see public/voices/README.md for attribution and how to regenerate.

The cabin radio plays original tunes in a lok-geet style: madal, bansuri, a sarangi answer and a harmonium drone. To hear your own music instead while developing, put a file at local/bus-radio.mp3 and run npm run dev. The local/ folder is gitignored and only the dev server serves it, so the file is never committed or copied into dist. When present, the radio starts at a random point each time you board.

## Ride the Lakeside microbus

Press **Microbus** (or **B**) to walk to the waiting microbus and board it, or walk up to it at the opening location and press **F** or click **Board microbus**. If it has reached the end of its line, **Microbus** sends it back to the start. Mouse look releases the cursor when a ride action appears, so the button can be clicked. A second passenger enters first. Drag to look around inside while the Nepali radio plays. Press **F** to request a stop, then again to exit once the doorway is clear. If the curb is blocked en route, continue to another spot.

This is a single short passenger service toward Hallan Chowk. Traffic vehicles cannot be boarded. Music plays only inside the microbus.

## Street controls

Open **View** to set walking pace and choose an outfit. Hold Shift to run temporarily. On touchscreens the movement pad also has a Run toggle.

Street life runs near the active location. The simulation uses local connected routes, mapped access tags and illustrative signal timing. Large vehicles use simplified collision bounds. See the geography notes for accuracy limits.
