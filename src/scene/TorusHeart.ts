import * as THREE from 'three';

function createHeartAuraTexture(): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255, 250, 224, 0.95)');
  g.addColorStop(0.32, 'rgba(255, 209, 102, 0.55)');
  g.addColorStop(0.65, 'rgba(185, 117, 255, 0.18)');
  g.addColorStop(1.0, 'rgba(185, 117, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * The glowing "Heart of the Torus" floating in the center D pole!
 * Tapping it launches a cascading rainbow firework arpeggio across all 12 ribbons,
 * and it pulses warmly in rhythm when Heartbeat mode is turned on.
 */
export class TorusHeart {
  public readonly group = new THREE.Group();
  public readonly hitMesh: THREE.Mesh;

  private readonly coreMesh: THREE.Mesh;
  private readonly coreMat: THREE.MeshPhysicalMaterial;
  private readonly wireMesh: THREE.Mesh;
  private readonly ringA: THREE.Mesh;
  private readonly ringB: THREE.Mesh;
  private readonly auraSprite: THREE.Sprite;
  private readonly auraMat: THREE.SpriteMaterial;

  private pulseEnergy = 0;

  constructor() {
    const coreGeo = new THREE.OctahedronGeometry(0.46, 1);
    this.coreMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#fff2c6'),
      emissive: new THREE.Color('#ffb830'),
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.2,
      transparent: true,
      opacity: 0.94,
    });
    this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
    this.group.add(this.coreMesh);

    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffffff'),
      wireframe: true,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
    });
    this.wireMesh = new THREE.Mesh(coreGeo, wireMat);
    this.wireMesh.scale.setScalar(1.06);
    this.group.add(this.wireMesh);

    // Two playful orbiting golden/amethyst stardust halo rings
    const orbitGeo = new THREE.TorusGeometry(0.68, 0.022, 10, 48);
    const orbitMatA = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd166'),
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
    });
    const orbitMatB = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#b975ff'),
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
    });
    this.ringA = new THREE.Mesh(orbitGeo, orbitMatA);
    this.ringB = new THREE.Mesh(orbitGeo, orbitMatB);
    this.ringA.rotation.x = Math.PI * 0.35;
    this.ringB.rotation.y = Math.PI * 0.4;
    this.group.add(this.ringA, this.ringB);

    // Soft additive cosmic halo sprite
    this.auraMat = new THREE.SpriteMaterial({
      map: createHeartAuraTexture(),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraSprite = new THREE.Sprite(this.auraMat);
    this.auraSprite.scale.setScalar(2.4);
    this.group.add(this.auraSprite);

    // Slightly larger invisible sphere so children's fingers effortlessly hit the Heart!
    const hitGeo = new THREE.SphereGeometry(0.66, 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.group.add(this.hitMesh);
  }

  public triggerBeat(strength = 1.0): void {
    this.pulseEnergy = Math.min(1.8, Math.max(this.pulseEnergy, strength));
  }

  public update(dt: number, elapsed: number, morph: number, inTunnel: boolean): void {
    this.pulseEnergy = Math.max(0, this.pulseEnergy - dt * 2.4);

    // Shrink gracefully in flat Star mode so it sits neatly inside the tiny empty center (0,0),
    // and blooms proudly in full 3D Torus & Inside Tunnel modes!
    const morphScale = inTunnel
      ? 0.92
      : THREE.MathUtils.lerp(0.32, 1.0, Math.max(0, Math.min(1, morph * 1.25)));

    const breathe = 1 + 0.055 * Math.sin(elapsed * 2.6) + this.pulseEnergy * 0.28;
    this.group.scale.setScalar(morphScale * breathe);

    this.coreMesh.rotation.y = elapsed * 0.65;
    this.coreMesh.rotation.x = Math.sin(elapsed * 0.5) * 0.3;
    this.wireMesh.rotation.copy(this.coreMesh.rotation);

    this.ringA.rotation.z = elapsed * 0.9;
    this.ringA.rotation.x = Math.PI * 0.35 + Math.sin(elapsed * 0.7) * 0.25;
    this.ringB.rotation.z = -elapsed * 0.75;
    this.ringB.rotation.y = Math.PI * 0.4 + Math.cos(elapsed * 0.6) * 0.25;

    this.coreMat.emissiveIntensity = 0.68 + this.pulseEnergy * 0.95;
    this.auraMat.opacity = Math.min(1, 0.7 + this.pulseEnergy * 0.35);
    this.auraSprite.scale.setScalar(2.3 + this.pulseEnergy * 1.15);
  }

  public dispose(): void {
    this.coreMesh.geometry.dispose();
    this.coreMat.dispose();
    (this.wireMesh.material as THREE.Material).dispose();
    this.ringA.geometry.dispose();
    (this.ringA.material as THREE.Material).dispose();
    (this.ringB.material as THREE.Material).dispose();
    this.auraMat.map?.dispose();
    this.auraMat.dispose();
    this.hitMesh.geometry.dispose();
    (this.hitMesh.material as THREE.Material).dispose();
  }
}
