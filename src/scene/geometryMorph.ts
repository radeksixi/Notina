import * as THREE from 'three';
import { TorusRibbonTile } from '../music/secretPattern';

export const TORUS_MAJOR_R = 2.65;
export const TORUS_MINOR_R = 1.24;
export const STAR_WORLD_SCALE = 0.145; // scales 12-ring star (~36 units tip-to-tip) cleanly into ~5.2 world units

export interface MorphPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes a point and outward unit normal on the 3D Torus (centered in XZ plane, Y up).
 *  - theta: azimuthal angle around Y axis (0 = +Z front-top / 12 o'clock)
 *  - phi: poloidal angle around tube cross-section
 *         phi = PI -> inner throat (closest to Y axis)
 *         phi = PI/2 -> top crest (+Y)
 *         phi = 0 -> outer equator (furthest from Y axis)
 *         phi = -PI/2 -> bottom trough (-Y)
 */
export function evaluateTorusPoint(
  theta: number,
  phi: number,
  outPos: THREE.Vector3,
  outNormal: THREE.Vector3,
  radiusOffset = 0
): void {
  const r = TORUS_MINOR_R + radiusOffset;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  // Clockwise theta when viewed from +Y looking down (0 at -Z/12 o'clock -> +X at 3 o'clock)
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  const radial = TORUS_MAJOR_R + r * cosPhi;
  outPos.set(radial * sinT, r * sinPhi, -radial * cosT);
  outNormal.set(cosPhi * sinT, sinPhi, -cosPhi * cosT).normalize();
}

/**
 * Computes the flat 6-pointed star 2D coordinate for a ribbon tile (ray m, step s).
 * On the 6-pointed star, odd rays are tips (distance = 3*k) and even rays are valleys (distance = sqrt(3)*k).
 */
export function evaluateStarRayPoint(
  rayIndex: number,
  ringStep: number,
  outPos: THREE.Vector3,
  worldScale = STAR_WORLD_SCALE
): void {
  const k = Math.max(0.45, ringStep);
  const isTip = rayIndex % 2 === 1;
  const dist = (isTip ? 3.0 : Math.sqrt(3)) * k * worldScale;
  const theta = (rayIndex / 12) * Math.PI * 2;
  // Flat star lies in XY plane facing +Z (12 o'clock = +Y, 3 o'clock = +X)
  outPos.set(Math.sin(theta) * dist, Math.cos(theta) * dist, 0);
}

const _pStar = new THREE.Vector3();
const _pSplit = new THREE.Vector3();
const _pTorus = new THREE.Vector3();
const _nTorus = new THREE.Vector3();
const _qStar = new THREE.Quaternion();
const _qSplit = new THREE.Quaternion();
const _qTorus = new THREE.Quaternion();
const _nInterp = new THREE.Vector3();
const _rotX = new THREE.Quaternion();

/**
 * Computes the smoothly morphed 3D pose of a TorusRibbonTile for morph in [0, 1]:
 *   morph = 0.00 : Flat 6-pointed hexagonal star facing the user (+Z)
 *   morph = 0.35 : Star tilts into 3D XZ plane, center sinks & reveals the opposite bottom pole
 *   morph = 0.70 : Two star poles bend smoothly toward the equator
 *   morph = 1.00 : Complete closed 3D Musical Torus!
 */
export function computeRibbonTileMorphPose(
  tile: TorusRibbonTile,
  morph: number,
  out: MorphPose,
  elevationBoost = 0
): void {
  const m = Math.max(0, Math.min(1, morph));
  const { rayIndex, meridianStep, theta, phi } = tile;

  // Radial ring index k in [0..12]
  const isBottom = meridianStep > 12;
  const k = meridianStep <= 12 ? meridianStep : 24 - meridianStep;

  // 1. Flat 2D Star pose (facing +Z)
  evaluateStarRayPoint(rayIndex, k === 0 ? 0.45 : k, _pStar);
  _qStar.identity();

  // 2. Intermediate twin-pole 3D star pose (horizontal in XZ plane, top pole above, bottom pole below!)
  const kRad = (k === 0 ? 0.55 : k) * (rayIndex % 2 === 1 ? 3.0 : Math.sqrt(3)) * STAR_WORLD_SCALE * 1.12;
  const sinkCurve = Math.pow(1 - k / 12, 1.8) * 0.95;
  const yPole = isBottom
    ? -1.15 + sinkCurve * 0.65
    : 1.15 - sinkCurve * 0.65;

  _pSplit.set(
    Math.sin(theta) * (0.45 + kRad),
    yPole,
    -Math.cos(theta) * (0.45 + kRad)
  );
  // Tilted flat in XZ plane (local +Z points along +Y for top, -Y for bottom)
  _rotX.setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    isBottom ? Math.PI * 0.5 : -Math.PI * 0.5
  );
  _qSplit.copy(_rotX);

  // 3. Final closed 3D Torus pose
  evaluateTorusPoint(theta, phi, _pTorus, _nTorus, elevationBoost);
  // Orient hex prism so local +Z (top face) points along outward torus normal
  _qTorus.setFromUnitVectors(Z_AXIS, _nTorus);

  // Smooth stage blending
  const tStage1 = smoothstep(0.0, 0.48, m);
  const tStage2 = smoothstep(0.42, 1.0, m);

  if (m <= 0.45) {
    out.position.lerpVectors(_pStar, _pSplit, tStage1);
    out.quaternion.slerpQuaternions(_qStar, _qSplit, tStage1);
  } else {
    // Smooth curve through split -> torus
    const midPos = _pStar.clone().lerp(_pSplit, tStage1);
    out.position.lerpVectors(midPos, _pTorus, tStage2);
    const midQ = _qStar.clone().slerp(_qSplit, tStage1);
    out.quaternion.slerpQuaternions(midQ, _qTorus, tStage2);
  }

  // Apply elevation pop along local normal
  if (elevationBoost !== 0 && m < 0.99) {
    _nInterp.copy(Z_AXIS).applyQuaternion(out.quaternion);
    out.position.addScaledVector(_nInterp, elevationBoost * (1 - tStage2));
  }

  // Scale management:
  // - At morph = 0 (2D Star): hide bottom pole tiles & throat tile cleanly so top star is spotless
  // - At morph = 1 (3D Torus): chunkier hexes on outer equator, neatly tapered inside throat!
  const throatTaper = 0.64 + 0.42 * (0.5 + 0.5 * Math.cos(phi)); // 0.64 inside hole -> 1.06 on outer rim
  const starTileScale = 0.62;
  const torusTileScale = 1.08 * throatTaper;

  let baseScale = THREE.MathUtils.lerp(starTileScale, torusTileScale, tStage2);

  if (isBottom) {
    const bottomAppear = smoothstep(0.18, 0.52, m);
    baseScale *= bottomAppear;
  } else if (meridianStep === 0) {
    // Throat D tile appears as center sinks into the torus throat
    const throatAppear = smoothstep(0.25, 0.65, m);
    baseScale *= throatAppear;
  }

  // Keep gentle visual upright orientation helper
  void UP;
  out.scale = baseScale;
}
