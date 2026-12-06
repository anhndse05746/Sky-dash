/**
 * Vertical capsule vs AABB. The capsule is a sphere of `radius` swept between
 * the inner segment endpoints (total height includes both caps).
 * Exact for an axis-aligned box: XZ distance to the box, then Y overlap
 * expanded by the remaining sphere slack.
 */
export function verticalCapsuleHitsAabb(
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  height: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): boolean {
  const dx = cx < minX ? minX - cx : cx > maxX ? cx - maxX : 0;
  const dz = cz < minZ ? minZ - cz : cz > maxZ ? cz - maxZ : 0;
  const xz = dx * dx + dz * dz;
  const radiusSq = radius * radius;
  if (xz >= radiusSq) {
    return false;
  }
  const slack = Math.sqrt(radiusSq - xz);
  const halfSegment = height * 0.5 - radius;
  const y0 = cy - halfSegment;
  const y1 = cy + halfSegment;
  return y1 >= minY - slack && y0 <= maxY + slack;
}

function clamp01(t: number): number {
  if (t < 0) {
    return 0;
  }
  if (t > 1) {
    return 1;
  }
  return t;
}

/** Squared distance between two 2D segments. Ericson, RTCD 5.1.9. */
function distSqSegmentSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): number {
  const d1x = bx - ax;
  const d1y = by - ay;
  const d2x = dx - cx;
  const d2y = dy - cy;
  const rx = ax - cx;
  const ry = ay - cy;
  const a = d1x * d1x + d1y * d1y;
  const e = d2x * d2x + d2y * d2y;
  const f = d2x * rx + d2y * ry;
  let s: number;
  let t: number;
  const eps = 1e-12;
  if (a <= eps && e <= eps) {
    return rx * rx + ry * ry;
  }
  if (a <= eps) {
    s = 0;
    t = clamp01(f / e);
  } else {
    const c = d1x * rx + d1y * ry;
    if (e <= eps) {
      t = 0;
      s = clamp01(-c / a);
    } else {
      const b = d1x * d2x + d1y * d2y;
      const denom = a * e - b * b;
      if (denom > eps) {
        s = clamp01((b * f - c * e) / denom);
      } else {
        s = 0;
      }
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp01(-c / a);
      } else if (t > 1) {
        t = 1;
        s = clamp01((b - c) / a);
      }
    }
  }
  const px = ax + d1x * s - (cx + d2x * t);
  const py = ay + d1y * s - (cy + d2y * t);
  return px * px + py * py;
}

function segmentRectDistanceSq(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): number {
  if (
    (x0 >= minX && x0 <= maxX && y0 >= minY && y0 <= maxY) ||
    (x1 >= minX && x1 <= maxX && y1 >= minY && y1 <= maxY)
  ) {
    return 0;
  }
  const bottom = distSqSegmentSegment(x0, y0, x1, y1, minX, minY, maxX, minY);
  const right = distSqSegmentSegment(x0, y0, x1, y1, maxX, minY, maxX, maxY);
  const top = distSqSegmentSegment(x0, y0, x1, y1, maxX, maxY, minX, maxY);
  const left = distSqSegmentSegment(x0, y0, x1, y1, minX, maxY, minX, minY);
  let best = bottom;
  if (right < best) {
    best = right;
  }
  if (top < best) {
    best = top;
  }
  if (left < best) {
    best = left;
  }
  return best;
}

/**
 * Vertical capsule vs a box rotated around Z. `halfLength` is along the bar,
 * `halfCross` is the square hitbox half-extent (in-plane thickness and Z).
 * The capsule segment is transformed into the box frame, so a diagonal gate
 * stays a thin oriented box instead of its axis-aligned bounds.
 */
export function verticalCapsuleHitsOrientedBox(
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  height: number,
  boxX: number,
  boxY: number,
  boxZ: number,
  angle: number,
  halfLength: number,
  halfCross: number,
): boolean {
  const zGap = Math.abs(cz - boxZ) - halfCross;
  if (zGap >= radius) {
    return false;
  }
  const halfSegment = height * 0.5 - radius;
  const y0 = cy - halfSegment;
  const y1 = cy + halfSegment;
  const dx = cx - boxX;
  const dy0 = y0 - boxY;
  const dy1 = y1 - boxY;
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  const dist2 = segmentRectDistanceSq(
    dx * c + dy0 * s,
    -dx * s + dy0 * c,
    dx * c + dy1 * s,
    -dx * s + dy1 * c,
    -halfLength,
    -halfCross,
    halfLength,
    halfCross,
  );
  const zOut = zGap > 0 ? zGap : 0;
  // Strict, same as verticalCapsuleHitsAabb: a purely grazing contact does not kill.
  return dist2 + zOut * zOut < radius * radius;
}
