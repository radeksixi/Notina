import * as THREE from 'three';
import { MOTHER_RAYS, NoteLabelMode } from '../music/notes';
import {
  StarHexCell,
  StarLattice,
  TorusRibbonTile,
  generateStarLattice,
  generateTorusRibbons,
} from '../music/secretPattern';
import {
  STAR_WORLD_SCALE,
  TORUS_MAJOR_R,
  TORUS_MINOR_R,
  computeRibbonTileMorphPose,
  evaluateTorusPoint,
} from './geometryMorph';
import { ATLAS_COLS, ATLAS_ROWS, HexLabelAtlas, getAtlasSlot } from './HexLabelAtlas';

export interface ActiveTileHit {
  kind: 'ribbon' | 'starFiller';
  index: number;
  worldPosition: THREE.Vector3;
  worldNormal: THREE.Vector3;
  pitch: number;
  midi: number;
  colorHex: string;
  rayIndex: number | null;
  mirrorIndex: number;
  chordMidiNotes: number[] | null;
  chordMemberStarIds: number[] | null;
  chordLabel: string | null;
}

/**
 * Builds a chunky, double-sided 3D flat-top hexagon jewel prism with beveled edge
 * and properly oriented UVs on BOTH outer (+Z) and inner (-Z) faces so labels stay
 * legible both from outside the torus and from inside the tunnel.
 */
function createHexJewelGeometry(radius: number, depth: number): THREE.BufferGeometry {
  const halfD = depth * 0.5;
  const bevel = radius * 0.88;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const isFaceFlags: number[] = []; // 1.0 on front/back jewel face, 0.0 on metallic bevel rim

  const ringOuter: [number, number][] = [];
  const ringInner: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3; // flat-top: vertices at 0, 60, 120, 180, 240, 300 deg
    ringOuter.push([Math.cos(a) * radius, Math.sin(a) * radius]);
    ringInner.push([Math.cos(a) * bevel, Math.sin(a) * bevel]);
  }

  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number],
    faceFlag: number
  ) => {
    const ux = p1[0] - p0[0],
      uy = p1[1] - p0[1],
      uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0],
      vy = p2[1] - p0[1],
      vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    positions.push(...p0, ...p1, ...p2);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uvs.push(...uv0, ...uv1, ...uv2);
    isFaceFlags.push(faceFlag, faceFlag, faceFlag);
  };

  const toFrontUV = (x: number, y: number): [number, number] => [
    x / (radius * 2) + 0.5,
    y / (radius * 2) + 0.5,
  ];
  const toBackUV = (x: number, y: number): [number, number] => [
    -x / (radius * 2) + 0.5,
    y / (radius * 2) + 0.5,
  ];

  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    const [ix0, iy0] = ringInner[i];
    const [ix1, iy1] = ringInner[j];
    const [ox0, oy0] = ringOuter[i];
    const [ox1, oy1] = ringOuter[j];

    // Front face (+Z)
    pushTri(
      [0, 0, halfD],
      [ix0, iy0, halfD],
      [ix1, iy1, halfD],
      [0.5, 0.5],
      toFrontUV(ix0, iy0),
      toFrontUV(ix1, iy1),
      1.0
    );

    // Front bevel skirt
    pushTri(
      [ix0, iy0, halfD],
      [ox0, oy0, halfD * 0.35],
      [ox1, oy1, halfD * 0.35],
      [0.5, 0.5],
      [0.5, 0.5],
      [0.5, 0.5],
      0.0
    );
    pushTri(
      [ix0, iy0, halfD],
      [ox1, oy1, halfD * 0.35],
      [ix1, iy1, halfD],
      [0.5, 0.5],
      [0.5, 0.5],
      [0.5, 0.5],
      0.0
    );

    // Outer edge wall
    pushTri(
      [ox0, oy0, halfD * 0.35],
      [ox0, oy0, -halfD * 0.35],
      [ox1, oy1, -halfD * 0.35],
      [0.5, 0.5],
      [0.5, 0.5],
      [0.5, 0.5],
      0.0
    );
    pushTri(
      [ox0, oy0, halfD * 0.35],
      [ox1, oy1, -halfD * 0.35],
      [ox1, oy1, halfD * 0.35],
      [0.5, 0.5],
      [0.5, 0.5],
      [0.5, 0.5],
      0.0
    );

    // Back bevel skirt
    pushTri(
      [ox0, oy0, -halfD * 0.35],
      [ix0, iy0, -halfD],
      [ix1, iy1, -halfD],
      [0.5, 0.5],
      [0.5, 0.5],
      [0.5, 0.5],
      0.0
    );
    pushTri(
      [ox0, oy0, -halfD * 0.35],
      [ix1, iy1, -halfD],
      [ox1, oy1, -halfD * 0.35],
      [0.5, 0.5],
      [0.5, 0.5],
      [0.5, 0.5],
      0.0
    );

    // Back face (-Z, visible from inside the torus tunnel!)
    pushTri(
      [0, 0, -halfD],
      [ix1, iy1, -halfD],
      [ix0, iy0, -halfD],
      [0.5, 0.5],
      toBackUV(ix1, iy1),
      toBackUV(ix0, iy0),
      1.0
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aIsFace', new THREE.Float32BufferAttribute(isFaceFlags, 1));
  geo.computeBoundingSphere();
  return geo;
}

function createHexJewelShader(
  atlasTex: THREE.Texture,
  opacity = 1.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlasTex },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
      uAumPulse: { value: 0 },
    },
    vertexShader: `
      attribute float aIsFace;
      attribute float aAtlasSlot;
      attribute vec3 aTileColor;
      attribute float aGlow;

      varying vec2 vAtlasUv;
      varying vec3 vColor;
      varying float vGlow;
      varying float vIsFace;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vColor = aTileColor;
        vGlow = aGlow;
        vIsFace = aIsFace;

        float cols = ${ATLAS_COLS.toFixed(1)};
        float rows = ${ATLAS_ROWS.toFixed(1)};
        float col = mod(aAtlasSlot, cols);
        float row = floor(aAtlasSlot / cols);
        // CanvasTexture flipY = true: row 0 is at top (v in [1 - 1/rows, 1])
        vec2 cellOrigin = vec2(col / cols, 1.0 - (row + 1.0) / rows);
        vec2 cellSize = vec2(1.0 / cols, 1.0 / rows);
        vAtlasUv = cellOrigin + uv * cellSize;

        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        mat3 normalMat = mat3(modelMatrix) * mat3(instanceMatrix);
        vWorldNormal = normalize(normalMat * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uAtlas;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uAumPulse;

      varying vec2 vAtlasUv;
      varying vec3 vColor;
      varying float vGlow;
      varying float vIsFace;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        // Handle inner-tunnel viewing cleanly
        if (!gl_FrontFacing) N = -N;

        vec3 keyDir = normalize(vec3(0.45, 0.85, 0.65));
        vec3 fillDir = normalize(vec3(-0.6, -0.35, 0.55));
        float keyDiff = max(dot(N, keyDir), 0.0);
        float fillDiff = max(dot(N, fillDir), 0.0);
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 2.4);

        vec3 halfVec = normalize(keyDir + V);
        float spec = pow(max(dot(N, halfVec), 0.0), 28.0);

        vec4 tex = texture2D(uAtlas, vAtlasUv);

        // Luminous jewel tinting: face shows texture & label, bevel rim shows glossy gold/crystal edge
        vec3 baseTint = mix(vColor * 0.72, vColor * tex.rgb, vIsFace);
        // Preserve crisp dark outline & bright white letters from the atlas!
        float texLuma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        float isOutline = vIsFace * smoothstep(0.28, 0.10, texLuma);
        float isTextWhite = vIsFace * smoothstep(0.95, 0.995, texLuma);

        vec3 lit = baseTint * (0.48 + 0.55 * keyDiff + 0.24 * fillDiff);
        lit += vColor * (0.28 + 0.25 * fresnel);
        lit += vec3(1.0, 0.98, 0.92) * spec * (0.35 + 0.25 * (1.0 - vIsFace));

        // Active musical pulse & AUM cathedral shimmer
        float totalGlow = vGlow + uAumPulse * 0.55;
        vec3 glowCol = mix(vColor, vec3(1.0, 0.98, 0.92), 0.45);
        lit += glowCol * totalGlow * 0.92;

        // Re-assert crisp legibility of note labels even while glowing
        lit = mix(lit, vec3(0.06, 0.06, 0.14), isOutline * 0.85);
        lit = mix(lit, vec3(1.0), isTextWhite * 0.85);

        gl_FragColor = vec4(lit, uOpacity);
      }
    `,
    transparent: opacity < 0.999,
    depthWrite: opacity >= 0.999,
    side: THREE.DoubleSide,
  });
}

/**
 * Coordinates the 3D Musical Torus ribbons, the translucent crystal torus body,
 * the full 6-pointed Star filler lattice, the glowing D-Ab Mirror line,
 * and the Pole-to-Pole morphing harmonic strings.
 */
export class HexTorusMesh {
  public readonly group = new THREE.Group();

  public readonly ribbonTiles: TorusRibbonTile[];
  public readonly fullStarLattice: StarLattice;

  public readonly ribbonMesh: THREE.InstancedMesh;
  public readonly starFillerMesh: THREE.InstancedMesh;

  private readonly ribbonMaterial: THREE.ShaderMaterial;
  private readonly fillerMaterial: THREE.ShaderMaterial;
  private readonly atlas: HexLabelAtlas;

  private readonly ribbonGlows: Float32Array;
  private readonly ribbonBounce: Float32Array;
  private readonly ribbonVel: Float32Array;
  private readonly ribbonWorldPos: THREE.Vector3[];
  private readonly ribbonWorldNorm: THREE.Vector3[];

  private readonly fillerCells: StarHexCell[];
  private readonly starIdToFillerIdx = new Map<number, number>();
  private readonly starIdToRibbonIdx = new Map<number, number>();
  private readonly fillerGlows: Float32Array;
  private readonly fillerBounce: Float32Array;
  private readonly fillerVel: Float32Array;

  private readonly torusShellGroup = new THREE.Group();
  private readonly shellGlassMat: THREE.MeshPhysicalMaterial;
  private readonly shellWireMat: THREE.MeshBasicMaterial;
  private readonly neonTracksGroup = new THREE.Group();
  private readonly neonTrackMat: THREE.MeshBasicMaterial;
  private readonly mirrorLineMat: THREE.LineBasicMaterial;
  private readonly mirrorLine: THREE.Line;
  private readonly poleStringsGroup = new THREE.Group();
  private readonly poleStringMats: THREE.LineBasicMaterial[] = [];

  private morph = 1.0;
  private compactStar = true; // default 6 rings in Star mode so kid fingers have giant tiles!
  private mirrorVisible = false;
  private aumBoost = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly pose = {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    scale: 1,
  };

  constructor(initialLabelMode: NoteLabelMode = 'none') {
    this.ribbonTiles = generateTorusRibbons();
    this.fullStarLattice = generateStarLattice(12);
    this.atlas = new HexLabelAtlas(initialLabelMode);

    // 1. Playable 288 Ribbon Hero Tiles (12 closed 24-step scale circles!)
    const ribbonGeo = createHexJewelGeometry(0.185, 0.085);
    const ribbonSlots = new Float32Array(this.ribbonTiles.length);
    const ribbonColors = new Float32Array(this.ribbonTiles.length * 3);
    this.ribbonGlows = new Float32Array(this.ribbonTiles.length);
    this.ribbonBounce = new Float32Array(this.ribbonTiles.length);
    this.ribbonVel = new Float32Array(this.ribbonTiles.length);
    this.ribbonWorldPos = [];
    this.ribbonWorldNorm = [];

    const tmpColor = new THREE.Color();
    this.ribbonTiles.forEach((tile, idx) => {
      ribbonSlots[idx] = getAtlasSlot(tile.pitch, tile.side !== 'left');
      tmpColor.set(MOTHER_RAYS[tile.displayRayIndex].colorHex);
      ribbonColors[idx * 3] = tmpColor.r;
      ribbonColors[idx * 3 + 1] = tmpColor.g;
      ribbonColors[idx * 3 + 2] = tmpColor.b;
      this.ribbonWorldPos.push(new THREE.Vector3());
      this.ribbonWorldNorm.push(new THREE.Vector3(0, 1, 0));
    });

    ribbonGeo.setAttribute('aAtlasSlot', new THREE.InstancedBufferAttribute(ribbonSlots, 1));
    ribbonGeo.setAttribute('aTileColor', new THREE.InstancedBufferAttribute(ribbonColors, 3));
    ribbonGeo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(this.ribbonGlows, 1));

    this.ribbonMaterial = createHexJewelShader(this.atlas.texture, 1.0);
    this.ribbonMesh = new THREE.InstancedMesh(
      ribbonGeo,
      this.ribbonMaterial,
      this.ribbonTiles.length
    );
    this.ribbonMesh.frustumCulled = false;
    this.group.add(this.ribbonMesh);

    // Map top-star ray cell IDs to ribbon indices so chord highlights work across both meshes!
    for (let m = 0; m < 12; m++) {
      this.fullStarLattice.rayCellIds[m].forEach((starId, ringIdx) => {
        const step = ringIdx + 1; // 1..12
        const ribbonIdx = m * 24 + step;
        this.starIdToRibbonIdx.set(starId, ribbonIdx);
      });
    }

    // 2. Full 6-Pointed Star Filler Hexagons (all non-ray cells for authentic Star + Mirror play!)
    this.fillerCells = this.fullStarLattice.cells.filter((c) => c.rayIndex === null);
    const fillerGeo = createHexJewelGeometry(0.145, 0.045);
    const fillerSlots = new Float32Array(this.fillerCells.length);
    const fillerColors = new Float32Array(this.fillerCells.length * 3);
    this.fillerGlows = new Float32Array(this.fillerCells.length);
    this.fillerBounce = new Float32Array(this.fillerCells.length);
    this.fillerVel = new Float32Array(this.fillerCells.length);

    const warmLeft = new THREE.Color('#6a5534');
    const coolRight = new THREE.Color('#344c78');

    this.fillerCells.forEach((cell, idx) => {
      this.starIdToFillerIdx.set(cell.id, idx);
      fillerSlots[idx] = getAtlasSlot(cell.pitch, cell.side !== 'left');
      const rayTint = new THREE.Color(MOTHER_RAYS[cell.sectorIndex].colorHex);
      const sideBase = cell.side === 'left' ? warmLeft : coolRight;
      tmpColor.copy(sideBase).lerp(rayTint, 0.22);
      fillerColors[idx * 3] = tmpColor.r;
      fillerColors[idx * 3 + 1] = tmpColor.g;
      fillerColors[idx * 3 + 2] = tmpColor.b;
    });

    fillerGeo.setAttribute('aAtlasSlot', new THREE.InstancedBufferAttribute(fillerSlots, 1));
    fillerGeo.setAttribute('aTileColor', new THREE.InstancedBufferAttribute(fillerColors, 3));
    fillerGeo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(this.fillerGlows, 1));

    this.fillerMaterial = createHexJewelShader(this.atlas.texture, 0.92);
    this.starFillerMesh = new THREE.InstancedMesh(
      fillerGeo,
      this.fillerMaterial,
      this.fillerCells.length
    );
    this.starFillerMesh.frustumCulled = false;
    this.group.add(this.starFillerMesh);

    // 3. Translucent Crystal Torus Body (gives luscious donut volume from outside AND inside!)
    const shellGeo = new THREE.TorusGeometry(TORUS_MAJOR_R, TORUS_MINOR_R - 0.06, 24, 48);
    // Align TorusGeometry (which defaults to XY plane) into XZ plane matching our math
    shellGeo.rotateX(Math.PI / 2);

    this.shellGlassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#191a3a'),
      emissive: new THREE.Color('#121030'),
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.15,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shellMesh = new THREE.Mesh(shellGeo, this.shellGlassMat);
    shellMesh.renderOrder = -2;
    this.torusShellGroup.add(shellMesh);

    const wireGeo = new THREE.TorusGeometry(TORUS_MAJOR_R, TORUS_MINOR_R - 0.03, 18, 36);
    wireGeo.rotateX(Math.PI / 2);
    this.shellWireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#6b76c8'),
      wireframe: true,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const wireMesh = new THREE.Mesh(wireGeo, this.shellWireMat);
    wireMesh.renderOrder = -1;
    this.torusShellGroup.add(wireMesh);
    this.group.add(this.torusShellGroup);

    // 3b. 12 Luminous Neon Scale Tracks threading through every closed meridian circle!
    this.neonTrackMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.buildNeonTracks();
    this.group.add(this.neonTracksGroup);

    // 4. Glowing D - Ab Vertical Mirror Line (visible in Star mode & when Mirror active)
    const mirrorPts = [new THREE.Vector3(0, -3.55, 0.08), new THREE.Vector3(0, 3.55, 0.08)];
    const mirrorGeo = new THREE.BufferGeometry().setFromPoints(mirrorPts);
    this.mirrorLineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#ffe599'),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
    });
    this.mirrorLine = new THREE.Line(mirrorGeo, this.mirrorLineMat);
    this.group.add(this.mirrorLine);

    // 5. Pole-to-Pole luminous harmonic strings (recreate "POLE TO POLE" mid-morph!)
    this.buildPoleStrings();
    this.group.add(this.poleStringsGroup);

    this.rebuildStaticTransforms(1.0);
  }

  private buildNeonTracks(): void {
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const cTop = new THREE.Color();
    const cBot = new THREE.Color();
    const cMixed = new THREE.Color();

    for (let m = 0; m < 12; m++) {
      const theta = (m / 12) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s < 24; s++) {
        const phi = Math.PI - (s / 24) * Math.PI * 2;
        evaluateTorusPoint(theta, phi, p, n, -0.02);
        pts.push(p.clone());
      }

      const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
      const tubularSegments = 72;
      const radialSegments = 6;
      const tubeGeo = new THREE.TubeGeometry(curve, tubularSegments, 0.036, radialSegments, true);

      // Smooth per-vertex color matching top/bottom polarity flip (Gold Fifths <-> Blue Fourths!)
      cTop.set(MOTHER_RAYS[m].colorHex);
      cBot.set(MOTHER_RAYS[MOTHER_RAYS[m].oppositeRayIndex].colorHex);

      const posAttr = tubeGeo.getAttribute('position');
      const colors = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        const y = posAttr.getY(i);
        // Top half (y >= 0) uses top pole color; bottom half (y < 0) blends smoothly to opposite pole
        const blend = THREE.MathUtils.clamp((-y / TORUS_MINOR_R) * 0.5 + 0.5, 0, 1);
        const smooth = blend * blend * (3 - 2 * blend);
        cMixed.copy(cTop).lerp(cBot, smooth);
        colors[i * 3] = cMixed.r;
        colors[i * 3 + 1] = cMixed.g;
        colors[i * 3 + 2] = cMixed.b;
      }
      tubeGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mesh = new THREE.Mesh(tubeGeo, this.neonTrackMat);
      mesh.renderOrder = -1;
      this.neonTracksGroup.add(mesh);
    }
  }

  private buildPoleStrings(): void {
    // Stretch glowing golden (fifths, ray 7) and sapphire (fourths, ray 5) strings
    // connecting matching notes between top pole and opposite bottom pole during mid-morph
    const pairs: { ray: number; color: string }[] = [
      { ray: 7, color: '#ffd166' },
      { ray: 5, color: '#54a6ff' },
      { ray: 4, color: '#ff6b8b' },
      { ray: 2, color: '#3be382' },
    ];

    for (const { ray, color } of pairs) {
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      this.poleStringMats.push(mat);

      const theta = (ray / 12) * Math.PI * 2;
      const oppRay = MOTHER_RAYS[ray].oppositeRayIndex;
      const oppTheta = (oppRay / 12) * Math.PI * 2;

      for (let k = 2; k <= 10; k += 2) {
        const rTop = k * (ray % 2 === 1 ? 3.0 : Math.sqrt(3)) * STAR_WORLD_SCALE * 1.1;
        const rBot = (12 - k) * (oppRay % 2 === 1 ? 3.0 : Math.sqrt(3)) * STAR_WORLD_SCALE * 1.1;

        const p0 = new THREE.Vector3(Math.sin(theta) * (0.45 + rTop), 0.95, -Math.cos(theta) * (0.45 + rTop));
        const p2 = new THREE.Vector3(
          Math.sin(oppTheta) * (0.45 + rBot),
          -0.95,
          -Math.cos(oppTheta) * (0.45 + rBot)
        );
        const pMid = p0.clone().lerp(p2, 0.5).multiplyScalar(0.55);

        const curve = new THREE.QuadraticBezierCurve3(p0, pMid, p2);
        const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(20));
        const line = new THREE.Line(geo, mat);
        this.poleStringsGroup.add(line);
      }
    }
  }

  public setLabelMode(mode: NoteLabelMode): void {
    this.atlas.render(mode);
  }

  public setCompactStar(compact: boolean): void {
    this.compactStar = compact;
    this.rebuildStaticTransforms(this.morph);
  }

  public setMirrorVisible(visible: boolean): void {
    this.mirrorVisible = visible;
  }

  public setMorph(morph: number): void {
    this.morph = Math.max(0, Math.min(1, morph));
  }

  public getMorph(): number {
    return this.morph;
  }

  public setAumPulse(amount: number): void {
    this.aumBoost = amount;
    this.ribbonMaterial.uniforms.uAumPulse.value = amount;
    this.fillerMaterial.uniforms.uAumPulse.value = amount;
  }

  public setThemeColors(shellHex: string, emissiveHex: string, wireHex: string): void {
    this.shellGlassMat.color.set(shellHex);
    this.shellGlassMat.emissive.set(emissiveHex);
    this.shellWireMat.color.set(wireHex);
  }

  public getStarCellWorldPosition(
    starCellId: number,
    out = new THREE.Vector3()
  ): THREE.Vector3 | null {
    const rIdx = this.starIdToRibbonIdx.get(starCellId);
    if (rIdx !== undefined) {
      return this.getRibbonWorldPosition(rIdx, out);
    }
    const fIdx = this.starIdToFillerIdx.get(starCellId);
    if (fIdx !== undefined) {
      const mat = new THREE.Matrix4();
      this.starFillerMesh.getMatrixAt(fIdx, mat);
      return out.setFromMatrixPosition(mat).applyMatrix4(this.group.matrixWorld);
    }
    return null;
  }

  /**
   * Triggers a juicy spring bounce + luminous glow on a ribbon tile and
   * optionally launches a gentle wave ripple around its circular scale!
   */
  public triggerRibbonTile(index: number, strength = 1.15, withRipple = true): void {
    if (index < 0 || index >= this.ribbonTiles.length) return;
    this.ribbonGlows[index] = Math.min(1.8, Math.max(this.ribbonGlows[index], strength));
    this.ribbonVel[index] = Math.max(this.ribbonVel[index], 3.4 * strength);

    if (withRipple) {
      const tile = this.ribbonTiles[index];
      const base = tile.rayIndex * 24;
      for (const offset of [-2, -1, 1, 2]) {
        const neighborStep = (tile.meridianStep + offset + 24) % 24;
        const nIdx = base + neighborStep;
        const falloff = Math.abs(offset) === 1 ? 0.52 : 0.24;
        this.ribbonGlows[nIdx] = Math.max(this.ribbonGlows[nIdx], strength * falloff);
        this.ribbonVel[nIdx] = Math.max(this.ribbonVel[nIdx], 1.4 * falloff);
      }
    }
  }

  public triggerFillerCell(fillerIndex: number, strength = 1.25): void {
    if (fillerIndex < 0 || fillerIndex >= this.fillerCells.length) return;
    this.fillerGlows[fillerIndex] = Math.min(
      1.8,
      Math.max(this.fillerGlows[fillerIndex], strength)
    );
    this.fillerVel[fillerIndex] = Math.max(this.fillerVel[fillerIndex], 3.0 * strength);
  }

  public triggerStarCellById(starCellId: number, strength = 1.25): void {
    const rIdx = this.starIdToRibbonIdx.get(starCellId);
    if (rIdx !== undefined) {
      this.triggerRibbonTile(rIdx, strength, false);
      return;
    }
    const fIdx = this.starIdToFillerIdx.get(starCellId);
    if (fIdx !== undefined) {
      this.triggerFillerCell(fIdx, strength);
    }
  }

  public getRibbonWorldPosition(index: number, out = new THREE.Vector3()): THREE.Vector3 {
    const local = this.ribbonWorldPos[index];
    if (!local) return out.set(0, 0, 0);
    return out.copy(local).applyMatrix4(this.group.matrixWorld);
  }

  public getRibbonWorldNormal(index: number, out = new THREE.Vector3()): THREE.Vector3 {
    const local = this.ribbonWorldNorm[index];
    if (!local) return out.set(0, 1, 0);
    return out
      .copy(local)
      .transformDirection(this.group.matrixWorld)
      .normalize();
  }

  public getTileHitInfo(
    kind: 'ribbon' | 'starFiller',
    index: number
  ): ActiveTileHit | null {
    if (kind === 'ribbon') {
      const tile = this.ribbonTiles[index];
      if (!tile) return null;

      // Also check if in Star mode this ray tile owns an exact 3-hex chord triangle!
      let chordMemberStarIds: number[] | null = null;
      if (tile.meridianStep >= 1 && tile.meridianStep <= 11) {
        const starId = this.fullStarLattice.rayCellIds[tile.rayIndex][tile.meridianStep - 1];
        const starCell = this.fullStarLattice.cells[starId];
        if (starCell?.chord) {
          chordMemberStarIds = starCell.chord.memberIds;
        }
      }

      return {
        kind: 'ribbon',
        index,
        worldPosition: this.getRibbonWorldPosition(index),
        worldNormal: this.getRibbonWorldNormal(index),
        pitch: tile.pitch,
        midi: tile.midi,
        colorHex: MOTHER_RAYS[tile.displayRayIndex].colorHex,
        rayIndex: tile.rayIndex,
        mirrorIndex: tile.mirrorTileId,
        chordMidiNotes: tile.chord?.midiNotes ?? null,
        chordMemberStarIds,
        chordLabel: tile.chord?.label ?? null,
      };
    } else {
      const cell = this.fillerCells[index];
      if (!cell) return null;
      const instMat = new THREE.Matrix4();
      this.starFillerMesh.getMatrixAt(index, instMat);
      const worldPosition = new THREE.Vector3()
        .setFromMatrixPosition(instMat)
        .applyMatrix4(this.group.matrixWorld);
      const localQuat = new THREE.Quaternion().setFromRotationMatrix(instMat);
      const worldNormal = new THREE.Vector3(0, 0, 1)
        .applyQuaternion(localQuat)
        .transformDirection(this.group.matrixWorld)
        .normalize();

      const mirrorFiller = this.starIdToFillerIdx.get(cell.mirrorId) ?? index;
      return {
        kind: 'starFiller',
        index,
        worldPosition,
        worldNormal,
        pitch: cell.pitch,
        midi: cell.midi,
        colorHex: MOTHER_RAYS[cell.sectorIndex].colorHex,
        rayIndex: null,
        mirrorIndex: mirrorFiller,
        chordMidiNotes: null,
        chordMemberStarIds: null,
        chordLabel: null,
      };
    }
  }

  public getTorusSurfacePointForFirefly(
    rayIndex: number,
    continuousStep: number,
    outPos: THREE.Vector3,
    outNormal: THREE.Vector3
  ): void {
    const theta = (rayIndex / 12) * Math.PI * 2;
    const phi = Math.PI - (continuousStep / 24) * Math.PI * 2;
    evaluateTorusPoint(theta, phi, outPos, outNormal, 0.24);
    outPos.applyMatrix4(this.group.matrixWorld);
    outNormal.transformDirection(this.group.matrixWorld).normalize();
  }

  private rebuildStaticTransforms(morph: number): void {
    this.update(0.016, 0, morph);
  }

  public update(dt: number, elapsed: number, morphOverride?: number): void {
    if (morphOverride !== undefined) this.morph = morphOverride;
    const m = this.morph;

    this.ribbonMaterial.uniforms.uTime.value = elapsed;
    this.fillerMaterial.uniforms.uTime.value = elapsed;

    const starScaleBoost = this.compactStar && m < 0.25 ? THREE.MathUtils.lerp(1.82, 1.0, m / 0.25) : 1.0;
    const maxVisibleStarRing = this.compactStar ? 6 : 12;

    // 1. Update 288 Ribbon Tiles (spring physics + morph pose)
    const springK = 68;
    const springDamp = 9.5;
    const zAxis = new THREE.Vector3(0, 0, 1);

    for (let i = 0; i < this.ribbonTiles.length; i++) {
      // Spring bounce decay
      const acc = -springK * this.ribbonBounce[i] - springDamp * this.ribbonVel[i];
      this.ribbonVel[i] += acc * dt;
      this.ribbonBounce[i] += this.ribbonVel[i] * dt;
      if (Math.abs(this.ribbonBounce[i]) < 0.0005 && Math.abs(this.ribbonVel[i]) < 0.001) {
        this.ribbonBounce[i] = 0;
        this.ribbonVel[i] = 0;
      }

      // Smooth glow decay + subtle gentle breathing shimmer
      this.ribbonGlows[i] = Math.max(0, this.ribbonGlows[i] - dt * 1.45);

      const tile = this.ribbonTiles[i];
      const elevation = Math.max(-0.08, Math.min(0.42, this.ribbonBounce[i] * 0.22));
      computeRibbonTileMorphPose(tile, m, this.pose, elevation);

      let s = this.pose.scale;

      // In compact Star mode (6 rings), enlarge inner 6 rings cleanly & hide outer 7..12 while flat
      if (this.compactStar && m < 0.28) {
        const ring = tile.meridianStep <= 12 ? tile.meridianStep : 24 - tile.meridianStep;
        if (ring > maxVisibleStarRing) {
          s *= Math.max(0, (m - 0.08) / 0.2);
        } else {
          this.pose.position.multiplyScalar(starScaleBoost);
          s *= starScaleBoost * 0.92;
        }
      }

      const popScale = 1 + Math.max(0, this.ribbonBounce[i]) * 0.16;
      this.dummy.position.copy(this.pose.position);
      this.dummy.quaternion.copy(this.pose.quaternion);
      this.dummy.scale.setScalar(Math.max(0.0001, s * popScale));
      this.dummy.updateMatrix();
      this.ribbonMesh.setMatrixAt(i, this.dummy.matrix);

      this.ribbonWorldPos[i].copy(this.pose.position);
      this.ribbonWorldNorm[i].copy(zAxis).applyQuaternion(this.pose.quaternion).normalize();
    }

    this.ribbonMesh.instanceMatrix.needsUpdate = true;
    (this.ribbonMesh.geometry.getAttribute('aGlow') as THREE.BufferAttribute).needsUpdate = true;

    // 2. Update Star Filler Hexagons (visible when morph < 0.62)
    const fillerFade = Math.max(0, 1 - Math.max(0, (m - 0.14) / 0.42));
    this.starFillerMesh.visible = fillerFade > 0.01;
    this.fillerMaterial.uniforms.uOpacity.value = 0.9 * fillerFade;

    if (this.starFillerMesh.visible) {
      const tiltAngle = Math.min(1, m / 0.48) * (-Math.PI * 0.5);
      const qTilt = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(1, 0, 0),
        tiltAngle
      );

      for (let i = 0; i < this.fillerCells.length; i++) {
        const cell = this.fillerCells[i];

        const acc = -springK * this.fillerBounce[i] - springDamp * this.fillerVel[i];
        this.fillerVel[i] += acc * dt;
        this.fillerBounce[i] += this.fillerVel[i] * dt;
        this.fillerGlows[i] = Math.max(0, this.fillerGlows[i] - dt * 1.45);

        if (this.compactStar && cell.ring > maxVisibleStarRing) {
          this.dummy.scale.setScalar(0.0001);
          this.dummy.position.set(0, 0, -99);
          this.dummy.updateMatrix();
          this.starFillerMesh.setMatrixAt(i, this.dummy.matrix);
          continue;
        }

        const sc = STAR_WORLD_SCALE * starScaleBoost;
        const lift = Math.max(0, this.fillerBounce[i]) * 0.25;
        this.dummy.position
          .set(cell.x * sc, cell.y * sc, -0.02 + lift)
          .applyQuaternion(qTilt);
        this.dummy.quaternion.copy(qTilt);
        const tileS = 0.96 * starScaleBoost * fillerFade * (1 + Math.max(0, this.fillerBounce[i]) * 0.14);
        this.dummy.scale.setScalar(Math.max(0.0001, tileS));
        this.dummy.updateMatrix();
        this.starFillerMesh.setMatrixAt(i, this.dummy.matrix);
      }

      this.starFillerMesh.instanceMatrix.needsUpdate = true;
      (
        this.starFillerMesh.geometry.getAttribute('aGlow') as THREE.BufferAttribute
      ).needsUpdate = true;
    }

    // 3. Crystal Torus Shell & 12 Neon Energy Tracks (fade in cleanly as torus closes!)
    const shellFade = Math.max(0, Math.min(1, (m - 0.52) / 0.42));
    this.torusShellGroup.visible = shellFade > 0.01;
    this.shellGlassMat.opacity = 0.34 * shellFade;
    this.shellWireMat.opacity = 0.13 * shellFade;

    this.neonTracksGroup.visible = shellFade > 0.01;
    this.neonTrackMat.opacity =
      shellFade * (0.48 + 0.08 * Math.sin(elapsed * 2.4) + this.aumBoost * 0.38);

    // 4. Mirror Axis Line (glows warmly in Star mode, extra bright when Mirror mode is ON)
    const mirrorBase = (1 - Math.min(1, m * 2.2)) * (this.mirrorVisible ? 0.92 : 0.28);
    this.mirrorLine.visible = mirrorBase > 0.02;
    this.mirrorLineMat.opacity = mirrorBase * (0.85 + 0.15 * Math.sin(elapsed * 3.2));

    // 5. Pole-to-Pole luminous strings (peak around morph = 0.50!)
    const stringBell = Math.sin(Math.max(0, Math.min(1, (m - 0.22) / 0.64)) * Math.PI);
    this.poleStringsGroup.visible = stringBell > 0.02;
    for (const mat of this.poleStringMats) {
      mat.opacity = stringBell * 0.68;
    }
  }

  public dispose(): void {
    this.ribbonMesh.geometry.dispose();
    this.ribbonMaterial.dispose();
    this.starFillerMesh.geometry.dispose();
    this.fillerMaterial.dispose();
    this.shellGlassMat.dispose();
    this.shellWireMat.dispose();
    this.neonTracksGroup.children.forEach((child) => {
      if (child instanceof THREE.Mesh) child.geometry.dispose();
    });
    this.neonTrackMat.dispose();
    this.mirrorLineMat.dispose();
    this.poleStringMats.forEach((m) => m.dispose());
    this.atlas.dispose();
  }
}
