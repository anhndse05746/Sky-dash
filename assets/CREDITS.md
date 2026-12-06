# Sky Dash — Asset Credits

The seven P0 meshes are original works made for Sky Dash, owned by the Sky Dash project / Duy Anh Nguyen. They are project-owned, not CC0. No third-party mesh, rig, texture, or animation is in this batch.

## P0 3D assets (this batch)

| File                                  | Source                                      | Generator                  |
| ------------------------------------- | ------------------------------------------- | -------------------------- |
| `assets/models/nova.glb`              | Original, made for Sky Dash — project-owned | `assets/tools/nova.mjs`    |
| `assets/models/conduit_chunk.glb`     | Original, made for Sky Dash — project-owned | `assets/tools/chunk.mjs`   |
| `assets/models/beam_gate.glb`         | Original, made for Sky Dash — project-owned | `assets/tools/hazards.mjs` |
| `assets/models/spinner_rod.glb`       | Original, made for Sky Dash — project-owned | `assets/tools/hazards.mjs` |
| `assets/models/seeker_drone.glb`      | Original, made for Sky Dash — project-owned | `assets/tools/hazards.mjs` |
| `assets/models/coin.glb`              | Original, made for Sky Dash — project-owned | `assets/tools/hazards.mjs` |
| `assets/models/pull_field_pickup.glb` | Original, made for Sky Dash — project-owned | `assets/tools/hazards.mjs` |

`assets/tools/build_assets.mjs` calls those generators and writes intermediate GLBs to `assets/tools/raw/` (gitignored). `assets/tools/optimize.mjs` writes the shipping files in `assets/models/` and the uncompressed debug copies in `assets/glb-uncompressed/` (gitignored, not in this PR).

Each shipping GLB's `asset.copyright` is `Original, made for Sky Dash — project-owned`. The draft stamp said `CC0 / original, made for Sky Dash`; that string was replaced in the JSON chunk only. The BIN chunk is unchanged.

## Concept art

Planned, not yet added. `concepts/conduit-A-flat.jpg` is the direction-A reference named in `STYLE.md`. It is not in this PR.

## Tools used to produce and optimise (not distributed with the game)

Licences are the `license` field in each package's `package.json` after `npm ci` in `assets/tools` (lockfile versions).

| npm package                  | Version        | Licence (`package.json`) |
| ---------------------------- | -------------- | ------------------------ |
| `@gltf-transform/core`       | 4.5.1          | MIT                      |
| `@gltf-transform/extensions` | 4.5.1          | MIT                      |
| `@gltf-transform/functions`  | 4.5.1          | MIT                      |
| `gltf-validator`             | 2.0.0-dev.3.10 | Apache-2.0               |
| `meshoptimizer`              | 1.3.0          | MIT                      |
| `puppeteer-core`             | 26.0.0         | Apache-2.0               |
| `three`                      | 0.187.0        | MIT                      |

## Planned third-party sources

Planned, not yet added. None of these files are in this PR. Re-check the licence page at download time, then record the exact page URL, author, licence link, and download date here before committing anything.

| Need                        | Candidate                                                                       | Expected licence | Status                 |
| --------------------------- | ------------------------------------------------------------------------------- | ---------------- | ---------------------- |
| UI pack (HUD, buttons)      | Kenney UI Pack — https://kenney.nl/assets                                       | CC0              | planned, not yet added |
| Particle sprites            | Kenney Particle Pack — https://kenney.nl/assets                                 | CC0              | planned, not yet added |
| SFX (coin, thrust, hit, UI) | Kenney Audio packs — https://kenney.nl/assets ; freesound.org (CC0 filter only) | CC0              | planned, not yet added |
| Music loop                  | OpenGameArt (CC0 filter only) — https://opengameart.org                         | CC0              | planned, not yet added |
