import * as THREE from 'three';

interface Particle {
  alive: boolean;
  age: number;
  maxAge: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  size: number;
}

/**
 * Lightweight GPU-friendly particle burst + ambient cosmic stardust field.
 * Zero per-frame allocations — uses a fixed ring buffer of 320 burst sparkles.
 */
export class SparkleParticles {
  public readonly group = new THREE.Group();

  private readonly maxBurst = 320;
  private readonly particles: Particle[] = [];
  private burstCursor = 0;

  private readonly burstGeo: THREE.BufferGeometry;
  private readonly burstPosAttr: THREE.BufferAttribute;
  private readonly burstColAttr: THREE.BufferAttribute;
  private readonly burstSizeAttr: THREE.BufferAttribute;
  private readonly burstMat: THREE.ShaderMaterial;

  private readonly starField: THREE.Points;

  constructor() {
    // 1. Ambient dreamy nebula starfield (360 gentle twinkling stars)
    const starCount = 360;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const starSize = new Float32Array(starCount);
    const palette = [
      new THREE.Color('#fff5d6'),
      new THREE.Color('#b6ccff'),
      new THREE.Color('#ffd0e8'),
      new THREE.Color('#a8ffe8'),
      new THREE.Color('#d9b8ff'),
    ];

    for (let i = 0; i < starCount; i++) {
      const r = 13 + Math.random() * 24;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = r * Math.cos(phi);

      const c = palette[i % palette.length];
      starCol[i * 3] = c.r;
      starCol[i * 3 + 1] = c.g;
      starCol[i * 3 + 2] = c.b;
      starSize[i] = 1.6 + Math.random() * 3.4;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starCol, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));

    const starMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float uTime;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vTwinkle = 0.55 + 0.45 * sin(uTime * 1.4 + position.x * 1.7 + position.y * 2.1);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPixelRatio * (18.0 / max(1.0, -mv.z));
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(vColor, glow * vTwinkle * 0.78);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.starField = new THREE.Points(starGeo, starMat);
    this.group.add(this.starField);

    // 2. Interactive musical sparkle bursts
    const posArr = new Float32Array(this.maxBurst * 3);
    const colArr = new Float32Array(this.maxBurst * 3);
    const sizeArr = new Float32Array(this.maxBurst);

    for (let i = 0; i < this.maxBurst; i++) {
      this.particles.push({
        alive: false,
        age: 0,
        maxAge: 1,
        pos: new THREE.Vector3(0, 999, 0),
        vel: new THREE.Vector3(),
        color: new THREE.Color('#ffffff'),
        size: 0,
      });
      posArr[i * 3 + 1] = 999;
    }

    this.burstGeo = new THREE.BufferGeometry();
    this.burstPosAttr = new THREE.BufferAttribute(posArr, 3);
    this.burstColAttr = new THREE.BufferAttribute(colArr, 3);
    this.burstSizeAttr = new THREE.BufferAttribute(sizeArr, 1);

    this.burstGeo.setAttribute('position', this.burstPosAttr);
    this.burstGeo.setAttribute('aColor', this.burstColAttr);
    this.burstGeo.setAttribute('aSize', this.burstSizeAttr);

    this.burstMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPixelRatio * (14.0 / max(0.8, -mv.z));
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          // 4-point star sparkle + soft halo
          float core = pow(max(0.0, 1.0 - d * 2.0), 1.8);
          float crossRay = max(
            exp(-abs(uv.x) * 18.0) * max(0.0, 1.0 - abs(uv.y) * 2.2),
            exp(-abs(uv.y) * 18.0) * max(0.0, 1.0 - abs(uv.x) * 2.2)
          ) * 0.7;
          float alpha = clamp(core + crossRay, 0.0, 1.0);
          gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.55), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    burstPoints.frustumCulled = false;
    this.group.add(burstPoints);
  }

  public emitBurst(
    origin: THREE.Vector3,
    normal: THREE.Vector3,
    colorHex: string,
    count = 14
  ): void {
    const baseColor = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.burstCursor];
      this.burstCursor = (this.burstCursor + 1) % this.maxBurst;

      p.alive = true;
      p.age = 0;
      p.maxAge = 0.55 + Math.random() * 0.55;
      p.pos.copy(origin);

      // Spray outward along normal with playful scatter
      const speed = 0.9 + Math.random() * 2.2;
      p.vel
        .set(
          (Math.random() - 0.5) * 2.0,
          (Math.random() - 0.5) * 2.0,
          (Math.random() - 0.5) * 2.0
        )
        .addScaledVector(normal, 1.45)
        .normalize()
        .multiplyScalar(speed);

      p.color.copy(baseColor).lerp(new THREE.Color('#ffffff'), Math.random() * 0.45);
      p.size = 4.5 + Math.random() * 5.5;
    }
  }

  public update(dt: number, elapsed: number): void {
    const starMat = this.starField.material as THREE.ShaderMaterial;
    starMat.uniforms.uTime.value = elapsed;
    this.starField.rotation.y = elapsed * 0.014;

    const posArr = this.burstPosAttr.array as Float32Array;
    const colArr = this.burstColAttr.array as Float32Array;
    const sizeArr = this.burstSizeAttr.array as Float32Array;

    for (let i = 0; i < this.maxBurst; i++) {
      const p = this.particles[i];
      if (!p.alive) {
        sizeArr[i] = 0;
        continue;
      }

      p.age += dt;
      if (p.age >= p.maxAge) {
        p.alive = false;
        sizeArr[i] = 0;
        posArr[i * 3 + 1] = 999;
        continue;
      }

      const life = 1 - p.age / p.maxAge;
      p.pos.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.pow(0.18, dt)); // gentle magical drag

      posArr[i * 3] = p.pos.x;
      posArr[i * 3 + 1] = p.pos.y;
      posArr[i * 3 + 2] = p.pos.z;

      colArr[i * 3] = p.color.r * life;
      colArr[i * 3 + 1] = p.color.g * life;
      colArr[i * 3 + 2] = p.color.b * life;

      sizeArr[i] = p.size * (0.35 + 0.65 * Math.sin(life * Math.PI));
    }

    this.burstPosAttr.needsUpdate = true;
    this.burstColAttr.needsUpdate = true;
    this.burstSizeAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.burstGeo.dispose();
    this.burstMat.dispose();
    this.starField.geometry.dispose();
    (this.starField.material as THREE.Material).dispose();
  }
}
