import { Mesh, box, loft, ring, cyl, M, V, stripeBand, col } from './lib.mjs';
import { newDoc, prim } from './gltfkit.mjs';
import { P } from './palette.mjs';

// Conduit chunk: z in [0,30], x in [-4,4], floor y=0, ceiling y=8. Origin = centre of floor at the NEAR end.
const LEN = 30,
  HW = 4,
  HH = 8,
  IN = V(0, 4, 15);
const mul = (c, f) => col(c).map((x) => x * f);

export function conduitChunk() {
  let seed = 20261206;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const lit = new Mesh(),
    neon = new Mesh();
  const toward = IN;
  const cx = [-HW, -1.5, 1.5, HW];

  // ---------- floor: dark seam base 2 cm below + 3 x 6 tiles
  lit.quad(
    V(-HW, -0.02, 0),
    V(HW, -0.02, 0),
    V(HW, -0.02, LEN),
    V(-HW, -0.02, LEN),
    P.floorSeam,
    { toward },
  );
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 3; c++) {
      const g = 0.04,
        x0 = cx[c] + (c === 0 ? 0 : g),
        x1 = cx[c + 1] - (c === 2 ? 0 : g),
        z0 = r * 5 + g,
        z1 = r * 5 + 5 - g;
      lit.quad(
        V(x0, 0, z0),
        V(x1, 0, z0),
        V(x1, 0, z1),
        V(x0, 0, z1),
        (r + c) % 2 ? P.floorA : P.floorB,
        { toward },
      );
    }
  for (let r = 0; r < 6; r++)
    neon.quad(
      V(-0.06, 0.004, r * 5 + 1.6),
      V(0.06, 0.004, r * 5 + 1.6),
      V(0.06, 0.004, r * 5 + 3.4),
      V(-0.06, 0.004, r * 5 + 3.4),
      P.neonBlue,
      { toward },
    );

  // ---------- walls: 6 x 3 panels (darker toward floor/ceiling = baked AO), curb, neon strips, chevrons
  const bands = [
    [0.35, 2.8, P.wallLow, P.wallA],
    [2.8, 5.4, P.wallA, P.wallB],
    [5.4, HH, P.wallB, P.wallHigh],
  ];
  for (const s of [1, -1]) {
    const x = s * HW;
    for (let r = 0; r < 6; r++)
      bands.forEach(([y0, y1, c0, c1], b) =>
        lit.quad(
          V(x, y0, r * 5),
          V(x, y1, r * 5),
          V(x, y1, r * 5 + 5),
          V(x, y0, r * 5 + 5),
          (r + b) % 2 ? c0 : c1,
          { toward },
        ),
      );
    lit.merge(
      box([s * (HW - 0.17), 0.175, LEN / 2], [0.34, 0.35, LEN], P.plinth, {
        skip: ['nx', 'px', 'ny', 'nz', 'pz'],
      }),
    );
    lit.quad(
      V(s * (HW - 0.34), 0.35, 0),
      V(s * (HW - 0.34), 0.35, LEN),
      V(s * HW, 0.35, LEN),
      V(s * HW, 0.35, 0),
      P.plinth,
      { toward },
    );
    for (let i = 0; i < 6; i++)
      neon.quad(
        V(s * (HW - 0.3), 0.36, i * 5 + 0.7),
        V(s * (HW - 0.3), 0.36, i * 5 + 4.5),
        V(s * (HW - 0.22), 0.36, i * 5 + 4.5),
        V(s * (HW - 0.22), 0.36, i * 5 + 0.7),
        P.neonBlue,
        { toward },
      );
    for (const y of [3.6, 6.7])
      for (let i = 0; i < 6; i++)
        neon.merge(
          box(
            [s * (HW - 0.05), y, i * 5 + 2.85],
            [0.1, 0.14, 3.6],
            y > 5 ? P.neonCyan : P.neonBlue,
            { skip: ['px', 'ny', 'nz', 'pz'] },
          ),
        );
    for (const zc of [7.5, 17.5, 27.5])
      for (const o of [0, 0.55]) {
        const xw = s * (HW - 0.03),
          y = 5.0;
        neon.poly(
          [
            V(xw, y - 0.5, zc + o - 0.5),
            V(xw, y - 0.5, zc + o - 0.3),
            V(xw, y, zc + o + 0.15),
            V(xw, y + 0.5, zc + o - 0.3),
            V(xw, y + 0.5, zc + o - 0.5),
            V(xw, y, zc + o - 0.05),
          ],
          P.neonViolet,
          { toward },
        );
      }
  }
  // ---------- ribs every 5 m + ceiling beams (+ underside lamp panels)
  for (let i = 0; i < 6; i++) {
    const z0 = i * 5,
      zc = z0 + 0.25;
    for (const s of [1, -1])
      lit.merge(
        box(
          [s * (HW - 0.2), 4.0, zc],
          [0.4, 8, 0.5],
          { all: P.rib, nz: P.ribDark },
          { skip: [s > 0 ? 'px' : 'nx', 'ny', 'py', 'pz'] },
        ),
      );
    lit.merge(
      box(
        [0, HH - 0.2, zc],
        [2 * HW - 0.8, 0.4, 0.5],
        { all: P.rib, nz: P.ribDark, ny: P.ribDark },
        { skip: ['py', 'nx', 'px', 'pz'] },
      ),
    );
    neon.merge(
      box([0, HH - 0.43, zc], [1.8, 0.06, 0.2], P.neonCyan, {
        skip: ['py', 'nx', 'px', 'pz', 'nz'],
      }),
    );
  }
  // ---------- ceiling tiles + pipes + clamps
  lit.quad(
    V(-HW, HH + 0.02, 0),
    V(HW, HH + 0.02, 0),
    V(HW, HH + 0.02, LEN),
    V(-HW, HH + 0.02, LEN),
    P.floorSeam,
    { toward },
  );
  for (let r = 0; r < 6; r++)
    for (let c = 0; c < 3; c++) {
      const g = 0.04,
        x0 = cx[c] + (c === 0 ? 0 : g),
        x1 = cx[c + 1] - (c === 2 ? 0 : g),
        z0 = r * 5 + g,
        z1 = r * 5 + 5 - g;
      lit.quad(
        V(x0, HH, z0),
        V(x1, HH, z0),
        V(x1, HH, z1),
        V(x0, HH, z1),
        (r + c) % 2 ? P.ceilA : P.ceilB,
        { toward },
      );
    }
  for (const [px, r] of [
    [-2.3, 0.2],
    [2.3, 0.2],
    [-1.6, 0.1],
  ]) {
    lit.merge(
      loft(
        [
          ring(8, r, r, 0, { rot: Math.PI / 8 }),
          ring(8, r, r, LEN, { rot: Math.PI / 8 }),
        ],
        (i, k) => (k % 2 ? P.pipe : P.pipeDark),
      ),
      M([px, HH - 0.5, 0], [90, 0, 0]),
    );
    for (const zc of [3.5, 13.5, 23.5]) {
      lit.merge(
        loft(
          [
            ring(8, r + 0.04, r + 0.04, -0.1, { rot: Math.PI / 8 }),
            ring(8, r + 0.04, r + 0.04, 0.1, { rot: Math.PI / 8 }),
          ],
          P.rib,
        ),
        M([px, HH - 0.5, zc], [90, 0, 0]),
      );
      lit.merge(
        box([px, HH - 0.2, zc], [0.1, 0.3, 0.14], P.ribDark, { skip: ['py'] }),
      );
    }
  }
  for (const s of [1, -1])
    for (let i = 0; i < 6; i++)
      neon.merge(
        box([s * 1.0, HH - 0.03, i * 5 + 2.85], [0.12, 0.06, 3.2], P.neonBlue, {
          skip: ['py', 'nx', 'px', 'nz', 'pz'],
        }),
      );

  // ---------- cargo crates (seeded, stacked along both walls, between ribs)
  const palette = [
    [P.crateTeal, P.crateTealTop],
    [P.crateIndigo, P.crateIndigoTop],
    [P.crateSlate, P.crateSlateTop],
  ];
  const labels = [P.neonCyan, P.neonViolet, P.neonBlue];
  const pick = (w) => {
    let r = rnd(),
      a = 0;
    for (let i = 0; i < w.length; i++) {
      a += w[i];
      if (r < a) return i;
    }
    return w.length - 1;
  };
  let crateCount = 0;
  for (const s of [1, -1])
    for (let bay = 0; bay < 6; bay++) {
      const bz0 = bay * 5 + 0.7,
        bz1 = bay * 5 + 4.9;
      const n = pick([0.2, 0.5, 0.3]);
      let z = bz0 + rnd() * 0.3;
      for (let k = 0; k < n; k++) {
        const dz = 1.3 + rnd() * 0.6;
        if (z + dz > bz1) break;
        const dx = 1.1 + rnd() * 0.7,
          h = 1.25 + rnd() * 0.25,
          layers = 1 + pick([0.5, 0.35, 0.15]);
        const [base, top] = palette[pick([0.4, 0.3, 0.3])];
        const xi = s * (HW - 0.34 - dx),
          xo = s * (HW - 0.34),
          zm = z + dz / 2;
        const bandAll = rnd() < 0.5,
          stripes = rnd() < 0.75,
          label = labels[pick([0.4, 0.3, 0.3])];
        for (let l = 0; l < layers; l++) {
          const y0 = l * h,
            y1 = y0 + h,
            ym = (y0 + y1) / 2;
          const o = { toward: V(0, ym, zm) };
          // inner face (x) and -z face (what the chase camera sees): bottom + top rects around a caution band
          const b0 = y0 + h * 0.3,
            b1 = y0 + h * 0.58,
            zref = { toward: V(s * 2, ym, z - 10) };
          const band = stripes && (l === 0 || bandAll);
          if (band) {
            lit.quad(
              V(xi, y0, z),
              V(xi, b0, z),
              V(xi, b0, z + dz),
              V(xi, y0, z + dz),
              base,
              o,
            );
            lit.quad(
              V(xi, b1, z),
              V(xi, y1, z),
              V(xi, y1, z + dz),
              V(xi, b1, z + dz),
              base,
              o,
            );
            lit.merge(
              stripeBand(
                V(xi, b0, z),
                V(0, 0, 1),
                V(0, 1, 0),
                dz,
                b1 - b0,
                0.2,
                P.cautionYellow,
                P.cautionBlack,
                V(0, ym, zm),
              ),
            );
            const nb = mul(base, 0.75),
              ux = V(Math.sign(xo - xi), 0, 0);
            lit.quad(
              V(xi, y0, z),
              V(xo, y0, z),
              V(xo, b0, z),
              V(xi, b0, z),
              nb,
              zref,
            );
            lit.quad(
              V(xi, b1, z),
              V(xo, b1, z),
              V(xo, y1, z),
              V(xi, y1, z),
              nb,
              zref,
            );
            lit.merge(
              stripeBand(
                V(xi, b0, z),
                ux,
                V(0, 1, 0),
                dx,
                b1 - b0,
                0.2,
                mul(P.cautionYellow, 0.8),
                mul(P.cautionBlack, 1),
                V(s * 2, ym, z - 10),
              ),
            );
          } else {
            lit.quad(
              V(xi, y0, z),
              V(xi, y1, z),
              V(xi, y1, z + dz),
              V(xi, y0, z + dz),
              base,
              o,
            );
            lit.quad(
              V(xi, y0, z),
              V(xo, y0, z),
              V(xo, y1, z),
              V(xi, y1, z),
              mul(base, 0.75),
              zref,
            );
          }
          if (l === layers - 1)
            lit.quad(
              V(xi, y1, z),
              V(xo, y1, z),
              V(xo, y1, z + dz),
              V(xi, y1, z + dz),
              top,
              { toward: V(0, 20, zm) },
            );
          // neon cargo label on inner face
          if (!stripes && l === 0)
            neon.merge(
              box(
                [xi - s * 0.01, ym + 0.1, zm],
                [0.03, 0.2, Math.min(0.9, dz * 0.6)],
                label,
                { skip: [s > 0 ? 'px' : 'nx', 'ny', 'py', 'pz', 'nz'] },
              ),
            );
        }
        crateCount++;
        z += dz + 0.1 + rnd() * 0.4;
      }
    }
  lit.jitter(0.03, 11);
  return { lit, neon, crateCount };
}

export function chunkDoc() {
  const ctx = newDoc('conduit_chunk');
  const { lit, neon, crateCount } = conduitChunk();
  const root = ctx.doc.createNode('conduit_chunk');
  ctx.scene.addChild(root);
  // Quantize decode translation/scale stays on "shell". Place the identity root.
  root.addChild(
    ctx.doc.createNode('shell').setMesh(
      ctx.doc
        .createMesh('conduit_chunk_mesh')
        .addPrimitive(prim(ctx, lit, ctx.lit))
        .addPrimitive(prim(ctx, neon, ctx.neon)),
    ),
  );
  root.setExtras({
    skydash: {
      asset: 'conduit_chunk',
      root: 'identity',
      move: 'gltf.scene or this identity root; never a scaled mesh child',
      pivot:
        'centre of floor at the NEAR end; extends z 0..30, x -4..4, y 0..8',
      tiling:
        'place chunks at z = index*30 on this identity root; ribs every 5 m keep rhythm across joints',
      crates: crateCount,
      drawCalls: 2,
    },
  });
  return ctx.doc;
}
export const jobs = { conduit_chunk: chunkDoc };
