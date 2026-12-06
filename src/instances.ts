import { Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';

const matrix = new Matrix4();
const oriented = new Matrix4();
const orientedPosition = new Vector3();
const orientedRotation = new Quaternion();
const orientedScale = new Vector3();
const zAxis = new Vector3(0, 0, 1);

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

/** Unit box, scaled, then yawed around Z. Reuses module vectors. Caller flags needsUpdate. */
export function setOrientedBox(
  mesh: InstancedMesh,
  index: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rotZ: number,
): void {
  orientedPosition.set(x, y, z);
  orientedRotation.setFromAxisAngle(zAxis, rotZ);
  orientedScale.set(sx, sy, sz);
  oriented.compose(orientedPosition, orientedRotation, orientedScale);
  mesh.setMatrixAt(index, oriented);
}
