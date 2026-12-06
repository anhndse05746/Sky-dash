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
