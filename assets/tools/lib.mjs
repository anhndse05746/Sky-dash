// Tiny procedural low-poly toolkit: flat-shaded triangles with vertex colours.
// Units: metres, Y up, +Z forward (glTF). Colours are written as LINEAR floats (glTF COLOR_0).
import * as THREE from 'three';
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const s2l = (c) =>
  c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
export function col(h) {
  if (Array.isArray(h)) return h;
  const n = parseInt(h.slice(1), 16);
  return [
    s2l(((n >> 16) & 255) / 255),
    s2l(((n >> 8) & 255) / 255),
    s2l((n & 255) / 255),
  ];
}

export class Mesh {
  constructor() {
    this.tris = [];
  }
  // orient: {toward:Vector3} or {away:Vector3}; else keep given CCW winding
  tri(a, b, c, color, o = {}) {
    a = a.clone();
    b = b.clone();
    c = c.clone();
    const n = new THREE.Vector3()
      .subVectors(b, a)
      .cross(new THREE.Vector3().subVectors(c, a));
    if (n.lengthSq() < 1e-14) return this;
    const cen = new THREE.Vector3()
      .add(a)
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3);
    if (o.toward && n.dot(o.toward.clone().sub(cen)) < 0) [b, c] = [c, b];
    else if (o.away && n.dot(cen.clone().sub(o.away)) < 0) [b, c] = [c, b];
    this.tris.push({ p: [a, b, c], c: col(color), j: o.joint ?? 0 });
    return this;
  }
  quad(a, b, c, d, color, o = {}) {
    this.tri(a, b, c, color, o);
    this.tri(a, c, d, color, o);
    return this;
  }
  poly(pts, color, o = {}) {
    for (let i = 1; i < pts.length - 1; i++)
      this.tri(pts[0], pts[i], pts[i + 1], color, o);
    return this;
  }
  transform(m) {
    for (const t of this.tris) t.p = t.p.map((p) => p.clone().applyMatrix4(m));
    return this;
  }
  setJoint(j) {
    for (const t of this.tris) t.j = j;
    return this;
  }
  merge(o, m) {
    const c = m ? o.clone().transform(m) : o;
    this.tris.push(...c.tris);
    return this;
  }
  clone() {
    const m = new Mesh();
    m.tris = this.tris.map((t) => ({
      p: t.p.map((p) => p.clone()),
      c: [...t.c],
      j: t.j,
    }));
    return m;
  }
  jitter(amt, seed = 1) {
    let s = seed * 9301 + 49297;
    const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (const t of this.tris) {
      const f = 1 + (r() - 0.5) * 2 * amt;
      t.c = t.c.map((x) => Math.min(1, x * f));
    }
    return this;
  }
  get count() {
    return this.tris.length;
  }
}

export const M = (pos = [0, 0, 0], rotDeg = [0, 0, 0], scale = [1, 1, 1]) =>
  new THREE.Matrix4().compose(
    V(...pos),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(...rotDeg.map((d) => (d * Math.PI) / 180), 'XYZ'),
    ),
    V(...scale),
  );

const FACES = {
  px: (a, b) => [
    [b[0], a[1], a[2]],
    [b[0], b[1], a[2]],
    [b[0], b[1], b[2]],
    [b[0], a[1], b[2]],
  ],
  nx: (a, b) => [
    [a[0], a[1], a[2]],
    [a[0], a[1], b[2]],
    [a[0], b[1], b[2]],
    [a[0], b[1], a[2]],
  ],
  py: (a, b) => [
    [a[0], b[1], a[2]],
    [a[0], b[1], b[2]],
    [b[0], b[1], b[2]],
    [b[0], b[1], a[2]],
  ],
  ny: (a, b) => [
    [a[0], a[1], a[2]],
    [b[0], a[1], a[2]],
    [b[0], a[1], b[2]],
    [a[0], a[1], b[2]],
  ],
  pz: (a, b) => [
    [a[0], a[1], b[2]],
    [b[0], a[1], b[2]],
    [b[0], b[1], b[2]],
    [a[0], b[1], b[2]],
  ],
  nz: (a, b) => [
    [a[0], a[1], a[2]],
    [a[0], b[1], a[2]],
    [b[0], b[1], a[2]],
    [b[0], a[1], a[2]],
  ],
};
// Axis-aligned box by centre + size. colors: single colour or {px,nx,py,ny,pz,nz,all}
export function box(c, s, colors, { skip = [], joint = 0 } = {}) {
  const m = new Mesh();
  const a = [c[0] - s[0] / 2, c[1] - s[1] / 2, c[2] - s[2] / 2];
  const b = [c[0] + s[0] / 2, c[1] + s[1] / 2, c[2] + s[2] / 2];
  const away = V(...c);
  for (const f of Object.keys(FACES)) {
    if (skip.includes(f)) continue;
    const cc =
      typeof colors === 'string' || Array.isArray(colors)
        ? colors
        : (colors[f] ?? colors.all);
    const q = FACES[f](a, b).map((p) => V(...p));
    m.quad(q[0], q[1], q[2], q[3], cc, { away, joint });
  }
  return m;
}

// Loft rings (arrays of Vector3, same count). colorFn(ringIdx, k) or colour. Convex cross sections only.
export function loft(
  rings,
  color,
  { capA = false, capB = false, joint = 0 } = {},
) {
  const m = new Mesh();
  const cen = (r) =>
    r.reduce((a, p) => a.add(p), V()).multiplyScalar(1 / r.length);
  const cf = typeof color === 'function' ? color : () => color;
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i],
      B = rings[i + 1];
    const mid = cen(A).add(cen(B)).multiplyScalar(0.5);
    for (let k = 0; k < A.length; k++) {
      const k2 = (k + 1) % A.length;
      m.quad(A[k], A[k2], B[k2], B[k], cf(i, k), { away: mid, joint });
    }
  }
  if (capA) m.poly(rings[0], cf(0, -1), { away: cen(rings[1]), joint });
  if (capB)
    m.poly(rings[rings.length - 1], cf(rings.length - 2, -2), {
      away: cen(rings[rings.length - 2]),
      joint,
    });
  return m;
}
export const ring = (n, rx, rz, y, { cx = 0, cz = 0, rot = 0 } = {}) =>
  Array.from({ length: n }, (_, i) => {
    const a = rot + (i / n) * Math.PI * 2;
    return V(cx + Math.sin(a) * rx, y, cz + Math.cos(a) * rz);
  });
export const rectRing = (w, d, y, cx = 0, cz = 0) => [
  V(cx - w / 2, y, cz - d / 2),
  V(cx - w / 2, y, cz + d / 2),
  V(cx + w / 2, y, cz + d / 2),
  V(cx + w / 2, y, cz - d / 2),
];
// Cylinder along +Y from y0..y1 (use M() to reorient)
export function cyl(
  n,
  r0,
  r1,
  y0,
  y1,
  color,
  { capA = false, capB = false, rot = 0, joint = 0 } = {},
) {
  return loft(
    [ring(n, r0, r0, y0, { rot }), ring(n, r1, r1, y1, { rot })],
    color,
    { capA, capB, joint },
  );
}
// Cone base at y=0 apex at y=h
export function cone(n, r, h, color, { cap = false, joint = 0, rot = 0 } = {}) {
  const m = new Mesh();
  const base = ring(n, r, r, 0, { rot }),
    apex = V(0, h, 0),
    mid = V(0, h / 3, 0);
  for (let k = 0; k < n; k++)
    m.tri(base[k], base[(k + 1) % n], apex, color, { away: mid, joint });
  if (cap) m.poly(base, color, { away: apex, joint });
  return m;
}
// Icosphere (level 0 = 20 tris, 1 = 80)
export function ico(r, level, color, scale = [1, 1, 1], { joint = 0 } = {}) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ].map((p) => V(...p).normalize());
  let f = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  for (let l = 0; l < level; l++) {
    const cache = new Map();
    const nf = [];
    const mid = (a, b) => {
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (cache.has(k)) return cache.get(k);
      v.push(v[a].clone().add(v[b]).normalize());
      cache.set(k, v.length - 1);
      return v.length - 1;
    };
    for (const [a, b, c] of f) {
      const ab = mid(a, b),
        bc = mid(b, c),
        ca = mid(c, a);
      nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    f = nf;
  }
  const m = new Mesh();
  const P = (i) =>
    v[i]
      .clone()
      .multiplyScalar(r)
      .multiply(V(...scale));
  for (const [a, b, c] of f)
    m.tri(P(a), P(b), P(c), color, { away: V(), joint });
  return m;
}
// Extruded convex 2D polygon (XY plane points) along Z from z0..z1
export function prismZ(pts2, z0, z1, color, { joint = 0 } = {}) {
  const m = new Mesh();
  const A = pts2.map(([x, y]) => V(x, y, z0)),
    B = pts2.map(([x, y]) => V(x, y, z1));
  const cx = pts2.reduce((s, p) => s + p[0], 0) / pts2.length,
    cy = pts2.reduce((s, p) => s + p[1], 0) / pts2.length;
  const mid = V(cx, cy, (z0 + z1) / 2);
  for (let k = 0; k < A.length; k++) {
    const k2 = (k + 1) % A.length;
    m.quad(A[k], A[k2], B[k2], B[k], color, { away: mid, joint });
  }
  m.poly(A, color, { away: mid, joint });
  m.poly(B, color, { away: mid, joint });
  return m;
}

// Sutherland–Hodgman clip of 2D polygon to rect [0,w]x[0,h]
export function clipRect(poly, w, h) {
  const edges = [
    (p) => p[0] >= 0,
    (p) => p[0] <= w,
    (p) => p[1] >= 0,
    (p) => p[1] <= h,
  ];
  const inter = [
    (a, b) => {
      const t = (0 - a[0]) / (b[0] - a[0]);
      return [0, a[1] + t * (b[1] - a[1])];
    },
    (a, b) => {
      const t = (w - a[0]) / (b[0] - a[0]);
      return [w, a[1] + t * (b[1] - a[1])];
    },
    (a, b) => {
      const t = (0 - a[1]) / (b[1] - a[1]);
      return [a[0] + t * (b[0] - a[0]), 0];
    },
    (a, b) => {
      const t = (h - a[1]) / (b[1] - a[1]);
      return [a[0] + t * (b[0] - a[0]), h];
    },
  ];
  let out = poly;
  for (let e = 0; e < 4; e++) {
    const inp = out;
    out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i],
        b = inp[(i + 1) % inp.length];
      const ia = edges[e](a),
        ib = edges[e](b);
      if (ia && ib) out.push(b);
      else if (ia && !ib) out.push(inter[e](a, b));
      else if (!ia && ib) {
        out.push(inter[e](a, b));
        out.push(b);
      }
    }
    if (!out.length) break;
  }
  return out;
}
// Diagonal caution-stripe band on a rectangle in plane (origin + u*uDir + v*vDir)
export function stripeBand(origin, uDir, vDir, w, h, period, c1, c2, ref) {
  const m = new Mesh();
  const to3 = ([u, v]) =>
    origin.clone().addScaledVector(uDir, u).addScaledVector(vDir, v);
  let i = 0;
  for (let u0 = -h; u0 < w; u0 += period, i++) {
    const poly = clipRect(
      [
        [u0, 0],
        [u0 + period, 0],
        [u0 + period + h, h],
        [u0 + h, h],
      ],
      w,
      h,
    );
    if (poly.length >= 3)
      m.poly(poly.map(to3), i % 2 ? c1 : c2, { toward: ref });
  }
  return m;
}
