import * as THREE from 'three';

interface ActiveArc {
  line: THREE.Line;
  material: THREE.LineBasicMaterial;
  age: number;
  maxAge: number;
}

/**
 * Draws luminous curved energy arcs bridging a tapped note and its exact mirror twin
 * across the D-Ab axis — recreating the curved mirror web animations from the video.
 */
export class MirrorArcs {
  public readonly group = new THREE.Group();
  private readonly arcs: ActiveArc[] = [];
  private readonly maxArcs = 18;

  public spawnArc(
    fromWorld: THREE.Vector3,
    toWorld: THREE.Vector3,
    colorHex: string,
    liftHeight = 0.9
  ): void {
    if (fromWorld.distanceToSquared(toWorld) < 0.01) return;

    // Recycle oldest if at cap
    if (this.arcs.length >= this.maxArcs) {
      const oldest = this.arcs.shift();
      if (oldest) {
        this.group.remove(oldest.line);
        oldest.line.geometry.dispose();
        oldest.material.dispose();
      }
    }

    const mid = fromWorld.clone().lerp(toWorld, 0.5);
    const dist = fromWorld.distanceTo(toWorld);
    const liftDir = mid.clone().lengthSq() > 0.05 ? mid.clone().normalize() : new THREE.Vector3(0, 0, 1);
    mid.addScaledVector(liftDir, Math.min(1.6, liftHeight * (0.4 + dist * 0.22)));
    // Slight forward pop in +Z when flat in Star mode
    if (Math.abs(fromWorld.z) < 0.3 && Math.abs(toWorld.z) < 0.3) {
      mid.z += 0.65 + dist * 0.16;
    }

    const curve = new THREE.QuadraticBezierCurve3(
      fromWorld.clone(),
      mid,
      toWorld.clone()
    );
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
    const material = new THREE.LineBasicMaterial({
      color: new THREE.Color(colorHex).lerp(new THREE.Color('#ffffff'), 0.35),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const line = new THREE.Line(geo, material);
    this.group.add(line);
    this.arcs.push({ line, material, age: 0, maxAge: 0.92 });
  }

  /**
   * Draws a luminous glowing ribbon bar bridging the 3 member hexagons of a Major
   * or Minor triad on the 6-Pointed Star, visually highlighting chord shapes!
   */
  public spawnChordRibbon(pointsWorld: THREE.Vector3[], colorHex: string): void {
    if (pointsWorld.length < 2) return;
    if (this.arcs.length >= this.maxArcs) {
      const oldest = this.arcs.shift();
      if (oldest) {
        this.group.remove(oldest.line);
        oldest.line.geometry.dispose();
        oldest.material.dispose();
      }
    }

    const lifted = pointsWorld.map((p) => p.clone().add(new THREE.Vector3(0, 0, 0.14)));
    // Sort by X so the bar sweeps cleanly along the diagonal triad line
    lifted.sort((a, b) => a.x - b.x);
    const curve = new THREE.CatmullRomCurve3(lifted);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(20));
    const material = new THREE.LineBasicMaterial({
      color: new THREE.Color(colorHex).lerp(new THREE.Color('#ffffff'), 0.48),
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, material);
    this.group.add(line);
    this.arcs.push({ line, material, age: 0, maxAge: 1.25 });
  }

  public update(dt: number): void {
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const arc = this.arcs[i];
      arc.age += dt;
      if (arc.age >= arc.maxAge) {
        this.group.remove(arc.line);
        arc.line.geometry.dispose();
        arc.material.dispose();
        this.arcs.splice(i, 1);
      } else {
        const life = 1 - arc.age / arc.maxAge;
        arc.material.opacity = life * life * 0.92;
      }
    }
  }

  public clear(): void {
    for (const arc of this.arcs) {
      this.group.remove(arc.line);
      arc.line.geometry.dispose();
      arc.material.dispose();
    }
    this.arcs.length = 0;
  }

  public dispose(): void {
    this.clear();
  }
}
