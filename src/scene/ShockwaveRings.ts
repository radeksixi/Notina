import * as THREE from 'three';

interface RingInstance {
  mesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  origin: THREE.Vector3;
  normal: THREE.Vector3;
  maxScale: number;
}

const Z_AXIS = new THREE.Vector3(0, 0, 1);

/**
 * Pool of 3D expanding luminous shockwave rings that burst outward along
 * the surface normal whenever a hexagon, firefly, or Torus Heart is triggered,
 * plus a pulsing guiding beacon ring for the Catch-the-Light mini-game!
 */
export class ShockwaveRings {
  public readonly group = new THREE.Group();

  private readonly pool: RingInstance[] = [];
  private readonly poolSize = 24;
  private cursor = 0;
  private readonly sharedGeo: THREE.RingGeometry;

  // Guiding beacon for Catch-the-Light mini-game
  private readonly beaconGroup = new THREE.Group();
  private readonly beaconOuter: THREE.Mesh;
  private readonly beaconInner: THREE.Mesh;
  private readonly beaconMatOuter: THREE.MeshBasicMaterial;
  private readonly beaconMatInner: THREE.MeshBasicMaterial;
  private beaconVisible = false;

  constructor() {
    this.sharedGeo = new THREE.RingGeometry(0.18, 0.27, 32);

    for (let i = 0; i < this.poolSize; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffd166'),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sharedGeo, material);
      mesh.visible = false;
      this.group.add(mesh);

      this.pool.push({
        mesh,
        material,
        active: false,
        age: 0,
        maxAge: 0.65,
        origin: new THREE.Vector3(),
        normal: new THREE.Vector3(0, 0, 1),
        maxScale: 3.2,
      });
    }

    // Pulsing Catch-the-Light beacon rings
    const outerGeo = new THREE.RingGeometry(0.24, 0.36, 36);
    const innerGeo = new THREE.RingGeometry(0.13, 0.2, 36);
    this.beaconMatOuter = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fff3b0'),
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconMatInner = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconOuter = new THREE.Mesh(outerGeo, this.beaconMatOuter);
    this.beaconInner = new THREE.Mesh(innerGeo, this.beaconMatInner);
    this.beaconGroup.add(this.beaconOuter, this.beaconInner);
    this.beaconGroup.visible = false;
    this.group.add(this.beaconGroup);
  }

  public spawn(
    origin: THREE.Vector3,
    normal: THREE.Vector3,
    colorHex: string,
    maxScale = 3.1,
    duration = 0.62
  ): void {
    const inst = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.poolSize;

    inst.active = true;
    inst.age = 0;
    inst.maxAge = duration;
    inst.origin.copy(origin);
    inst.normal.copy(normal).normalize();
    inst.maxScale = maxScale;

    inst.material.color.set(colorHex).lerp(new THREE.Color('#ffffff'), 0.28);
    inst.material.opacity = 0.92;
    inst.mesh.position.copy(origin).addScaledVector(inst.normal, 0.06);
    inst.mesh.quaternion.setFromUnitVectors(Z_AXIS, inst.normal);
    inst.mesh.scale.setScalar(0.65);
    inst.mesh.visible = true;
  }

  public setTargetBeacon(
    visible: boolean,
    worldPos?: THREE.Vector3,
    worldNormal?: THREE.Vector3,
    colorHex?: string
  ): void {
    this.beaconVisible = visible;
    this.beaconGroup.visible = visible;
    if (visible && worldPos && worldNormal) {
      const n = worldNormal.clone().normalize();
      this.beaconGroup.position.copy(worldPos).addScaledVector(n, 0.14);
      this.beaconGroup.quaternion.setFromUnitVectors(Z_AXIS, n);
      if (colorHex) {
        this.beaconMatOuter.color.set(colorHex).lerp(new THREE.Color('#ffffff'), 0.4);
      }
    }
  }

  public update(dt: number, elapsed: number): void {
    for (const inst of this.pool) {
      if (!inst.active) continue;
      inst.age += dt;
      if (inst.age >= inst.maxAge) {
        inst.active = false;
        inst.mesh.visible = false;
        continue;
      }

      const t = inst.age / inst.maxAge;
      const easeOut = 1 - Math.pow(1 - t, 2.5);
      const scale = 0.65 + easeOut * (inst.maxScale - 0.65);
      inst.mesh.scale.setScalar(scale);
      inst.mesh.position.copy(inst.origin).addScaledVector(inst.normal, 0.06 + easeOut * 0.24);
      inst.material.opacity = (1 - t) * (1 - t) * 0.88;
    }

    if (this.beaconVisible) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7.2);
      this.beaconOuter.scale.setScalar(1.05 + pulse * 0.55);
      this.beaconInner.scale.setScalar(0.95 + (1 - pulse) * 0.25);
      this.beaconMatOuter.opacity = 0.45 + pulse * 0.5;
      this.beaconMatInner.opacity = 0.72 + pulse * 0.28;
    }
  }

  public dispose(): void {
    this.sharedGeo.dispose();
    for (const inst of this.pool) {
      inst.material.dispose();
    }
    this.beaconOuter.geometry.dispose();
    this.beaconInner.geometry.dispose();
    this.beaconMatOuter.dispose();
    this.beaconMatInner.dispose();
  }
}
