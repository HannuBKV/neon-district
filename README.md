# Neon District

A cyberpunk city you can walk through, generated entirely in the browser.
Towers, signage, traffic, rain, holograms and the soundscape are all made by
code at load time — there is not a single image, model or audio file in the
project. Open `index.html` and it builds itself.

![Neon District street](preview.png)
![Neon District from above](preview-aerial.png)

## Run it

Double-click `index.html`, or serve the folder:

```bash
cd ~/Documents/Neon-District
python -m http.server 8124
# → http://127.0.0.1:8124
```

Click **Enter the district**, then use the mouse to look and `WASD` to move.

## Controls

| | |
|---|---|
| Mouse | look around (pointer lock) |
| W A S D | move |
| Q / E | sink / rise |
| Shift | boost (~42 m/s) |
| 1 – 6 | jump to a viewpoint |
| Esc | release the mouse, open the menu |
| H | performance readout |
| M | sound on/off |

## What is in the city

**Layout** — a block grid is recursively split into lots; each lot gets a
footprint, a height driven by a downtown falloff, an optional stepped crown and
rooftop plant, plus masts with aircraft beacons. Around the playable grid a ring
of silhouette towers gives the horizon a skyline, and skybridges cross the
avenue.

**Towers** — every building is one instance of a single box. A custom shader
draws the window grid from the instance's own size and seed: lit cells, blinds,
floor bands, neon trim on the corners, a glow rim on the roof and strip lights
under overhangs. No textures, no per-building draw call.

**Signage** — 265 boards, blade signs and glyph columns, drawn with canvas 2D at
load time: latin words in a heavy condensed face, CJK-ish glyphs built from
stroke patterns on a grid, all doubled with a blurred halo pass and a hot white
core so they read as neon tubes. Each one flickers on its own rhythm, and every
sign throws a soft reflection down onto the wet asphalt.

**Street level** — tiled shopfront glazing at ground level, sodium lamp heads
with additive light shafts, lane markings and puddles in a procedural road
shader, ripples spreading through the standing water.

**Traffic** — cars on the avenue are one instanced mesh with a shader that lights
only the front and rear lamp strips; the same mesh runs on the elevated
expressway and along sky lanes, with stretched light trails.

**Atmosphere** — 16 000 GPU rain streaks in a box that follows the camera, an
exponential fog that swallows the far towers, a sky shader with drifting smog and
a hot horizon, and a hologram above the avenue. Post-processing adds bloom,
ACES tonemapping, chromatic aberration, vignette and grain.

**Sound** — synthesised, not sampled: rain hiss from filtered noise, a low city
drone, distant horns, and a slow minor pad, all through a delay line.

## Detail levels

The menu offers Low / Medium / High. The choice is remembered in
`localStorage` and reloads the page; it changes rain density, MSAA samples and
render resolution.

## Files

```
index.html        the page, loading screen and menu
css/style.css     UI styling
js/vendor/three.min.js   three.js r150 (local, no CDN)
js/util.js        seeded RNG, value noise, math helpers
js/textures.js    every sign, shopfront and reflection is drawn here
js/citygen.js     the layout: blocks, towers, signs, lamps, traffic lanes
js/shaders.js     all GLSL: facades, road, sky, rain, cars, trails, hologram
js/scene.js       turns the layout into instanced meshes and animates them
js/post.js        HDR pipeline: bloom, tonemap, grain, aberration
js/audio.js       the synthesised soundscape
js/main.js        renderer, controls, viewpoints, menu, frame loop
```

Roughly 2 300 lines of JavaScript. Build time is about a second on a normal
machine (a lot of it is drawing the sign canvases); the scene is around 470 draw
calls at 1280×720, most of them the individual signs.

## Notes

- Needs WebGL2 (any current Chrome, Edge or Firefox).
- Collision is a simple AABB push-out against every building, so you slide along
  walls instead of walking into them; the camera is clamped above the street.
- Everything is deterministic from a seed string in `main.js` (`SEED`), so the
  same city comes back every load.
