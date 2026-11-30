# Neon District

**A cyberpunk city you can walk through, generated entirely in the browser.**
Towers, signage, traffic, rain, holograms and the soundscape are all produced by
code at load time — there is not a single image, 3D model or audio file in the
project.

### ▶ [Play it in your browser](https://hannubkv.github.io/neon-district/)

Click **Enter the district**, then use the mouse to look and `WASD` to move.
Needs WebGL2 (any current Chrome, Edge, Firefox or Safari).

[![Neon District street](docs/street.jpg)](https://hannubkv.github.io/neon-district/)

[![Neon District from above](docs/aerial.jpg)](https://hannubkv.github.io/neon-district/)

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

The menu also offers Low / Medium / High detail, remembered between visits.

## What is in the city

**Layout** — a block grid is recursively split into lots; each lot gets a
footprint, a height driven by a downtown falloff, an optional stepped crown and
rooftop plant, plus masts with aircraft beacons. Around the playable grid a ring
of silhouette towers gives the horizon a skyline, and skybridges cross the
avenue.

**Towers** — every building is one instance of a single box. A custom shader
draws the window grid from the instance's own size and seed: lit cells, blinds,
floor bands, neon trim on the corners, a glow rim on the roof and strip lights
under overhangs. No textures, one draw call for the whole skyline.

**Signage** — 265 boards, blade signs and glyph columns, drawn with canvas 2D at
load time: latin words in a heavy condensed face, CJK-ish glyphs built from
stroke patterns on a grid, each doubled with a blurred halo pass and a hot white
core so they read as neon tubes. Every sign flickers on its own rhythm, and every
sign throws a soft reflection down onto the wet asphalt.

**Street level** — tiled shopfront glazing at ground level, sodium lamp heads
with additive light shafts, lane markings and puddles in a procedural road
shader, ripples spreading through the standing water.

**Traffic** — cars on the avenue are one instanced mesh with a shader that lights
only the front and rear lamp strips; the same mesh runs on the elevated
expressway and along sky lanes, with stretched light trails.

**Atmosphere** — 16 000 GPU rain streaks in a box that follows the camera, an
exponential fog that swallows the far towers, a sky shader with drifting smog and
a hot horizon, and a hologram above the avenue. Post-processing adds bloom, ACES
tonemapping, chromatic aberration, vignette and grain.

**Sound** — synthesised, not sampled: rain hiss from filtered noise, a low city
drone, distant horns, and a slow minor pad, all through a delay line.

## Run it locally

The page has no build step and no network dependencies, so you can also just open
`index.html` from disk, or serve the folder:

```bash
python -m http.server 8124
# → http://127.0.0.1:8124
```

## Files

```
index.html               the page, loading screen and menu
css/style.css            UI styling
js/vendor/three.min.js   three.js r150 (vendored, no CDN)
js/util.js               seeded RNG, value noise, math helpers
js/textures.js           every sign, shopfront and reflection is drawn here
js/citygen.js            the layout: blocks, towers, signs, lamps, traffic lanes
js/shaders.js            all GLSL: facades, road, sky, rain, cars, trails, hologram
js/scene.js              turns the layout into instanced meshes and animates them
js/post.js               HDR pipeline: bloom, tonemap, grain, aberration
js/audio.js              the synthesised soundscape
js/main.js               renderer, controls, viewpoints, menu, frame loop
```

Roughly 2 300 lines of JavaScript. The world builds in about a second; the scene
is around 470 draw calls at 1280×720, most of them the individual signs. The
whole city is deterministic from a seed string in `main.js`, so the same district
comes back on every load.

## Notes

- Collision is a simple AABB push-out against every building, so you slide along
  walls instead of walking into them; the camera is clamped above the street.
- Screenshots in this README come from a software-rendered headless GPU, so real
  hardware looks sharper (MSAA, higher pixel ratio) and runs far faster.

## License

MIT — see [LICENSE](LICENSE). three.js is MIT and vendored under its own terms.
