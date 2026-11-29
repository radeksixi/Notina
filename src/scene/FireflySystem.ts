import * as THREE from 'three';
import { MOTHER_RAYS } from '../music/notes';
import { HexTorusMesh } from './HexTorusMesh';

export type FireflyPresetId = 'lullaby' | 'dance' | 'cosmos' | 'rainbow';

export interface FireflyPresetMeta {
  id: FireflyPresetId;
  icon: string;
  namePl: string;
  tempo: number;
  agents: readonly { ray: number; step: number; dir: 1 | -1 }[];
}

export const FIREFLY_PRESETS: readonly FireflyPresetMeta[] = [
  {
    id: 'lullaby',
    icon: '🌙',
    namePl: 'Kołysanka',
    tempo: 2.0,
    agents: [
      { ray: 7, step: 2, dir: 1 },
      { ray: 5, step: 14, dir: 1 },
      { ray: 0, step: 0, dir: 1 },
    ],
  },
  {
    id: 'dance',
    icon: '☀️',
    namePl: 'Taniec',
    tempo: 4.3,
    agents: [
      { ray: 7, step: 0, dir: 1 },
      { ray: 4, step: 6, dir: 1 },
      { ray: 2, step: 12, dir: 1 },
      { ray: 8, step: 18, dir: -1 },
    ],
  },
  {
    id: 'cosmos',
    icon: '🚀',
    namePl: 'Kosmos',
    tempo: 2.8,
    agents: [
      { ray: 3, step: 0, dir: 1 },
      { ray: 9, step: 12, dir: -1 },
      { ray: 1, step: 4, dir: 1 },
      { ray: 6, step: 8, dir: 1 },
    ],
  },
  {
    id: 'rainbow',
    icon: '🌈',
    namePl: 'Tęcza',
    tempo: 3.5,
    agents: [
      { ray: 7, step: 0, dir: 1 },
      { ray: 5, step: 0, dir: 1 },
      { ray: 4, step: 8, dir: 1 },
      { ray: 8, step: 8, dir: 1 },
      { ray: 2, step: 16, dir: 1 },
      { ray: 10, step: 16, dir: 1 },
    ],
  },
] as const;

export interface FireflyTriggerEvent {
  rayIndex: number;
  meridianStep: number;
  tileIndex: number;
  worldPos: THREE.Vector3;
  worldNormal: THREE.Vector3;
  colorHex: string;
}

interface FireflyAgent {
  id: number;
  rayIndex: number;
  stepFloat: number; // 0..24 continuous along closed toroidal meridian
  lastIntStep: number;
  direction: 1 | -1;
  colorHex: string;
  coreMesh: THREE.Mesh;
  haloSprite: THREE.Sprite;
  trailLine: THREE.Line;
  trailHistory: THREE.Vector3[];
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(255, 255, 255, 0.85)');
  g.addColorStop(0.6, 'rgba(255, 255, 255, 0.25)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Playful 3D Musical Firefly / Orbiter Music-Box system with 4 one-tap presets:
 * Up to 8 glowing fireflies race continuously around closed 24-step scale circles
 * on the 3D Torus, triggering notes, shockwaves, sparkles, and polyrhythmic melodies!
 */
export class FireflySystem {
  public readonly group = new THREE.Group();

  private readonly agents: FireflyAgent[] = [];
  private readonly maxAgents = 8;
  private readonly trailLength = 18;
  private nextId = 1;

  private readonly sphereGeo = new THREE.SphereGeometry(0.145, 16, 16);
  private readonly haloTexture: THREE.CanvasTexture;
  private tempoStepsPerSec = 3.2;
  private paused = false;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpNorm = new THREE.Vector3();

  constructor() {
    this.haloTexture = createGlowSpriteTexture();
  }

  public getCount(): number {
    return this.agents.length;
  }

  public setTempo(stepsPerSec: number): void {
    this.tempoStepsPerSec = Math.max(0.8, Math.min(9.5, stepsPerSec));
  }

  public getTempo(): number {
    return this.tempoStepsPerSec;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public toggleFireflyOnRay(
    rayIndex: number,
    startStep: number,
    torusMesh: HexTorusMesh
  ): 'added' | 'removed' {
    const existingIdx = this.agents.findIndex(
      (a) => a.rayIndex === rayIndex && this.stepDistance(a.stepFloat, startStep) < 2.2
    );
    if (existingIdx !== -1) {
      this.removeAgentAt(existingIdx);
      return 'removed';
    }

    this.addFirefly(rayIndex, startStep, 1, torusMesh);
    return 'added';
  }

  public addFirefly(
    rayIndex: number,
    startStep: number,
    direction: 1 | -1,
    torusMesh: HexTorusMesh
  ): void {
    if (this.agents.length >= this.maxAgents) {
      this.removeAgentAt(0);
    }

    const r = ((rayIndex % 12) + 12) % 12;
    const colorHex = MOTHER_RAYS[r].colorHex;
    const color = new THREE.Color(colorHex);

    const coreMat = new THREE.MeshBasicMaterial({
      color: color.clone().lerp(new THREE.Color('#ffffff'), 0.45),
    });
    const coreMesh = new THREE.Mesh(this.sphereGeo, coreMat);

    const haloMat = new THREE.SpriteMaterial({
      map: this.haloTexture,
      color,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.scale.setScalar(0.88);
    coreMesh.add(haloSprite);

    const initialPos = new THREE.Vector3();
    const initialNorm = new THREE.Vector3();
    torusMesh.getTorusSurfacePointForFirefly(r, startStep, initialPos, initialNorm);
    coreMesh.position.copy(initialPos);

    const trailHistory: THREE.Vector3[] = [];
    for (let i = 0; i < this.trailLength; i++) {
      trailHistory.push(initialPos.clone());
    }
    const trailGeo = new THREE.BufferGeometry().setFromPoints(trailHistory);
    const trailMat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;

    this.group.add(coreMesh);
    this.group.add(trailLine);

    this.agents.push({
      id: this.nextId++,
      rayIndex: r,
      stepFloat: ((startStep % 24) + 24) % 24,
      lastIntStep: Math.floor(((startStep % 24) + 24) % 24),
      direction,
      colorHex,
      coreMesh,
      haloSprite,
      trailLine,
      trailHistory,
    });
  }

  public applyPreset(presetId: FireflyPresetId, torusMesh: HexTorusMesh): number {
    const preset = FIREFLY_PRESETS.find((p) => p.id === presetId) ?? FIREFLY_PRESETS[0];
    this.clear();
    this.paused = false;
    this.tempoStepsPerSec = preset.tempo;
    for (const a of preset.agents) {
      this.addFirefly(a.ray, a.step, a.dir, torusMesh);
    }
    return preset.tempo;
  }

  public spawnStarterEnsemble(torusMesh: HexTorusMesh): void {
    if (this.agents.length > 0) return;
    this.applyPreset('lullaby', torusMesh);
  }

  public mirrorAll(torusMesh: HexTorusMesh): number {
    const snapshot = [...this.agents];
    let added = 0;
    for (const agent of snapshot) {
      if (this.agents.length >= this.maxAgents) break;
      const oppRay = MOTHER_RAYS[agent.rayIndex].oppositeRayIndex;
      if (oppRay === agent.rayIndex) continue;
      const alreadyHasTwin = this.agents.some(
        (other) =>
          other.rayIndex === oppRay &&
          this.stepDistance(other.stepFloat, agent.stepFloat) < 1.8
      );
      if (!alreadyHasTwin) {
        this.addFirefly(oppRay, agent.stepFloat, agent.direction, torusMesh);
        added++;
      }
    }
    return added;
  }

  public clear(): void {
    while (this.agents.length > 0) {
      this.removeAgentAt(this.agents.length - 1);
    }
  }

  private removeAgentAt(index: number): void {
    const [agent] = this.agents.splice(index, 1);
    if (!agent) return;
    this.group.remove(agent.coreMesh);
    this.group.remove(agent.trailLine);
    (agent.coreMesh.material as THREE.Material).dispose();
    (agent.haloSprite.material as THREE.Material).dispose();
    agent.trailLine.geometry.dispose();
    (agent.trailLine.material as THREE.Material).dispose();
  }

  private stepDistance(a: number, b: number): number {
    const diff = Math.abs(a - b) % 24;
    return Math.min(diff, 24 - diff);
  }

  public update(
    dt: number,
    elapsed: number,
    torusMesh: HexTorusMesh,
    onTrigger: (ev: FireflyTriggerEvent) => void
  ): void {
    const morph = torusMesh.getMorph();
    this.group.visible = morph > 0.72 && this.agents.length > 0;
    if (!this.group.visible) return;

    for (const agent of this.agents) {
      if (!this.paused) {
        agent.stepFloat =
          (agent.stepFloat + dt * this.tempoStepsPerSec * agent.direction + 24) % 24;
      }

      const intStep = Math.floor(agent.stepFloat) % 24;
      torusMesh.getTorusSurfacePointForFirefly(
        agent.rayIndex,
        agent.stepFloat,
        this.tmpPos,
        this.tmpNorm
      );

      const bob = 0.04 * Math.sin(elapsed * 7.5 + agent.id * 1.7);
      agent.coreMesh.position.copy(this.tmpPos).addScaledVector(this.tmpNorm, bob);
      const pulse = 0.85 + 0.22 * Math.sin(elapsed * 9.0 + agent.id);
      agent.haloSprite.scale.setScalar(0.86 * pulse);

      agent.trailHistory.pop();
      agent.trailHistory.unshift(agent.coreMesh.position.clone());
      agent.trailLine.geometry.setFromPoints(agent.trailHistory);

      if (!this.paused && intStep !== agent.lastIntStep) {
        agent.lastIntStep = intStep;
        const tileIndex = agent.rayIndex * 24 + intStep;
        onTrigger({
          rayIndex: agent.rayIndex,
          meridianStep: intStep,
          tileIndex,
          worldPos: this.tmpPos.clone(),
          worldNormal: this.tmpNorm.clone(),
          colorHex: agent.colorHex,
        });
      }
    }
  }

  public dispose(): void {
    this.clear();
    this.sphereGeo.dispose();
    this.haloTexture.dispose();
  }
}
