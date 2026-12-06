import { BoxGeometry, Matrix4, type InstancedMesh } from 'three';

export const unitBox = new BoxGeometry(1, 1, 1);

const matrix = new Matrix4();

/** Write one unit-box instance. Reuses a single matrix. Caller flags needsUpdate. */
export function setScaledBox(
  mesh: InstancedMesh,
  index: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  matrix.makeScale(sx, sy, sz);
  matrix.setPosition(x, y, z);
  mesh.setMatrixAt(index, matrix);
}
