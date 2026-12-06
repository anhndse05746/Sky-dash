# P0 asset stats

Generated from the shipped GLBs (`assets/models/`) by `assets/tools/stats.mjs`. Tris = indexed triangles in the file; draw calls = mesh primitives × node instances (one instance each). Uncompressed KB is the debug copy `optimize.mjs` writes to gitignored `assets/glb-uncompressed/` (not committed).

| Asset                                 | Tris | Budget | Draw calls | Shipped KB (meshopt) | Uncompressed KB | Pivot / notes                                                 |
| ------------------------------------- | ---: | -----: | ---------: | -------------------: | --------------: | ------------------------------------------------------------- |
| `assets/models/nova.glb`              |  946 |  ≤3000 |          2 |                 45.1 |           212.1 | capsule centre (soles y=-0.8, head ≈ +0.8; hair tips ≈ +0.88) |
| `assets/models/conduit_chunk.glb`     | 1492 |  ≤2000 |          2 |                 25.5 |             171 | centre of floor at NEAR end; spans z 0..30, x -4..4, y 0..8   |
| `assets/models/beam_gate.glb`         |  276 |   ≤500 |          2 |                  9.1 |            39.3 | centre of bar; bar along X; morph "length"                    |
| `assets/models/spinner_rod.glb`       |  132 |   ≤500 |          2 |                  5.1 |            13.4 | centre of bar = spin axis (rotate about Z)                    |
| `assets/models/seeker_drone.glb`      |  218 |   ≤500 |          2 |                  7.6 |            24.1 | centre of body; faces -Z (eye toward Nova/camera)             |
| `assets/models/coin.glb`              |   96 |   ≤100 |          1 |                  3.4 |             6.9 | centre of disc; faces ±Z; spin about Y                        |
| `assets/models/pull_field_pickup.glb` |  180 |   ≤300 |          2 |                  7.2 |            16.9 | centre of pickup; clip "spin"                                 |
| **Total**                             | 3340 |        |            |            **103.0** |           483.7 |                                                               |

Preview: `p0-sheet.png` (contact sheet), `p0-nova-anims.png` (Nova poses), `p0-scene.png` (chase-camera mock).
