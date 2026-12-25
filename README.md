# Tiny Pokhara · सानो पोखरा

You travel as one woman in Nepali cultural dress: a black cholo, a cream pachheura and a red ghanghar. Pedestrians wear clothes that suit their gender. Older residents more often wear traditional dress and topi.

Before entering, choose a destination (or just walk; picking one rides the microbus there) and the time of day: **Now** (the clock in Pokhara), **Morning**, **Golden hour** or **Dusk**. A drone shot glides in over Phewa Lake toward the Himalaya and lands behind you on Lakeside Road; press any key to skip it. A soft column of light marks each tourist place, with name boards for the nearest ones. Open **View** to choose **Sunrise**, **Day** or **Night**. Choosing a preset stops the accelerated cycle. **Surprise showers** is on by default. Every few minutes a shower drizzles in, pours and eases off, and most people open an umbrella. **Steady rain** keeps it raining. The chip at the bottom left shows the time and live weather in Pokhara from Open-Meteo. When it is really raining in Pokhara, it rains in the city too.

The search box opens a landmarks menu with Nepali names: **Take the tour** visits each landmark in turn, **Surprise me** jumps to a random one, and landmarks you walk past or open are ticked as visited on this device.

There are two ways to get around for now: **Walk** and **Microbus**. Use WASD and mouse or touch look, Shift to run, V to toggle first person, B to catch the microbus, and Escape to dismiss menus.

Everyday moments each have a key, shown as a prompt when they apply: **P** pays the khalasi when he asks for the fare (भाडा), **N** greets someone nearby with a namaste, **T** buys chiya or a snack at a stall, and **C** takes a photo at a tourist place. Your purse starts at रु 1,000 and, like your photos, is kept on this device. Choosing a landmark previews it from above; press **Walk** to go back to the street. Existing #view links open in that preview.

Search loads the full snapshot independently from visible tiles. Select a destination to preview a walking route from your prior position. Distances cover the graph only. The two gaps indicate the distance to the nearest graph nodes. Travel time uses a fixed estimate of 1.4 m/s walking. This is a simulation with incomplete access data.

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

Run `npm test`, `npm run lint` and `npm run build`.

## Loading

The versioned geographic snapshot is served from public/city. Missing manifests or ?legacy select the older OpenFreeMap vector loader. City and skyline elevation tiles are served locally with remote elevation fallback for the city. Weather and optional photos require network access. The View menu provides environmental controls. Disable pedestrians and traffic, rain and animation for on-demand Explore rendering.

Sound starts when you press **Go to Pokhara**. Use **Sound on** to mute it and ♫ for channel levels. Streets carry recorded Nepal street and bazaar beds, a crowd murmur that follows how many people are near, and now and then a clear Nepali conversation, all placed in a short street reverb. Showers bring rain, drips and thunder, and people remark on the weather and take shelter. Inside the microbus the khalasi calls stops and passengers chat. Engines, horns, footsteps, crows, rain and other effects are synthesized in Web Audio. Under ♫, **Bus music** plays a song you pick from your device on the microbus instead; the browser keeps it locally and it is never uploaded.

The original Nepali dialogue in public/voices (listed in public/voices/index.json) was synthesized offline with Piper's ne_NP google medium voice by scripts/voices.py. That voice was trained on OpenSLR 43 (Google, CC BY-SA 4.0); see public/voices/README.md for attribution and how to regenerate.

The cabin radio plays openly licensed Nepali recordings (a village song, a flute procession, an evening song and a street sarangi), falling back to synthesized lok-geet tunes. See public/audio/README.md for every recording's author, licence and changes. To hear your own music instead while developing, put a file at local/bus-radio.mp3 and run npm run dev. The local/ folder is gitignored and only the dev server serves it, so the file is never committed or copied into dist. When present, the radio starts at a random point each time you board.

## Ride the microbus

Pick a destination on the start screen, or **Ride the microbus** on a landmark's card, and a microbus pulls up at the kerb, you board, and it follows real roads to a drop-off near the place; the chip shows the distance left and **Skip ahead** speeds through the middle of long rides. Tal Barahi stops at the boat ghat. After you get off, the chip points the way on foot. **Microbus** (or **B**) without a destination boards the Lakeside line, or walk up to it at the opening location and press **F** or click **Board microbus**. Mouse look releases the cursor when a ride action appears, so the button can be clicked. A second passenger enters first. Drag to look around inside while the Nepali radio plays. Press **F** to request a stop, then again to exit once the doorway is clear. If the curb is blocked en route, continue to another spot.

The Lakeside line runs toward Hallan Chowk. Traffic vehicles cannot be boarded. Music plays only inside the microbus.

## Street controls

Open **View** to set walking pace. Hold Shift to run temporarily. On touchscreens the movement pad also has a Run toggle.

Street life runs near the active location. The simulation uses local connected routes, mapped access tags and illustrative signal timing. Large vehicles use simplified collision bounds. See the geography notes for accuracy limits.
