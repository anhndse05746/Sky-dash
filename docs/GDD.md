# Sky Dash — Game Design Document

**Prototype v0.1** · browser · documentation only

|            |                                                          |
| ---------- | -------------------------------------------------------- |
| Stack      | TypeScript, Vite, Three.js, free CC0 assets              |
| Target     | Smooth ~60 FPS in a desktop browser on a normal laptop   |
| Goal       | Fun enough that the owner can decide whether to monetize |
| Play space | Third-person endless runner. One button.                 |

**Inspiration:** Jetpack Joyride — mechanics only. Every name, character, place, art choice, and sound in Sky Dash is original.

Numbers below are the prototype defaults. If prose and the tuning table ever disagree, the tuning table wins. Log every playtest change in the fun log.

---

## 1. Pitch

Nova, a rooftop courier with a homemade jetpack, dashes through an endless neon cargo tunnel — **the Conduit** — grabbing coins and dodging hazards.

**Pillars**

1. **Instant to learn.** One button: hold to fly, release to fall.
2. **Readable danger.** Each hazard has its own silhouette and color. Threats spawn far enough ahead to read. Hits are forgiving.
3. **Short runs.** Target median run for a new player is **45–90 s** (about **460–1125 m** on the speed curve below).
4. **One more run.** From the results panel, back in the tunnel in **under 1 s**. No scene reload.

Nova is not a licensed character. The Conduit is a freight tunnel: dark structure, neon cargo paint, energy hazards in three colors. No borrowed names in UI, code identifiers, or assets.

---

## 2. Prototype scope

**In**

- One character: Nova
- One level: the Conduit
- 3 hazard types: Beam Gate, Spinner Rod, Seeker Drone
- Coins
- 1 power-up: Pull Field
- Distance score + best score

**Out (see Later).** Vehicles, extra power-ups, missions, outfits, shop, more levels, leaderboards, mobile build, ads, IAP, accounts, backend. Do not build these in the prototype.

---

## 3. Core loop

```
title → hold to start
  → fly / fall, dodge hazards, collect coins
  → forward speed ramps
  → hit a hazard
  → death (freeze, then tumble)
  → results (distance, coins, best)
  → restart instantly → flying again
```

A run is one continuous tunnel. There is no finish line. The only fail state is touching a hazard.

---

## 4. Controls

| Input                                     | Context       | Action              |
| ----------------------------------------- | ------------- | ------------------- |
| Hold left mouse, Space, or touch anywhere | Playing       | Thrust up           |
| Release                                   | Playing       | Fall (gravity only) |
| Esc or P, or the pause button             | Playing       | Pause               |
| Esc or P, or the pause button             | Paused        | Resume              |
| Space, click, R, or touch                 | Results panel | Restart             |

- Thrust is digital. No analog power, no lateral move, no separate dodge.
- Space scrolls the page and touch scrolls the page unless the game calls `preventDefault`. Do that.
- Tab hidden (`visibilitychange`) auto-pauses and stays paused until the player resumes. Alt-tab is not a death.
- On resume, zero the physics accumulator so the hitch does not fast-forward the sim.
- Restart does not return to the title. Title shows only before the first run of the session. Later runs start from results.

---

## 5. World and movement

Units are meters. +Y is up. The track runs along **+Z**. Nova stays at **x = 0** and moves only in Y while advancing in Z. There is no lateral dodge. The tunnel is 8 m wide for the art (x = −4…4); gameplay ignores X.

### Corridor

|         |                                          |
| ------- | ---------------------------------------- |
| Floor   | y = 0                                    |
| Ceiling | y = 8                                    |
| Contact | Safe. Floor and ceiling are not hazards. |

Nova **runs along the floor** when not thrusting. The player position is the **capsule center**. Total capsule height is 1.6 m tip to tip, so:

- Grounded center: **y = 0.8** (bottom touches the floor)
- Ceiling center: **y = 7.2** (top touches the ceiling)
- Clamp center to **[0.8, 7.2]**
- If the clamp stops the capsule, set `vy = 0` when velocity points further into that surface

### Forces (applied in the fixed step)

|                    | Value                 |
| ------------------ | --------------------- |
| Gravity            | 30 m/s² down, always  |
| Thrust             | 48 m/s² up while held |
| Net while held     | **+18 m/s²**          |
| Net while released | **−30 m/s²**          |
| Max rise speed     | 9 m/s                 |
| Max fall speed     | 14 m/s                |

```
ay = held ? +18 : -30
vy = clamp(vy + ay * dt, -14, +9)
y  = clamp(y + vy * dt, 0.8, 7.2)
```

Time-to-max-rise from rest: 9 / 18 = **0.5 s**. Time-to-max-fall from rest: 14 / 30 ≈ **0.47 s**.

### Forward speed

|       | Value                            |
| ----- | -------------------------------- |
| Start | 8 m/s                            |
| Ramp  | +0.1 m/s every second            |
| Cap   | 20 m/s, reached at **t = 120 s** |

```
v(t) = min(20, 8 + 0.1 * t)
distance += v * dt          // separate from world Z; this is the score source
z += v * dt                 // world Z, subject to rebase
```

Distance along the curve (derived, do not tune independently):

| t (s) | v (m/s) |               distance (m) |
| ----: | ------: | -------------------------: |
|     0 |       8 |                          0 |
|    17 |    ~9.7 |        150 (tutorial ends) |
|    45 |    12.5 | ~461 (short end of median) |
|    56 |   ~13.6 |       600 (Seekers unlock) |
|    90 |      17 |  1125 (long end of median) |
|   120 |      20 |           1680 (speed cap) |
|  120+ |      20 |      1680 + 20 × (t − 120) |

`d(t) = 8t + 0.05 t²` for `t ≤ 120`.

### Simulation

- Fixed timestep **1/120 s**, accumulator, render interpolation between the previous and current physics state.
- Cap the accumulator at **0.25 s** so a stalled frame cannot spiral.
- **Floating origin:** when `player.z >= 1000`, subtract 1000 from every live world Z (player, camera, chunks, hazards, coins, power-ups, including pooled objects that store a world Z). Add nothing to `distance` — it was already integrated. Chunk identity uses an absolute index, not the rebased Z.

```
absoluteZ = originShift + worldZ
```

---

## 6. Camera

Third-person chase, behind and slightly above Nova, looking down the tunnel.

|                  | Value                                                                             |
| ---------------- | --------------------------------------------------------------------------------- |
| Offset from Nova | (x 0, y +2.5, z **−10**)                                                          |
| Look-at          | 6 m ahead of Nova, at Nova's Y: `(0, novaY, novaZ + 6)`                           |
| FOV              | 60° vertical                                                                      |
| Y smoothing      | Exponential, rate **8/s**, in the **render** step (frame dt, interpolated Nova Y) |
| Y clamp          | **[2.5, 5.5]** after smoothing                                                    |
| Shake            | Death only                                                                        |
| Readability      | Floor y = 0 and ceiling y = 8 stay inside the frustum **at Nova's Z**             |

```
targetY = novaY + 2.5
cameraY += (targetY - cameraY) * (1 - exp(-8 * frameDt))
cameraY  = clamp(cameraY, 2.5, 5.5)
```

The guarantee is at Nova, not on a plane ahead of her. FOV is 60° (`tan 30° ≈ 0.577`), so half-height at distance D is `0.577 × D`.

A camera **7 m** back has half-height ≈ **4.04 m** at Nova's Z. Camera Y = 5.5 (the top of this clamp, where the ceiling follow pins) then sees only about y ∈ [1.46, 9.54]. The floor is gone. Follow and a full corridor cannot both be true at z = −7, so the chase sits **10 m** back. Half-height at Nova is ≈ **5.77 m**, and both surfaces stay in frame for every camera Y in **[2.23, 5.77]**. The clamp [2.5, 5.5] sits inside that band with ≈ **0.27 m** of margin, which covers the 0.15 m death shake. Floor follow is not pinned: Nova on the floor (center 0.8) asks for camera Y = 3.3, and 3.3 is inside the clamp.

Shake (death only): one impulse at the impact frame. Amplitude **0.15 m**, duration **120 ms**, exponential decay. Applied after the chase solve. No gameplay effect. No shake on coin, power-up, or pause.

**Spawn lead:** hazards spawn at least **40 m** ahead of Nova so the chase camera can read them before they arrive.

---

## 7. Track

|                    | Value                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| Chunk length       | 30 m along Z                                                                                             |
| Kept ahead of Nova | 6 chunks (**180 m**)                                                                                     |
| Behind             | 1 chunk (the camera sits 10 m back, so it falls into the previous chunk when Nova is near a chunk start) |
| Pool               | **8** chunks, allocated up front                                                                         |

- Recycle any chunk whose max Z is behind the camera (margin **5 m**) by moving it to the front and regenerating contents for the new absolute chunk index.
- Hazards, coins, and power-ups are parented to that generation and return to their own pools with the chunk. Nothing is allocated per frame: no `new` in the sim or render loop, no per-frame geometry builds.
- A run seed feeds a small deterministic RNG per chunk index so a rebase does not reshuffle the tunnel.
- Absolute distance of a chunk is `chunkIndex * 30`. Difficulty uses that, never rebased `worldZ`.

---

## 8. Hazards

Original names only. Hitboxes are **80% of visual size**, scaled about the visual center (forgiving). The fair-gap test uses **hitboxes**, not meshes. Greybox visuals can be plain meshes; colors below are so each read is distinct before final art.

| Hazard       | Read                        | Color   |
| ------------ | --------------------------- | ------- |
| Beam Gate    | Static bar you thread       | Magenta |
| Spinner Rod  | Timing — the bar is turning | Amber   |
| Seeker Drone | Homes, then commits         | Crimson |

Any overlap with a hazard hitbox kills. Coins and the Pull Field do not.

### Beam Gate

Static energy bar between two emitters, in the XY plane at a single Z.

Visual mesh: a box. Length **3–6 m** along the bar. **Square cross-section 0.5 × 0.5 m** (`barCrossSection`). That one number is both the in-plane thickness (how tall a horizontal bar is, how wide a vertical one is) and the depth along Z. Spinner Rods use the same cross-section.

Hitbox: the same box scaled by **0.8** about its center. Length becomes 0.8 × visual length. Cross-section becomes **0.4 × 0.4 m**. The fair-gap test uses the hitbox.

|               | Value                                                              |
| ------------- | ------------------------------------------------------------------ |
| Orientations  | Horizontal (along X), vertical (along Y), or diagonal (±45° in XY) |
| Length        | 3–6 m visual                                                       |
| Cross-section | 0.5 m visual square; 0.4 m hitbox square                           |
| Must          | Cross the centerline x = 0, or it can never hit Nova               |
| Fair gap      | Largest open Y interval in y ∈ [0, 8] at x = 0 is **≥ 2.5 m**      |

Open Y is any point in that span the hitbox rectangle does **not** cover. Reject and reroll failures. A horizontal bar blocks only its 0.4 m of hitbox thickness. A vertical bar blocks 0.8 × its visual length. A 6 m vertical bar therefore blocks 4.8 m and only passes if it sits high or low enough to leave a 2.5 m slot (it may run past the floor or the ceiling). A centered 6 m bar leaves two 1.6 m gaps and is rejected. Nova's capsule is 1.6 m tall, so a 2.5 m gap leaves 0.9 m of slack.

### Spinner Rod

Rotating energy bar. Timing obstacle. The Beam Gate fair-gap rule does **not** apply — a near-vertical pose is supposed to be tight.

|                | Value                                                                     |
| -------------- | ------------------------------------------------------------------------- |
| Length         | 4 m tip to tip                                                            |
| Pivot          | Center of the bar at `(x = 0, y = 4)`                                     |
| Axis           | Around Z, so the bar spins in the XY plane (readable in the chase camera) |
| Spin at 8 m/s  | 60 deg/s                                                                  |
| Spin at 20 m/s | 120 deg/s                                                                 |

```
omega = 60 + 60 * clamp((v - 8) / 12, 0, 1)    // deg/s
```

Same visual cross-section as a Beam Gate: **0.5 × 0.5 m**, hitbox **0.4 × 0.4 m**, length scaled by 0.8 about the pivot (hitbox length **3.2 m**).

Horizontal pose blocks Y **[3.8, 4.2]** (the hitbox thickness). Easy over or under. Vertical pose blocks Y **[2.4, 5.6]**. Residual gaps are **2.4 m** at the floor and the ceiling. The 1.6 m capsule fits; the skill is arriving on the open pose. In the vertical pose the cross-section lies along X and does not add to the Y block.

### Seeker Drone

Flies in from ahead, starting at Nova's height. Warning first, then a committed height the player can leave.

|              | Value                                                             |
| ------------ | ----------------------------------------------------------------- |
| Warning      | On-screen for **1.5 s** before impact (HUD mark + the drone mesh) |
| Height track | Matches Nova's Y until **0.6 s** before impact                    |
| Height lock  | Holds the latched Y for the last 0.6 s                            |
| Spawn lead   | **40 m** ahead (always ≥ the global 40 m rule)                    |
| Body radius  | 0.5 m visual; hitbox 80% → **0.4 m**                              |

Z is scripted so impact time stays exact while Nova speeds up:

```
timeLeft starts at 1.5
drone.z = player.z + 40 * (timeLeft / 1.5)
```

The drone therefore closes from in front and meets Nova as `timeLeft` hits 0. Each step while `timeLeft > 0.6`, `drone.y = player.y`. The step that crosses 0.6 latches Y.

From rest, 0.6 s of thrust moves Nova ~3.2 m up, and 0.6 s of fall moves Nova ~5 m down. That is enough to clear a 0.4 m hitbox if the player reacts as the lock happens. Do not keep homing through the lock.

A Seeker is always its own group. Do not place one on the same Z as a gate or rod.

---

## 9. Coins

Patterns of **8–30** coins. **1 coin = +1** coin count for the run. Coins are not banked and are not written to storage in the prototype.

**30 is a cap, not a size every gap must hold.** A 30-coin line at 1.5 m spacing is 43.5 m long and only fits in the wide tutorial gaps. Later gaps get fewer coins. Group spacing falls through 15 m at about **1538 m** and reaches 12 m at 2000 m. The fitter below still places a pattern in those gaps.

|                   | Value                                                      |
| ----------------- | ---------------------------------------------------------- |
| Visual radius     | 0.35 m                                                     |
| Pickup radius     | 0.6 m (larger than the mesh; not the hazard 80% rule)      |
| Preferred spacing | 1.5 m (`coinSpacing`)                                      |
| Minimum spacing   | 1.0 m (`coinSpacingMin`). Above the 0.7 m visual diameter. |
| Center Y          | **[1.0, 7.0]** (`coinYMin`, `coinYMax`)                    |
| Center X          | 0                                                          |
| Clearance         | ≥ 1 m outside every hazard hitbox AABB                     |

Center Y stops at 1.0 and 7.0 so a 0.6 m pickup radius stays inside the corridor. A center at 0.5 would reach y = −0.1.

### Fitting a gap

Place hazards for a stretch first, then one pattern in each gap between two edges that already exist. A hazard edge contributes its hitbox half-extent on Z plus `coinClearance`. The run start (z = 0) is an edge with no hitbox and no clearance, so the tutorial gaps are **0→55**, **55→120**, and **120→150**. Do not fill the open tail past the last hazard; the next one is not known yet.

```
pad(edge)    = edge.isHazard ? edge.hitHalfZ + coinClearance : 0
usable0      = left.z  + pad(left)
usable1      = right.z - pad(right)
usable       = usable1 - usable0

nFit = floor(usable / coinSpacing) + 1
if nFit >= coinCountMin:
    n = random integer in [coinCountMin, min(coinCountMax, nFit)]
    spacingUsed = coinSpacing
else if usable >= (coinCountMin - 1) * coinSpacingMin:
    n = coinCountMin
    spacingUsed = usable / (coinCountMin - 1)   # in [coinSpacingMin, coinSpacing)
else:
    skip    # unreachable at default hazard sizes and the 12 m floor
```

Worked floor, two Seekers (the thickest pair; hit radius 0.4):

`usable = 12 − 0.8 − 2 × 1 = 9.2 m` → **8 coins at 1.31 m**.

Two bars (hit cross-section 0.4 m, so 0.2 m half-extent each):

`usable = 12 − 0.4 − 2 = 9.6 m` → **8 coins at 1.37 m**.

Preferred 1.5 m spacing still fits 8 coins while `usable ≥ 10.5 m`. For two bars that is a center spacing of 12.9 m, which is **d ≈ 1862 m** (`25 − 13d/2000 = 12.9`). Past that, count stays 8 and spacing compresses. It does not go to zero.

Center the span in the usable interval. Coin `i` of a line, arc, or wave (`i = 0 … n−1`):

```
span   = (n - 1) * spacingUsed
zStart = usable0 + (usable - span) / 2
t      = i / (n - 1)
z      = zStart + t * span
```

When the compressor runs, `span == usable` and `zStart == usable0`.

### Shapes

All four sit in the YZ plane (x = 0). Amplitudes are in §17.

| Pattern | Geometry                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Line    | `y = y0`. `y0` uniform in **[1.0, 7.0]**.                                                                                                                                                                                                                                                                                                                                                                                                    |
| Arc     | One arch, not a circle of diameter = span (that leaves the corridor). `y(t) = yBase + arcSign * arcAmplitude * sin(π t)` with `arcAmplitude = 2.0`. `arcSign` is ±1, seeded. Sign **+1**: `yBase` uniform in **[1.0, 5.0]**. Sign **−1**: `yBase` uniform in **[3.0, 7.0]**. Endpoints sit on `yBase`; the crown is 2 m off it.                                                                                                              |
| Wave    | `y = y0 + waveAmplitude * sin(2π * (z − zStart) / waveWavelength)`. `waveAmplitude = 1.5`, `waveWavelength = 12`. `y0` uniform in **[2.5, 5.5]**, so the wave stays inside [1.0, 7.0].                                                                                                                                                                                                                                                       |
| Block   | `rows` uniform in **[2, 4]**. `cols = ceil(n / rows)`. Row pitch `blockRowSpacing = 1.2` m. Column pitch `spacingUsed`. `yBottom` uniform in **[1.0, 7.0 − (rows−1)×1.2]** (a 4-row block is 3.6 m tall, so `yBottom` ∈ [1.0, 3.4]). Fill row-major and drop leftover cells so the count is exactly `n`. Z span is `(cols−1)×spacingUsed`, which is at most the line span the fitter already allowed. Center that shorter span the same way. |

Every coin center stays ≥ 1 m outside every hazard hitbox. The usable interval is that rule on Z; Y formulas above keep centers inside [1.0, 7.0]. Never put a pattern inside a kill zone.

Render with one **instanced** mesh. Collecting a coin swaps it with the last live instance (or scales it to zero) — no allocate, no extra draw call.

---

## 10. Power-up

**Pull Field** — a coin magnet. One power-up in the prototype.

|               | Value                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Duration      | 8 s                                                                                                                                   |
| Pull radius   | 5 m                                                                                                                                   |
| Pull speed    | 20 m/s toward Nova's center                                                                                                           |
| Spawn spacing | Uniform random **400–600 m** from the previous one (first roll is from distance 0)                                                    |
| Pickup radius | 1.0 m                                                                                                                                 |
| Placement     | In an open gap only. Never inside a hazard's Z range ± **8 m**. If a roll lands inside that, push it forward to the next clear point. |

While active, each fixed step moves coins inside 5 m toward Nova by at most `20 * dt`. They still only count on pickup. The field does not affect hazards, speed, or hitboxes. Picking up a second field while one is active refreshes the 8 s timer; it does not stack radius or speed.

A median first run (460–1125 m) sees zero to two fields. That is enough to learn it and not enough to depend on it.

---

## 11. Difficulty curve

Content unlocks by absolute distance. Group spacing is a separate ramp.

| Distance  | What spawns                                                                                                                                                              | Group spacing                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| 0–150 m   | Tutorial. Coins + **exactly 2 Beam Gates** (about **55 m** and **120 m**, different orientations, obvious gaps). No Spinner, no Seeker.                                  | Hand-placed. Scheduler off.         |
| 150–600 m | Beam Gates and Spinner Rods. First group at 150 m is a **lone Spinner** (not rolled). After that, seeded **`weightBeamPre600` 0.50 / `weightSpinnerPre600` 0.50** (§17). | Formula below (~24 m down to ~21 m) |
| 600 m+    | All three. First group at or after 600 m is a **lone Seeker**. Then seeded weights: Beam 40%, Spinner 35%, Seeker 25%.                                                   | Formula below, down to 12 m         |
| 2000 m+   | Same mix as 600 m+.                                                                                                                                                      | Holds at **12 m**                   |

A **group is one hazard** in v0.1. No stacks, no overlapping Z.

Spacing (center to center), linear in distance, frozen after 2000 m:

```
spacing(d) = 25 - 13 * min(d, 2000) / 2000     // meters
```

| d (m) | spacing (m) | Notes                      |
| ----: | ----------: | -------------------------- |
|     0 |        25.0 | Scheduler not used yet     |
|   150 |        24.0 | First Spinner              |
|   600 |        21.1 | First Seeker               |
|  1000 |        18.5 | Inside the long median run |
|  1680 |        14.1 | Speed cap                  |
|  2000 |        12.0 | Floor                      |
| >2000 |        12.0 | Holds                      |

Scheduler starts at d = 150 and then steps by `spacing` evaluated at the group's own d. Tutorial gates are not scheduler groups. Coin patterns keep spawning at the 12 m floor; §9 fits count and spacing to the usable gap instead of skipping it.

If new players die well under 45 s, loosen early spacing or move the second tutorial gate — do not touch thrust or gravity first. If they routinely pass 90 s, bring Seeker weight up before touching movement. Log which lever you pulled.

---

## 12. Collision and death

|                    | Value                                             |
| ------------------ | ------------------------------------------------- |
| Player             | Capsule, radius **0.4 m**, total height **1.6 m** |
| Hazard hit         | Any contact with a hazard hitbox → death          |
| Floor / ceiling    | Clamp only. Safe.                                 |
| Coins / Pull Field | Pickup only. Safe.                                |

Death sequence, input ignored throughout:

1. **Lock the score** at the impact frame (distance and coins). The tumble does not add meters or coins.
2. **Freeze-frame 80 ms.** Sim paused, last pose held. Death shake plays.
3. **Tumble 1 s.** Nova pitches and slides forward, speed decaying to 0. Camera keeps the chase offset. No hazard checks.
4. **Results panel.**

Restart is available the moment the panel appears, and must put the player back in control in **under 1 s** (pool reset, no full scene rebuild).

---

## 13. Scoring

|                 | Rule                                                                                                                                                                 |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Score           | **Distance in meters, floored.** `score = floor(distance)`                                                                                                           |
| Coins           | Separate counter. Not added into the score.                                                                                                                          |
| Best            | Best **distance** only, `localStorage` key `skydash.bestDistance` (integer meters)                                                                                   |
| When it updates | Score locks on the death frame. Compare to the stored best, then write if greater.                                                                                   |
| New best        | Results show **New best!** only when the finished distance is **strictly greater** than the stored best. A missing key counts as 0, so the first real run qualifies. |

Results panel shows: distance, coins, best, and the New best! line when earned. Coins reset every run and are not persisted.

---

## 14. Performance budget

| Budget                   | Limit                                          |
| ------------------------ | ---------------------------------------------- |
| Frame rate               | 60 FPS on a mid-range laptop integrated GPU    |
| Draw calls               | Under 100                                      |
| Initial download         | Under 5 MB (Vite production build + assets)    |
| Allocation               | No per-frame allocations in sim or render      |
| Hazards / coins / chunks | Pooled                                         |
| Coins                    | Instanced (one draw call)                      |
| Origins                  | Rebase every 1000 m so transforms stay precise |

Greybox can be untextured meshes and a handful of materials (one per hazard color + coin + tunnel). Stay inside the draw-call cap before adding art, not after. CC0 audio as short ogg/opus, not wav. Credit CC0 authors in a credits file when assets land (M3); do not add that file in the docs-only pass unless assets are in the same change — they are not part of v0.1 docs.

---

## 15. UX / HUD

**Title**

- Name: Sky Dash
- Hint: **Hold to fly**
- Show the stored best if the key exists
- Holding thrust starts the run immediately

**Playing HUD**

| Element                   | Place                                |
| ------------------------- | ------------------------------------ |
| Distance (floored meters) | Top-left                             |
| Coin count                | Top-right                            |
| Pause                     | Button, always visible while playing |

No best-score on the in-run HUD. No virtual stick. The whole screen is the thrust button.

**Pause:** dim the view, "Paused", resume via the button, Esc, or P. Physics frozen.

**Results:** distance, coins, best, "New best!" when earned, and the restart hint (Space, click, or R). Panel appears after the tumble, not instead of it.

Copy in the game stays original. Do not use outside IP names in strings.

---

## 16. Milestones

Track work with these GitHub labels:

| Label                        | Done when                                                                                                    |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `M1: greybox`                | Fly/fall physics, chase camera, endless chunk track, collision + death, restart, distance score + best       |
| `M2: obstacles + coins`      | Beam Gate, Spinner Rod, Seeker Drone, fair-gap rule, coin patterns, difficulty scheduler, coin HUD           |
| `M3: art + sound + power-up` | CC0 look and audio, Pull Field, title and results presentation                                               |
| `M4: polish + perf`          | Budgets in §14 met, pooling/instancing audited, floating-origin soak, shake, death timing, restart under 1 s |
| `later`                      | Anything in §19 or §20                                                                                       |

Suggested M1 death prop: one static blocker volume, replaced by real hazards in M2. Do not wait for art to prove the feel.

---

## 17. Tuning table

Change these here and in code together. Derived rows are marked and should not get their own constants.

| Key                     | Default | Unit      | Notes                                                                                                               |
| ----------------------- | ------: | --------- | ------------------------------------------------------------------------------------------------------------------- |
| `gravity`               |      30 | m/s²      | Down, always                                                                                                        |
| `thrust`                |      48 | m/s²      | Up, while held                                                                                                      |
| `netThrust`             |      18 | m/s²      | Derived: thrust − gravity                                                                                           |
| `maxRiseSpeed`          |       9 | m/s       |                                                                                                                     |
| `maxFallSpeed`          |      14 | m/s       |                                                                                                                     |
| `startSpeed`            |       8 | m/s       |                                                                                                                     |
| `speedAccel`            |     0.1 | m/s per s |                                                                                                                     |
| `maxSpeed`              |      20 | m/s       | Cap time is derived: 120 s                                                                                          |
| `fixedDt`               |   1/120 | s         |                                                                                                                     |
| `maxAccumulator`        |    0.25 | s         | Spiral guard                                                                                                        |
| `originStep`            |    1000 | m         | Floating origin                                                                                                     |
| `floorY`                |       0 | m         |                                                                                                                     |
| `ceilingY`              |       8 | m         |                                                                                                                     |
| `playerX`               |       0 | m         | Locked                                                                                                              |
| `corridorHalfWidth`     |       4 | m         | Art only                                                                                                            |
| `capsuleRadius`         |     0.4 | m         |                                                                                                                     |
| `capsuleHeight`         |     1.6 | m         | Tip to tip. Center span [0.8, 7.2]                                                                                  |
| `camOffsetX`            |       0 | m         |                                                                                                                     |
| `camOffsetY`            |     2.5 | m         |                                                                                                                     |
| `camOffsetZ`            |     -10 | m         | Was −7. −7 cannot show y = 0 and y = 8 at Nova while Y follows her. See §6                                          |
| `camLookAhead`          |       6 | m         |                                                                                                                     |
| `camYSmooth`            |       8 | 1/s       |                                                                                                                     |
| `camYMin`               |     2.5 | m         |                                                                                                                     |
| `camYMax`               |     5.5 | m         |                                                                                                                     |
| `fov`                   |      60 | deg       | Vertical                                                                                                            |
| `deathShakeAmp`         |    0.15 | m         | Death only                                                                                                          |
| `deathShakeTime`        |     120 | ms        |                                                                                                                     |
| `spawnLead`             |      40 | m         | Min distance ahead                                                                                                  |
| `chunkLength`           |      30 | m         |                                                                                                                     |
| `chunksAhead`           |       6 | count     | 180 m                                                                                                               |
| `chunkPool`             |       8 | count     | 6 ahead + current + 1 behind                                                                                        |
| `recycleMargin`         |       5 | m         | Behind camera                                                                                                       |
| `beamLengthMin`         |       3 | m         |                                                                                                                     |
| `beamLengthMax`         |       6 | m         |                                                                                                                     |
| `barCrossSection`       |     0.5 | m         | Visual square for Beam Gate and Spinner Rod. In-plane thickness and Z depth. Hitbox cross-section is derived: 0.4 m |
| `fairGap`               |     2.5 | m         | Beam Gate hitbox gap                                                                                                |
| `spinnerLength`         |       4 | m         | Tip to tip                                                                                                          |
| `spinnerPivotY`         |       4 | m         |                                                                                                                     |
| `spinnerOmegaMin`       |      60 | deg/s     | At 8 m/s                                                                                                            |
| `spinnerOmegaMax`       |     120 | deg/s     | At 20 m/s                                                                                                           |
| `seekerWarning`         |     1.5 | s         |                                                                                                                     |
| `seekerLock`            |     0.6 | s         | Height commits                                                                                                      |
| `seekerLead`            |      40 | m         |                                                                                                                     |
| `seekerVisualRadius`    |     0.5 | m         |                                                                                                                     |
| `hitboxScale`           |     0.8 | ×         | All hazards                                                                                                         |
| `coinCountMin`          |       8 | count     | Per pattern                                                                                                         |
| `coinCountMax`          |      30 | count     | Per pattern                                                                                                         |
| `coinValue`             |       1 | coins     |                                                                                                                     |
| `coinRadius`            |    0.35 | m         | Visual                                                                                                              |
| `coinPickupRadius`      |     0.6 | m         |                                                                                                                     |
| `coinSpacing`           |     1.5 | m         |                                                                                                                     |
| `coinClearance`         |       1 | m         | From hazard hitboxes                                                                                                |
| `coinSpacingMin`        |     1.0 | m         | Used when 8 coins do not fit at 1.5 m. Coins do not stop                                                            |
| `coinYMin`              |     1.0 | m         | Pickup stays above the floor                                                                                        |
| `coinYMax`              |     7.0 | m         | Pickup stays below the ceiling                                                                                      |
| `arcAmplitude`          |     2.0 | m         | Crown offset of an arc                                                                                              |
| `waveAmplitude`         |     1.5 | m         |                                                                                                                     |
| `waveWavelength`        |      12 | m         |                                                                                                                     |
| `blockRowsMin`          |       2 | count     |                                                                                                                     |
| `blockRowsMax`          |       4 | count     |                                                                                                                     |
| `blockRowSpacing`       |     1.2 | m         | Y pitch of a block                                                                                                  |
| `pullDuration`          |       8 | s         |                                                                                                                     |
| `pullRadius`            |       5 | m         |                                                                                                                     |
| `pullSpeed`             |      20 | m/s       |                                                                                                                     |
| `pullSpawnMin`          |     400 | m         |                                                                                                                     |
| `pullSpawnMax`          |     600 | m         |                                                                                                                     |
| `pullPickupRadius`      |     1.0 | m         |                                                                                                                     |
| `pullHazardClearance`   |       8 | m         | Along Z                                                                                                             |
| `tutorialEnd`           |     150 | m         |                                                                                                                     |
| `tutorialGateA`         |      55 | m         | Beam Gate                                                                                                           |
| `tutorialGateB`         |     120 | m         | Beam Gate, other orientation                                                                                        |
| `spinnerUnlock`         |     150 | m         |                                                                                                                     |
| `seekerUnlock`          |     600 | m         |                                                                                                                     |
| `spacingStart`          |      25 | m         | At d = 0, formula                                                                                                   |
| `spacingEnd`            |      12 | m         | At and after 2000 m                                                                                                 |
| `spacingEndDistance`    |    2000 | m         |                                                                                                                     |
| `weightBeamPre600`      |    0.50 |           | After the forced Spinner at 150 m, until 600 m                                                                      |
| `weightSpinnerPre600`   |    0.50 |           |                                                                                                                     |
| `weightBeamAfter600`    |    0.40 |           | After the forced Seeker at 600 m                                                                                    |
| `weightSpinnerAfter600` |    0.35 |           |                                                                                                                     |
| `weightSeekerAfter600`  |    0.25 |           |                                                                                                                     |
| `freezeFrame`           |      80 | ms        |                                                                                                                     |
| `tumbleTime`            |       1 | s         |                                                                                                                     |
| `restartBudget`         |       1 | s         | Results → in control                                                                                                |
| `targetFps`             |      60 | Hz        | Mid-range laptop iGPU                                                                                               |
| `maxDrawCalls`          |     100 | count     |                                                                                                                     |
| `maxDownload`           |       5 | MB        | Initial                                                                                                             |
| `medianRunMin`          |      45 | s         | Target, not a sim constant                                                                                          |
| `medianRunMax`          |      90 | s         | Target, not a sim constant                                                                                          |

Storage key (not a balance knob): `skydash.bestDistance`.

---

## 18. Fun log

Append a row after every playtest that changes feel or confirms a number. Source is `QA` or `owner`. Fun is `more`, `less`, or `same`.

| Date | Change | Source | Fun | Notes |
| ---- | ------ | ------ | --- | ----- |
|      |        |        |     |       |

---

## 19. Later

Not in the prototype. Label `later`.

- Vehicles / mech suits
- More power-ups
- Missions
- Outfits
- Shop
- Multiple levels
- Leaderboards
- Mobile build

Also later, not a feature: accounts, cloud saves, backend, social.

---

## 20. Monetization hooks

**Not built in the prototype.** The prototype exists so the owner can decide whether any of this is worth doing. If it ships later, fairness wins over revenue.

| Hook                             | Rule                                                                                                                       |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Cosmetic outfits / jetpack skins | Mesh and material only. Capsule, speed, and thrust stay identical.                                                         |
| Rewarded ad to continue          | **Once per run.** No product that adds extra continues. A continue is not a stronger Nova.                                 |
| Coin doubler                     | Multiplies coins collected. Does **not** change distance, best, spawns, or hitboxes. Distance stays the competitive score. |
| Mission / pass                   | Pays cosmetics and coins. No stat boosts, no hazard skips, no sold power that changes a dodge.                             |

Never sell a fairer hitbox, a slower tunnel, or a longer magnet than a free player can earn in play. If a hook pressures a miss into a purchase, it does not ship.
