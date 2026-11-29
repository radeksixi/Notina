import * as THREE from 'three';
import { TORUS_MAJOR_R, TORUS_MINOR_R } from './geometryMorph';

interface DustMote {
  theta: number;
  phi: number;
  radialFraction: number;
  speedMul: number;
}

/**
 * Flowing cosmic stardust motes drifting inside the hollow 3D Torus tube,
 * giving a magical spaceship-flight sense of speed inside "🚀 W środku"!
 */
export class TunnelDust {
  public readonly points: THREE.Points;

  private readonly count = 140;
  private readonly motes: DustMote[] = [];
  private readonly posAttr: THREE.BufferAttribute;
  private readonly mat: THREE.ShaderMaterial;

  constructor() {
    const pos = new Float32Array(this.count * 3);
    const col = new Float32Array(this.count * 3);
    const sizes = new Float32Array(this.count);

    const palette = [
      new THREE.Color('#ffd166'),
      new THREE.Color('#54a6ff'),
      new THREE.Color('#ff6b8b'),
      new THREE.Color('#2ee6e6'),
      new THREE.Color('#3be382'),
      new THREE.Color('#b975ff'),
      new THREE.Color('#fff5d6'),
    ];

    for (let i = 0; i < this.count; i++) {
      this.motes.push({
        theta: Math.random() * Math.PI * 2,
        phi: Math.random() * Math.PI * 2,
        radialFraction: 0.25 + Math.random() * 0.56,
        speedMul: 0.65 + Math.random() * 0.85,
      });

      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      sizes[i] = 3.5 + Math.random() * 4.5;
    }

    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(pos, 3);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uOpacity: { value: 0 },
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
          gl_PointSize = aSize * uPixelRatio * (12.0 / max(0.5, -mv.z));
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        uniform float uOpacity;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.0);
          gl_FragColor = vec4(mix(vColor, vec3(1.0), glow * 0.45), glow * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  public update(dt: number, active: boolean, flowSpeed: number): void {
    const targetOp = active ? 0.85 : 0;
    const cur = this.mat.uniforms.uOpacity.value as number;
    const next = THREE.MathUtils.lerp(cur, targetOp, Math.min(1, dt * 5));
    this.mat.uniforms.uOpacity.value = next;
    this.points.visible = next > 0.02;
    if (!this.points.visible) return;

    const arr = this.posAttr.array as Float32Array;
    const baseDrift = 0.16 + Math.abs(flowSpeed) * 1.15;

    for (let i = 0; i < this.count; i++) {
      const m = this.motes[i];
      m.theta = (m.theta - dt * baseDrift * m.speedMul + Math.PI * 2) % (Math.PI * 2);
      m.phi += dt * 0.4 * (i % 2 === 0 ? 1 : -1);

      const rTube = TORUS_MINOR_R * m.radialFraction;
      const radial = TORUS_MAJOR_R + rTube * Math.cos(m.phi);
      arr[i * 3] = radial * Math.sin(m.theta);
      arr[i * 3 + 1] = rTube * Math.sin(m.phi);
      arr[i * 3 + 2] = -radial * Math.cos(m.theta);
    }

    this.posAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}
