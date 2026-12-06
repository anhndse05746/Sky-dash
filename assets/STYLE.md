# Sky Dash — Art Style Guide (direction A: flat-shaded low-poly)

Status: **locked by Duy Anh** (direction A). Reference concept: `concepts/conduit-A-flat.jpg` (planned, not yet added). Sizes and budgets come from `docs/GDD.md` (PR #7, branch `cursor/sky-dash-gdd-25c0`). The GDD does not name a model path; shipping meshes are `assets/models/*.glb`.
Original look only. Nothing here is copied from Jetpack Joyride (characters, logos, art).

## 1. Look in one paragraph

A dark freight tunnel ("the Conduit") built from big faceted shapes. Every surface is a flat colour baked into **vertex colours** — no textures. The world is dim and cool (navy/steel); **neon is the only bright thing**, and each neon hue has one job: magenta / amber / crimson = danger, mint = good pickup, gold = coin, blue / cyan / violet = environment. Nova (yellow hoodie, teal pants, teal-and-copper jetpack, cyan flames) is the warmest, most saturated lit object on screen, so she never gets lost.

## 2. Colour rules

1. **Hazard hues are reserved.** Magenta, amber and crimson appear on hazards and nowhere else (not on crates, UI chrome, or Nova). Hue gap check: Nova's hoodie is lemon (≈51°) vs the Spinner's amber (≈30°); Nova's copper is brown, low value, lit — never glowing.
2. **Mint is reserved for pickups/power-ups** (Pull Field). Gold is reserved for coins.
3. **Tunnel structure stays dark and low-saturation** (value < 25 %) except crate paint (teal / indigo / blue-steel, mid value) and muted caution stripes. The player must be able to find a hazard against any wall.
4. Neon is flat and bright; never use dark neon except as a baked "shade" of the same hue.
5. Max ~3 tones per object (base, shade, highlight). Per-face jitter of ±3 % value is baked in for the faceted look.

### Hazards (neon, unlit)

| Name        | Hex       |
| ----------- | --------- |
| magenta     | `#FF2BD6` |
| magentaCore | `#FF8CEB` |
| magentaDark | `#B0149A` |
| amber       | `#FF8A1F` |
| amberCore   | `#FFC470` |
| amberDark   | `#B85A00` |
| crimson     | `#FF2D4A` |
| crimsonCore | `#FFB0BA` |
| crimsonDark | `#B01230` |

### Pickups (neon, unlit)

| Name       | Hex       |
| ---------- | --------- |
| coinGold   | `#FFC933` |
| coinRim    | `#D9941A` |
| coinShine  | `#FFF0A8` |
| mint       | `#38FFA0` |
| mintDark   | `#19B86F` |
| mintBright | `#E6FFF3` |

### Nova (lit; flames/goggle lenses/pack lights are neon)

| Name          | Hex       |
| ------------- | --------- |
| hoodie        | `#F4D21F` |
| hoodieShade   | `#D4B012` |
| hoodieDeep    | `#B89600` |
| pants         | `#1FA39A` |
| pantsDark     | `#12706B` |
| sneaker       | `#F3F6F8` |
| sole          | `#0F5E63` |
| skin          | `#B97A52` |
| skinShade     | `#A06A46` |
| hair          | `#1B1424` |
| goggle        | `#FF7A1A` |
| strap         | `#1B3552` |
| belt          | `#243044` |
| packTeal      | `#2BB5A8` |
| packTealDark  | `#1E8A82` |
| copper        | `#B8642E` |
| copperDark    | `#6B3A1C` |
| nozzle        | `#3B2A22` |
| novaCyan      | `#5CF2FF` |
| novaFlame     | `#38D8F5` |
| novaFlameCore | `#E8FFFF` |

### Hazard hardware (lit)

| Name          | Hex       |
| ------------- | --------- |
| gunmetal      | `#2B2F45` |
| gunmetalLight | `#3C4262` |
| droneBody     | `#7A1128` |
| dronePlate    | `#4A0A1B` |

### The Conduit (lit structure)

| Name           | Hex       |
| -------------- | --------- |
| floorA         | `#161C2A` |
| floorB         | `#1A2132` |
| floorSeam      | `#080B12` |
| wallLow        | `#141A28` |
| wallA          | `#1D2536` |
| wallB          | `#232D42` |
| wallHigh       | `#101521` |
| plinth         | `#2C3856` |
| rib            | `#33405F` |
| ribDark        | `#222B44` |
| ceilA          | `#1A2133` |
| ceilB          | `#202842` |
| pipe           | `#3A4660` |
| pipeDark       | `#262E44` |
| crateTeal      | `#1E9AA3` |
| crateTealTop   | `#33B8C1` |
| crateIndigo    | `#5A3FA8` |
| crateIndigoTop | `#7357C4` |
| crateSlate     | `#3F6E9A` |
| crateSlateTop  | `#5589BA` |
| cautionYellow  | `#D2B02A` |
| cautionBlack   | `#12141A` |

### The Conduit (neon, unlit)

| Name       | Hex       |
| ---------- | --------- |
| neonBlue   | `#2E9BFF` |
| neonCyan   | `#35E0FF` |
| neonViolet | `#7A7BFF` |

Scene suggestion (not an asset): background / fog `#070A12`, fog 45–130 m. Single source of truth for hex values: `tools/palette.mjs`.

## 3. Materials (the whole game uses two)

| Material name | Type in glTF                                                                    | Use                                                                         | Suggested three.js                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `sd_lit`      | PBR metallic-roughness, base white, metallic 0, roughness 1, **vertex colours** | Everything that should react to light                                       | Replace with ONE shared `MeshLambertMaterial({ vertexColors: true })` (cheaper than Standard on integrated GPUs; normals are already flat) |
| `sd_neon`     | `KHR_materials_unlit` + vertex colours                                          | Every glowing part (hazards, coins, pickups, tunnel strips, flames, lenses) | `MeshBasicMaterial({ vertexColors: true })` — GLTFLoader already creates this                                                              |

- **No textures. Zero image bytes.** If a texture is ever really needed it must be ≤ 64×64 and approved by Art.
- **Neon = unlit, not an emissive factor.** glTF emissive is one colour per material, so it cannot give each vertex its own neon hue; unlit vertex colours give the same result with one material. No bloom pass by default (fill-rate on integrated GPUs); if the Developer wants glow, use a half-resolution bloom behind a quality flag.
- **Draw calls come from mesh primitives, not materials.** After loading, swap each GLB's `sd_lit` / `sd_neon` for the shared instances (match by `material.name`) so the renderer sorts by two states. A hazard that needs to flash/tint must clone `sd_neon` once at load, never per frame.
- Vertex colours are stored **linear** (glTF COLOR_0) and shipped as 16-bit normalised, because 8-bit linear bands badly on the dark tunnel tones. Don't re-quantise colours to 8 bit.
- Suggested light rig (no shadows): `HemisphereLight(0xa9bbe8, 0x2a3350, ~2.6)` + one `DirectionalLight(0xffffff, ~2.6)` from above-behind (-2, 6, -4) + faint blue fill from the front. The ground colour matters: it lights ceilings and undersides.

## 4. Triangle & size budgets

| Asset                           |   Budget |          Actual |
| ------------------------------- | -------: | --------------: |
| Nova (rigged, 14 joints)        |   ≤ 3000 |             946 |
| Conduit chunk (30 m)            |   ≤ 2000 |            1492 |
| Hazard (gate / spinner / drone) |    ≤ 500 | 276 / 132 / 218 |
| Coin                            |    ≤ 100 |              96 |
| Pickup (Pull Field)             |    ≤ 300 |             180 |
| All GLBs on first load          | ≤ 1.5 MB |        104.0 KB |

Whole-scene worst case (late game, 15 hazards in the 180 m window): Nova 2 + 8 pooled chunks × 2 = 16 + 15 hazards × 2 = 30 + coins 1 + pickup 2 ≈ **51 draw calls** from art, leaving headroom under the GDD's 100 for HUD/FX. Triangles ≈ 21 k.

Rules for new assets: reuse the two materials; ≤ 2 primitives per asset (one lit, one neon); merge static parts; no per-asset textures; flat shading (duplicate normals per face — do not smooth); no transparency (alpha blending costs fill-rate; fake glow with brighter colours).

## 5. Scale, axes, pivots, naming

- **1 unit = 1 m. +Y up. Track runs along +Z. Assets face +Z** (glTF front) — **exception: `seeker_drone` faces −Z** because it always flies toward Nova/camera, so the game needs no rotation.
- +X is Nova's left. Joint suffix `_L` = +X, `_R` = −X.
- Files: `snake_case.glb`. Nodes/meshes: `snake_case`. Materials: `sd_lit`, `sd_neon`. Animation clips: lowercase verbs (`run`, `fly`, `fall`, `idle`, `tumble`, `spin`).
- `extras.skydash` is on the identity root node of every asset (the scene's only child). It is not on the scene. Read that node's `userData.skydash`.
- The named root is identity (no translation, rotation, or scale). Meshopt's decode scale/translation sits on a mesh child (`shell`, `bar`, `disc`, and the spinner/drone/pickup mesh nodes). Move `gltf.scene` or the identity root. Never write position, rotation, or scale on the scaled child. Nova has no quantize transform: the identity root `nova` is also the skinned mesh, and it parents the skeleton joint `root`.
- GLB only, meshopt-compressed + quantised (`EXT_meshopt_compression`, `KHR_mesh_quantization`, `KHR_materials_unlit`). The loader needs `GLTFLoader.setMeshoptDecoder(MeshoptDecoder)` (tiny, ships with three). Shipping files are `assets/models/*.glb`. Debug copies (welded, not meshopt-compressed) are not committed; from `assets/tools`, `node optimize.mjs` writes them to `assets/glb-uncompressed/` (gitignored).

| Asset                   | Pivot / orientation                                                                                                                                                                                                                                                                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nova.glb`              | Identity root `nova` is the skinned mesh (no quantize scale) and parents the skeleton. Place it at `y = capsule centre` (grounded centre y=0.8). Soles at −0.8, head top ≈ +0.8 (hair spikes ≈ +0.88). Body width ±0.34, pack/flames reach z≈−0.44 (visual only; hitbox is the 0.4 m capsule).                                          |
| `conduit_chunk.glb`     | Identity root. Origin at floor centre, **near** end. Occupies z 0..30. Place the root at z = n·30. Quantize translation/scale is on child `shell`. Ribs every 5 m so the rhythm continues across joints. Surfaces face inward (single-sided: view from inside only).                                                                    |
| `beam_gate.glb`         | Identity root. Origin at bar centre, bar along X, emitters beyond the bar ends. Length via morph target `length` on child `bar` (`mesh.morphTargetInfluences[0] = w`, **L = 4 + 2w**, w = −0.5 → 3 m, 1 → 6 m). Rotate the identity root about Z for vertical (90°) / diagonal (±45°). Bar section 0.5 × 0.5 m = GDD `barCrossSection`. |
| `spinner_rod.glb`       | Identity root. Origin = bar centre = spin axis. 4.0 m tip to tip, 0.5 m section. Rotate the root about Z in code (hub radius 0.34 m, kept close to the 0.4 m hitbox cross-section so nothing visual sticks out far past what kills). Quantize scale is on child `spinner`.                                                              |
| `seeker_drone.glb`      | Identity root. Origin = body centre. Visual radius ≤ 0.5 m (wing tips at ±0.5). Eye/front toward −Z. Quantize scale is on child `drone`.                                                                                                                                                                                                |
| `coin.glb`              | Identity root. Origin = disc centre, radius 0.35 m, thickness 0.12 m, one **neon** primitive on child `disc` → ideal for a single `InstancedMesh` of the root. Spin the root about Y in code. Quantize scale is on `disc`.                                                                                                              |
| `pull_field_pickup.glb` | Identity root. Origin = centre. Magnet ≈ 0.7 m + halo ring r 0.58 m (inside the 1.0 m pickup radius). Clip `spin` (2.4 s loop) on the root. Quantize scale is on the mesh children.                                                                                                                                                     |

### Nova rig

Joints (14): `root, hips, torso, head, arm_L, forearm_L, arm_R, forearm_R, thigh_L, shin_L, thigh_R, shin_R, flame_L, flame_R`. One skinned mesh (2 primitives: lit + neon), rigid 1-joint weights, so it costs 2 draw calls. Clips (30 fps): `run` 0.6 s loop · `fly` 0.8 s loop (leaning dash, flames flicker) · `fall` 1.0 s loop (arms up, flames off) · `idle` 1.6 s loop (title hover) · `tumble` 1.0 s **one-shot** (death: forward flip then lies flat; the game drives root position/slide). Suggested mapping: grounded = `run`, thrust held = `fly`, released/airborne = `fall`, title = `idle`, death = `tumble`. Cross-fade ~0.1 s.

## 6. The Conduit chunk contents

Floor tiles with dark seams and a dim centre guide, wall panels with baked darkening toward floor/ceiling, curb with blue neon, blue/cyan wall light strips, violet direction chevrons (point +Z), structural ribs + ceiling beams every 5 m with cyan lamp panels, three ceiling pipes with clamps, cyan ceiling strips, and seeded stacks of cargo crates (teal / indigo / blue-steel, caution-stripe bands, neon labels) between the ribs. All crates sit at |x| ≥ 1.8, well clear of the x = 0 lane. One layout only (the chunk repeats every 30 m); a second variant can be added later at ~+25 KB.

## 7. Pipeline & QA checklist

1. From `assets/tools`: `npm ci && node build_assets.mjs && node optimize.mjs && node stats.mjs && node validate.mjs` regenerates `assets/models/*.glb`, gitignored `assets/glb-uncompressed/*.glb`, and `assets/tools/stats.json` (procedural, deterministic). `assets/tools/raw/` is gitignored. `node make_preview.mjs` and `node nova_anims_preview.mjs` re-render `assets/previews/*.png` (headless Chrome + three.js, software GL). `node gen_docs.mjs` refreshes this file and `assets/previews/p0-stats.md`.
2. Every asset must pass `gltf-validator` with 0 errors / 0 warnings.
3. Update `CREDITS.md` for every added file (source URL + license).
4. QA reports FPS per asset; if a budget is missed, Art lowers detail before the Developer changes code.
