import * as THREE from 'three';
import { TimelineState } from '../animation/Timeline';
import { WindField, WindSample } from '../animation/WindField';
import { GrowthController, GrowthState } from '../animation/GrowthController';
import { createSeededRandom, range, smoothstep } from '../utils/seededRandom';
import { QualityProfile } from '../utils/performance';
import { getTerrainHeight } from '../environment/Terrain';
import { createSharedDandelionResources, SharedDandelionResources } from './FlowerGeometry';
import { AttachedSeedSlot, DandelionEntity } from './DandelionEntity';
import { SeedSystem } from './SeedSystem';

const HERO_PETAL_VERT = /* glsl */ `
attribute vec3 aOffset;
attribute vec4 aPetalParams; // x: yaw, y: ringTilt, z: roll, w: scale

uniform float uPetalOpen;
uniform float uTime;
uniform float uFlowerSize;

varying vec2 vUv;
varying vec3 vNormalWorld;
varying float vFogDepth;

void main() {
  vUv = uv;
  float yaw = aPetalParams.x;
  float ringTilt = aPetalParams.y;
  float roll = aPetalParams.z;
  float pScale = aPetalParams.w * uFlowerSize;

  // Gentle organic flutter on petal tips
  float flutter = sin(uTime * 1.9 + yaw * 3.0) * 0.025 * uv.y;
  float tilt = 0.08 + ringTilt * uPetalOpen + flutter;

  vec3 pos = position * pScale;

  // Roll around Z
  float cr = cos(roll);
  float sr = sin(roll);
  pos = vec3(pos.x * cr - pos.y * sr, pos.x * sr + pos.y * cr, pos.z);

  // Tilt radially outward around X
  float ct = cos(tilt);
  float st = sin(tilt);
  pos = vec3(pos.x, pos.y * ct - pos.z * st, pos.y * st + pos.z * ct);

  // Rotate around Y by petal yaw
  float cy = cos(yaw);
  float sy = sin(yaw);
  pos = vec3(pos.x * cy + pos.z * sy, pos.y, -pos.x * sy + pos.z * cy);

  pos += aOffset * uFlowerSize;

  // Approximate upward-and-outward petal normal for soft botanical shading
  vec3 nLocal = normalize(vec3(0.0, 0.3, 1.0));
  nLocal = vec3(nLocal.x, nLocal.y * ct - nLocal.z * st, nLocal.y * st + nLocal.z * ct);
  nLocal = vec3(nLocal.x * cy + nLocal.z * sy, nLocal.y, -nLocal.x * sy + nLocal.z * cy);
  vNormalWorld = normalize(mat3(modelMatrix) * nLocal);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const HERO_PETAL_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uTint;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uAmbient;
uniform float uOpacity;
uniform float uNightFactor;

varying vec2 vUv;
varying vec3 vNormalWorld;
varying float vFogDepth;

void main() {
  if (uOpacity <= 0.02) discard;
  vec3 tex = texture2D(uMap, vUv).rgb * uTint;

  // Soft two-sided botanical wrap + warm translucent dandelion glow
  float ndl = abs(dot(normalize(vNormalWorld), normalize(uSunDir)));
  float wrap = 0.55 + 0.45 * ndl;
  vec3 emissiveGlow = tex * mix(0.36, 0.04, uNightFactor);
  vec3 lit = tex * (uAmbient * 0.65 + uSunColor * wrap * 0.62) + emissiveGlow;

  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  lit = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(lit, uOpacity);
}
`;

export class DandelionSystem {
  public readonly group = new THREE.Group();
  public readonly resources: SharedDandelionResources;
  public readonly entities: DandelionEntity[] = [];
  public readonly seedSystem: SeedSystem;

  private readonly stemMaterial: THREE.MeshStandardMaterial;
  private readonly leafMaterial: THREE.MeshStandardMaterial;
  private readonly receptacleMaterial: THREE.MeshStandardMaterial;
  private readonly seedCoreMaterial: THREE.MeshStandardMaterial;
  private readonly filamentLineMaterial: THREE.LineBasicMaterial;

  // Single-draw-call Points buffer for ALL attached hero seeds
  private readonly attachedSeedsPoints: THREE.Points;
  private readonly attachedSeedsGeo: THREE.BufferGeometry;
  private readonly attachedSeedsMat: THREE.ShaderMaterial;
  private readonly attachedSeedPositions: Float32Array;
  private readonly attachedSeedSizes: Float32Array;
  private readonly attachedSeedAlphas: Float32Array;
  private totalAttachedSeeds = 0;

  // Instanced LOD arrays
  private readonly midEntities: DandelionEntity[] = [];
  private readonly farEntities: DandelionEntity[] = [];
  private readonly midStemMesh: THREE.InstancedMesh;
  private readonly midBloomMesh: THREE.InstancedMesh;
  private readonly midPappusMesh: THREE.InstancedMesh;
  private readonly farBloomMesh: THREE.InstancedMesh;
  private readonly farPappusMesh: THREE.InstancedMesh;
  private readonly midBloomMat: THREE.MeshStandardMaterial;
  private readonly instancedPappusMat: THREE.MeshBasicMaterial;

  // Pre-allocated scratch colors & vectors (zero per-frame GC)
  private readonly colStemDay = new THREE.Color('#78a348');
  private readonly colStemNight = new THREE.Color('#273d2c');
  private readonly colLeafDay = new THREE.Color('#47752c');
  private readonly colLeafNight = new THREE.Color('#1d3324');
  private readonly colRecepDay = new THREE.Color('#5a8034');
  private readonly colRecepNight = new THREE.Color('#233425');
  private readonly colCoreDay = new THREE.Color('#e0d8c2');
  private readonly colCoreNight = new THREE.Color('#b6c5dc');
  private readonly colCoreEmDay = new THREE.Color('#7c7462');
  private readonly colCoreEmNight = new THREE.Color('#64789c');
  private readonly colWhite = new THREE.Color('#ffffff');
  private readonly colNightBlue = new THREE.Color('#c8ddff');
  private readonly colMoonSun = new THREE.Color('#8bb0ec');

  private readonly tempMatrix = new THREE.Matrix4();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempQuat = new THREE.Quaternion();
  private readonly tempEuler = new THREE.Euler();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempSeedWorld = new THREE.Vector3();
  private readonly tempHeadQuat = new THREE.Quaternion();
  private readonly tempWind: WindSample = { x: 0, z: 0, strength: 0, gust: 0 };
  private readonly tempGrowth: GrowthState = {
    age: 0,
    stage: 'seedling',
    stemGrowth: 0,
    leafGrowth: 0,
    budScale: 0,
    petalOpen: 0,
    petalFade: 0,
    seedHeadScale: 0,
    seedHeadFluff: 0,
    dispersalAmount: 0,
  };
  private readonly spawnOrigins: THREE.Vector3[] = [];
  private readonly zeroScale = new THREE.Vector3(0.0001, 0.0001, 0.0001);
  private readonly tempRayPt = new THREE.Vector3();
  private readonly tempStemMid = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  constructor(quality: QualityProfile) {
    this.resources = createSharedDandelionResources();

    this.stemMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#78a348'),
      emissive: new THREE.Color('#3b591e'),
      emissiveIntensity: 0.42,
      roughness: 0.72,
      metalness: 0.0,
    });
    this.leafMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#47752c'),
      emissive: new THREE.Color('#1d3310'),
      emissiveIntensity: 0.24,
      roughness: 0.68,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.receptacleMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5a8034'),
      emissive: new THREE.Color('#243812'),
      emissiveIntensity: 0.26,
      roughness: 0.74,
      metalness: 0.0,
    });
    this.seedCoreMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e0d8c2'),
      emissive: new THREE.Color('#7c7462'),
      emissiveIntensity: 0.26,
      roughness: 0.88,
      metalness: 0.0,
    });
    this.filamentLineMaterial = new THREE.LineBasicMaterial({
      color: new THREE.Color('#f7f8fc'),
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });

    this.seedSystem = new SeedSystem(quality.floatingSeedMax, this.resources.seedFilamentTexture);
    this.group.add(this.seedSystem.points);

    // Pre-allocate Points buffer for all hero attached seeds (max 36 per hero)
    const maxAttached = quality.heroDandelionCount * 36;
    this.attachedSeedPositions = new Float32Array(maxAttached * 3);
    this.attachedSeedSizes = new Float32Array(maxAttached);
    this.attachedSeedAlphas = new Float32Array(maxAttached);

    this.buildHeroEntities(quality.heroDandelionCount);

    this.attachedSeedsGeo = new THREE.BufferGeometry();
    this.attachedSeedsGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.attachedSeedPositions.subarray(0, this.totalAttachedSeeds * 3), 3)
    );
    this.attachedSeedsGeo.setAttribute(
      'aSize',
      new THREE.BufferAttribute(this.attachedSeedSizes.subarray(0, this.totalAttachedSeeds), 1)
    );
    this.attachedSeedsGeo.setAttribute(
      'aAlpha',
      new THREE.BufferAttribute(this.attachedSeedAlphas.subarray(0, this.totalAttachedSeeds), 1)
    );

    this.attachedSeedsMat = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: this.resources.seedFilamentTexture },
        uTint: { value: new THREE.Color('#ffffff') },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.6, -mv.z);
          gl_PointSize = clamp(aSize * uPixelRatio * (210.0 / dist), 0.0, 90.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexture;
        uniform vec3 uTint;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = gl_PointCoord;
          uv.y = 1.0 - uv.y;
          vec4 tex = texture2D(uTexture, uv);
          if (tex.a < 0.05) discard;
          gl_FragColor = vec4(tex.rgb * uTint, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    });

    this.attachedSeedsPoints = new THREE.Points(this.attachedSeedsGeo, this.attachedSeedsMat);
    this.attachedSeedsPoints.frustumCulled = false;
    this.attachedSeedsPoints.name = 'hero-attached-seeds';
    this.group.add(this.attachedSeedsPoints);

    // Instanced mid-range & far dandelions
    this.midBloomMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: new THREE.Color('#ffffff'),
      emissive: new THREE.Color('#a87200'),
      emissiveIntensity: 0.24,
      roughness: 0.84,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    this.instancedPappusMat = new THREE.MeshBasicMaterial({
      map: this.resources.pappusTexture,
      color: new THREE.Color('#f6f8ff'),
      transparent: true,
      opacity: 0.72,
      alphaTest: 0.04,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.midStemMesh = new THREE.InstancedMesh(this.resources.stemGeometry, this.stemMaterial, quality.midDandelionCount);
    this.midBloomMesh = new THREE.InstancedMesh(this.resources.instancedBloomGeometry, this.midBloomMat, quality.midDandelionCount);
    this.midPappusMesh = new THREE.InstancedMesh(this.resources.crossedPappusGeometry, this.instancedPappusMat, quality.midDandelionCount);

    this.farBloomMesh = new THREE.InstancedMesh(this.resources.instancedBloomGeometry, this.midBloomMat, quality.farDandelionCount);
    this.farPappusMesh = new THREE.InstancedMesh(this.resources.crossedPappusGeometry, this.instancedPappusMat, quality.farDandelionCount);

    this.midStemMesh.frustumCulled = false;
    this.midBloomMesh.frustumCulled = false;
    this.midPappusMesh.frustumCulled = false;
    this.farBloomMesh.frustumCulled = false;
    this.farPappusMesh.frustumCulled = false;

    this.group.add(this.midStemMesh, this.midBloomMesh, this.midPappusMesh);
    this.group.add(this.farBloomMesh, this.farPappusMesh);

    this.buildInstancedEntities(quality.midDandelionCount, 3.8, 19.0, this.midEntities, 3109);
    this.buildInstancedEntities(quality.farDandelionCount, 12.0, 50.0, this.farEntities, 9043);
  }

  private buildHeroEntities(count: number): void {
    const rng = createSeededRandom(2026);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < count; i++) {
      let x = 0;
      let z = 0;
      if (i === 0) {
        x = -0.3;
        z = 3.2;
      } else if (i === 1) {
        x = 0.96;
        z = 3.6;
      } else if (i === 2) {
        x = -1.38;
        z = 2.9;
      } else if (i === 3) {
        x = 0.36;
        z = 2.05;
      } else {
        const ring = range(rng, 2.2, 6.4);
        const angle = range(rng, -Math.PI * 0.45, Math.PI * 0.45) + Math.PI * 0.5;
        x = Math.cos(angle) * ring * 1.48;
        z = 6.2 - Math.sin(angle) * ring * 1.18;
      }
      const y = getTerrainHeight(x, z);

      const entity = new DandelionEntity({
        id: i,
        position: new THREE.Vector3(x, y, z),
        height: i < 3 ? range(rng, 0.78, 1.05) : range(rng, 0.58, 1.1),
        growthRate: range(rng, 0.92, 1.14),
        ageOffset: i === 0 ? 0.14 : range(rng, -0.45, 0.45),
        flowerSize: i < 3 ? range(rng, 1.05, 1.24) : range(rng, 0.85, 1.18),
        windSensitivity: range(rng, 0.75, 1.3),
        stemStiffness: range(rng, 0.65, 1.35),
        swayFrequency: range(rng, 0.82, 1.35),
        phaseOffset: range(rng, 0, Math.PI * 2),
        seedCount: Math.floor(range(rng, 24, 34)),
        seedReleaseProbability: range(rng, 0.45, 0.95),
        interactionRadius: range(rng, 0.75, 1.25),
        yaw: range(rng, 0, Math.PI * 2),
        leafCount: Math.floor(range(rng, 5, 7)),
        leanAngle: range(rng, -0.09, 0.09),
      });

      const root = new THREE.Group();
      root.position.copy(entity.params.position);
      root.rotation.y = entity.params.yaw;

      const leafGroup = new THREE.Group();
      for (let l = 0; l < entity.params.leafCount; l++) {
        const leaf = new THREE.Mesh(this.resources.leafGeometry, this.leafMaterial);
        const la = (l / entity.params.leafCount) * Math.PI * 2 + range(rng, -0.22, 0.22);
        leaf.rotation.y = la;
        leaf.rotation.x = range(rng, -0.18, 0.18);
        const ls = range(rng, 0.58, 0.95) * entity.params.flowerSize;
        leaf.scale.set(ls, ls, ls);
        leaf.position.y = 0.03;
        leaf.castShadow = i < 6;
        leafGroup.add(leaf);
      }
      root.add(leafGroup);

      const stemPivot = new THREE.Group();
      const stemMesh = new THREE.Mesh(this.resources.stemGeometry, this.stemMaterial);
      stemMesh.scale.set(1, entity.params.height, 1);
      stemPivot.add(stemMesh);

      const headGroup = new THREE.Group();
      headGroup.position.set(0.008, entity.params.height, 0.018);

      const receptacle = new THREE.Mesh(this.resources.receptacleGeometry, this.receptacleMaterial);
      receptacle.position.y = -0.006;
      receptacle.scale.setScalar(entity.params.flowerSize);
      headGroup.add(receptacle);

      // Merged bracts (1 mesh instead of 10)
      const bractsMesh = new THREE.Mesh(this.resources.mergedBractsGeometry, this.receptacleMaterial);
      bractsMesh.scale.setScalar(entity.params.flowerSize);
      headGroup.add(bractsMesh);

      // Single-draw GPU-animated hero bloom (1 mesh instead of 128!)
      const petalShader = new THREE.ShaderMaterial({
        vertexShader: HERO_PETAL_VERT,
        fragmentShader: HERO_PETAL_FRAG,
        uniforms: {
          uMap: { value: this.resources.petalTexture },
          uTint: { value: new THREE.Color('#ffffff').offsetHSL(range(rng, -0.01, 0.01), 0, range(rng, -0.03, 0.03)) },
          uSunColor: { value: new THREE.Color('#fff6e3') },
          uSunDir: { value: new THREE.Vector3(0, 0.6, -1) },
          uFogColor: { value: new THREE.Color('#96c2e8') },
          uFogDensity: { value: 0.006 },
          uAmbient: { value: 0.9 },
          uOpacity: { value: 1.0 },
          uNightFactor: { value: 0.0 },
          uPetalOpen: { value: 0.0 },
          uTime: { value: 0.0 },
          uFlowerSize: { value: entity.params.flowerSize },
        },
        side: THREE.DoubleSide,
        transparent: true,
      });

      const petalMesh = new THREE.Mesh(this.resources.heroBloomGeometry, petalShader);
      headGroup.add(petalMesh);

      // Fibrous 3D white seed head
      const seedHeadGroup = new THREE.Group();
      seedHeadGroup.position.y = 0.084;

      const seedCore = new THREE.Mesh(this.resources.seedCoreGeometry, this.seedCoreMaterial);
      seedCore.scale.setScalar(entity.params.flowerSize);
      seedHeadGroup.add(seedCore);

      const filamentSpokes = new THREE.LineSegments(this.resources.filamentSpokesGeometry, this.filamentLineMaterial);
      filamentSpokes.scale.setScalar(entity.params.flowerSize);
      seedHeadGroup.add(filamentSpokes);

      const pappusMat = new THREE.SpriteMaterial({
        map: this.resources.pappusTexture,
        color: new THREE.Color('#ffffff'),
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const pappusSprite = new THREE.Sprite(pappusMat);
      pappusSprite.scale.setScalar(0.39 * entity.params.flowerSize);
      seedHeadGroup.add(pappusSprite);

      // Register attached seed slots in single shared Points buffer
      const attachedSeeds: AttachedSeedSlot[] = [];
      for (let s = 0; s < entity.params.seedCount; s++) {
        const yNorm = 1 - (s / Math.max(1, entity.params.seedCount - 1)) * 1.72;
        const rAtY = Math.sqrt(Math.max(0, 1 - Math.min(1, yNorm * yNorm)));
        const theta = goldenAngle * s;
        const dir = new THREE.Vector3(Math.cos(theta) * rAtY, yNorm, Math.sin(theta) * rAtY).normalize();

        attachedSeeds.push({
          baseDir: dir,
          threshold: range(rng, 0.14, 0.98),
          pointIndex: this.totalAttachedSeeds++,
        });
      }

      headGroup.add(seedHeadGroup);
      stemPivot.add(headGroup);
      root.add(stemPivot);
      this.group.add(root);

      entity.group = root;
      entity.stemPivot = stemPivot;
      entity.headGroup = headGroup;
      entity.leafGroup = leafGroup;
      entity.petalMesh = petalMesh;
      entity.petalShader = petalShader;
      entity.seedHeadGroup = seedHeadGroup;
      entity.pappusSprite = pappusSprite;
      entity.seedCoreMesh = seedCore;
      entity.pappusMaterial = pappusMat;
      entity.attachedSeeds = attachedSeeds;

      this.entities.push(entity);
    }
  }

  private buildInstancedEntities(
    count: number,
    minR: number,
    maxR: number,
    target: DandelionEntity[],
    seed: number
  ): void {
    const rng = createSeededRandom(seed);
    for (let i = 0; i < count; i++) {
      const r = minR + Math.pow(rng(), 0.72) * (maxR - minR);
      const a = range(rng, -Math.PI * 0.65, Math.PI * 0.65) + Math.PI * 0.5;
      const x = Math.cos(a) * r * 1.25;
      const z = 7.2 - Math.sin(a) * r;
      const y = getTerrainHeight(x, z);

      target.push(
        new DandelionEntity({
          id: 1000 + i,
          position: new THREE.Vector3(x, y, z),
          height: range(rng, 0.55, 1.05),
          growthRate: range(rng, 0.88, 1.18),
          ageOffset: range(rng, -0.55, 0.55),
          flowerSize: range(rng, 0.82, 1.32),
          windSensitivity: range(rng, 0.75, 1.35),
          stemStiffness: range(rng, 0.65, 1.35),
          swayFrequency: range(rng, 0.8, 1.35),
          phaseOffset: range(rng, 0, Math.PI * 2),
          seedCount: 12,
          seedReleaseProbability: range(rng, 0.35, 0.9),
          interactionRadius: 0.9,
          yaw: range(rng, 0, Math.PI * 2),
          leafCount: 4,
          leanAngle: range(rng, -0.1, 0.1),
        })
      );
    }
  }

  public handleTap(
    worldPoint: THREE.Vector3,
    ray: THREE.Ray,
    wind: WindField,
    elapsed: number
  ): 'burst' | 'grow' | 'none' {
    let closest: DandelionEntity | null = null;
    let minScore = Infinity;

    const testEntity = (e: DandelionEntity, maxRadiusScale: number) => {
      const camDist = ray.origin.distanceTo(e.headWorldPosition);
      const hitRadius = (0.42 + camDist * 0.032) * maxRadiusScale;
      const dHead = ray.distanceToPoint(e.headWorldPosition);

      this.tempStemMid.copy(e.params.position).lerp(e.headWorldPosition, 0.55);
      const dStem = ray.distanceToPoint(this.tempStemMid);

      const d = Math.min(dHead, dStem * 1.15);
      if (d < hitRadius && d < minScore) {
        minScore = d;
        closest = e;
      }
    };

    for (let i = 0; i < this.entities.length; i++) testEntity(this.entities[i], 1.15);
    if (!closest) {
      for (let i = 0; i < this.midEntities.length; i++) testEntity(this.midEntities[i], 1.0);
    }

    if (!closest) {
      if (this.spawnOrigins.length > 0) {
        const origin = worldPoint.clone();
        origin.y = Math.max(0.6, origin.y);
        for (let k = 0; k < 6; k++) {
          this.seedSystem.spawn(origin, wind.direction, 0.55, 0.45);
        }
        wind.addGust(0.28);
        return 'burst';
      }
      return 'none';
    }

    const picked: DandelionEntity = closest;
    if (picked.growth.seedHeadScale > 0.35 && elapsed - picked.lastTouchBurst > 0.28) {
      picked.lastTouchBurst = elapsed;
      const burstCount = Math.min(20, Math.max(8, Math.floor(picked.params.seedCount * 0.65)));
      for (let k = 0; k < burstCount; k++) {
        this.seedSystem.spawn(
          picked.headWorldPosition,
          wind.direction,
          0.65 + (k % 3) * 0.22,
          0.35 + (k % 4) * 0.14
        );
      }
      picked.pointerLeanX += wind.direction.x * 0.24;
      picked.pointerLeanZ += wind.direction.y * 0.24;
      wind.addGust(0.32);
      return 'burst';
    }

    picked.localGrowthTarget = Math.min(0.65, picked.localGrowthTarget + 0.34);
    picked.pointerLeanX += wind.direction.x * 0.18 + 0.08;
    picked.pointerLeanZ += wind.direction.y * 0.18 + 0.08;
    return 'grow';
  }

  public update(
    delta: number,
    elapsed: number,
    state: TimelineState,
    wind: WindField,
    pointerWorld: THREE.Vector3,
    pointerVelocity: THREE.Vector3,
    pointerRay: THREE.Ray,
    pointerActive: boolean
  ): void {
    this.spawnOrigins.length = 0;

    const nightT = state.starVisibility;
    this.stemMaterial.color.copy(this.colStemDay).lerp(this.colStemNight, nightT * 0.78);
    this.stemMaterial.emissiveIntensity = 0.42 * (1 - nightT * 0.85);
    this.leafMaterial.color.copy(this.colLeafDay).lerp(this.colLeafNight, nightT * 0.78);
    this.leafMaterial.emissiveIntensity = 0.24 * (1 - nightT * 0.85);
    this.receptacleMaterial.color.copy(this.colRecepDay).lerp(this.colRecepNight, nightT * 0.72);
    this.seedCoreMaterial.color.copy(this.colCoreDay).lerp(this.colCoreNight, nightT * 0.55);
    this.seedCoreMaterial.emissive.copy(this.colCoreEmDay).lerp(this.colCoreEmNight, nightT * 0.7);
    this.filamentLineMaterial.color.copy(this.colWhite).lerp(this.colNightBlue, nightT * 0.45);

    this.attachedSeedsMat.uniforms.uTint.value.copy(this.colWhite).lerp(this.colNightBlue, nightT * 0.45);
    this.midBloomMat.emissiveIntensity = nightT > 0.4 ? 0.03 : 0.22 + (1 - Math.max(0, state.sunDirection.y)) * 0.08;
    this.instancedPappusMat.color
      .copy(this.colWhite)
      .lerp(state.skyGlow, (1 - nightT) * 0.22)
      .lerp(this.colNightBlue, nightT * 0.45);

    // Frame-rate independent exponential smoothing factors
    const boostEase = 1 - Math.exp(-3.6 * delta);
    const swayEase = 1 - Math.exp(-5.4 * delta);
    const leanEase = 1 - Math.exp(-6.2 * delta);
    const activeSunColor = state.sunIntensity > 0.25 ? state.sunColor : this.colMoonSun;
    const activeSunDir = state.sunIntensity > 0.25 ? state.sunDirection : state.moonDirection;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      const p = e.params;

      e.localGrowthBoost += (e.localGrowthTarget - e.localGrowthBoost) * boostEase;
      if (state.progress > 0.72) e.localGrowthTarget *= Math.exp(-0.55 * delta);

      const g = GrowthController.evaluate(state.progress, p.growthRate, p.ageOffset, e.localGrowthBoost, e.growth);

      wind.sample(p.position.x, p.position.z, this.tempWind);
      const flutter = Math.sin(elapsed * 2.4 * p.swayFrequency + p.phaseOffset) * 0.045 * wind.strength;
      const targetSwayX =
        (this.tempWind.z * 0.28 + flutter) * p.windSensitivity / p.stemStiffness + p.leanAngle;
      const targetSwayZ =
        (-this.tempWind.x * 0.28 + flutter * 0.7) * p.windSensitivity / p.stemStiffness;

      e.swayX += (targetSwayX - e.swayX) * swayEase;
      e.swayZ += (targetSwayZ - e.swayZ) * swayEase;

      let targetLeanX = 0;
      let targetLeanZ = 0;
      if (pointerActive) {
        pointerRay.closestPointToPoint(e.headWorldPosition, this.tempRayPt);
        const dx = this.tempRayPt.x - e.headWorldPosition.x;
        const dy = this.tempRayPt.y - e.headWorldPosition.y;
        const dz = this.tempRayPt.z - e.headWorldPosition.z;
        const dist = Math.hypot(dx, dy, dz);
        const maxR = p.interactionRadius * 1.45;
        if (dist < maxR && dist > 0.01) {
          const strength = smoothstep(maxR, 0.0, dist);
          targetLeanX = (dz / dist) * strength * 0.24 + pointerVelocity.z * strength * 0.022;
          targetLeanZ = -(dx / dist) * strength * 0.24 - pointerVelocity.x * strength * 0.022;
        }
      }
      e.pointerLeanX += (targetLeanX - e.pointerLeanX) * leanEase;
      e.pointerLeanZ += (targetLeanZ - e.pointerLeanZ) * leanEase;

      if (e.leafGroup) {
        const ls = Math.max(0.18, g.leafGrowth);
        e.leafGroup.scale.set(ls, 0.35 + ls * 0.65, ls);
      }

      if (e.stemPivot) {
        const sy = Math.max(0.05, g.stemGrowth);
        e.stemPivot.scale.set(1, sy, 1);
        e.stemPivot.rotation.x = e.swayX + e.pointerLeanX;
        e.stemPivot.rotation.z = e.swayZ + e.pointerLeanZ;
      }

      if (e.headGroup) {
        const headScale = Math.max(0.01, g.budScale * 0.45 + Math.max(g.petalFade, g.seedHeadScale) * 0.55);
        e.headGroup.scale.setScalar(headScale);
        e.headGroup.getWorldPosition(e.headWorldPosition);
        e.headGroup.getWorldQuaternion(this.tempHeadQuat);
      }

      if (e.petalMesh && e.petalShader) {
        const visible = g.petalFade > 0.02;
        e.petalMesh.visible = visible;
        if (visible) {
          const u = e.petalShader.uniforms;
          u.uPetalOpen.value = g.petalOpen;
          u.uOpacity.value = g.petalFade;
          u.uTime.value = elapsed;
          u.uNightFactor.value = nightT;
          u.uSunColor.value.copy(activeSunColor);
          u.uSunDir.value.copy(activeSunDir);
          u.uFogColor.value.copy(state.fogColor);
          u.uFogDensity.value = state.fogDensity;
          u.uAmbient.value = Math.max(0.28, state.ambientIntensity);
        }
      }

      if (e.seedHeadGroup && e.pappusSprite && e.pappusMaterial && e.attachedSeeds) {
        const showSeed = g.seedHeadScale > 0.02;
        e.seedHeadGroup.visible = showSeed;
        if (showSeed) {
          const s = 0.22 + 0.78 * g.seedHeadScale;
          e.seedHeadGroup.scale.setScalar(s);

          const remain = Math.max(0.22, 1.0 - g.dispersalAmount * p.seedReleaseProbability * 0.72);
          e.pappusMaterial.opacity = g.seedHeadFluff * (0.45 + 0.42 * remain);
          e.pappusMaterial.color.copy(this.colWhite).lerp(this.colNightBlue, nightT * 0.42);
          e.pappusSprite.scale.setScalar((0.38 + 0.07 * g.seedHeadFluff) * p.flowerSize);

          const detachLevel = g.dispersalAmount * p.seedReleaseProbability;
          const headScale = e.headGroup ? e.headGroup.scale.x : 1;
          const seedOffsetLocal = 0.084 * headScale;
          const radius = 0.14 * p.flowerSize * s * headScale;
          const ptSize = 0.22 * p.flowerSize * s * headScale;

          for (let k = 0; k < e.attachedSeeds.length; k++) {
            const seedSlot: AttachedSeedSlot = e.attachedSeeds[k];
            const idx = seedSlot.pointIndex;
            if (detachLevel > seedSlot.threshold) {
              this.attachedSeedAlphas[idx] = 0;
              this.attachedSeedSizes[idx] = 0;
            } else {
              const breathe = 1.0 + Math.sin(elapsed * 2.2 + k + p.phaseOffset) * 0.04 * wind.strength;
              this.tempSeedWorld
                .copy(seedSlot.baseDir)
                .multiplyScalar(radius * breathe)
                .addScaledVector(this.upVec, seedOffsetLocal)
                .applyQuaternion(this.tempHeadQuat)
                .add(e.headWorldPosition);

              this.attachedSeedPositions[idx * 3] = this.tempSeedWorld.x;
              this.attachedSeedPositions[idx * 3 + 1] = this.tempSeedWorld.y;
              this.attachedSeedPositions[idx * 3 + 2] = this.tempSeedWorld.z;
              this.attachedSeedSizes[idx] = ptSize;
              this.attachedSeedAlphas[idx] = Math.min(0.86, g.seedHeadFluff);
            }
          }

          if (g.dispersalAmount > 0.05) {
            this.spawnOrigins.push(e.headWorldPosition);
          }
        } else {
          for (let k = 0; k < e.attachedSeeds.length; k++) {
            const idx = e.attachedSeeds[k].pointIndex;
            this.attachedSeedAlphas[idx] = 0;
            this.attachedSeedSizes[idx] = 0;
          }
        }
      }
    }

    (this.attachedSeedsGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.attachedSeedsGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.attachedSeedsGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;

    this.updateInstancedGroup(
      this.midEntities,
      this.midStemMesh,
      this.midBloomMesh,
      this.midPappusMesh,
      delta,
      state,
      wind,
      elapsed,
      true
    );

    this.updateInstancedGroup(
      this.farEntities,
      null,
      this.farBloomMesh,
      this.farPappusMesh,
      delta,
      state,
      wind,
      elapsed,
      false
    );

    this.seedSystem.update(delta, elapsed, state, wind, pointerWorld, pointerVelocity, pointerRay, pointerActive, this.spawnOrigins);
  }

  private updateInstancedGroup(
    list: DandelionEntity[],
    stemMesh: THREE.InstancedMesh | null,
    bloomMesh: THREE.InstancedMesh,
    pappusMesh: THREE.InstancedMesh,
    delta: number,
    state: TimelineState,
    wind: WindField,
    elapsed: number,
    collectSpawns: boolean
  ): void {
    const boostEase = 1 - Math.exp(-3.6 * delta);
    const leanDecay = Math.exp(-4.0 * delta);

    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      const p = e.params;
      e.localGrowthBoost += (e.localGrowthTarget - e.localGrowthBoost) * boostEase;
      if (state.progress > 0.72) e.localGrowthTarget *= Math.exp(-0.55 * delta);
      const g = GrowthController.evaluate(state.progress, p.growthRate, p.ageOffset, e.localGrowthBoost, this.tempGrowth);

      wind.sample(p.position.x, p.position.z, this.tempWind);
      const flutter = Math.sin(elapsed * 1.9 * p.swayFrequency + p.phaseOffset) * 0.04;
      e.pointerLeanX *= leanDecay;
      e.pointerLeanZ *= leanDecay;
      const tiltX = (this.tempWind.z * 0.25 + flutter) * p.windSensitivity / p.stemStiffness + p.leanAngle + e.pointerLeanX;
      const tiltZ = (-this.tempWind.x * 0.25 + flutter * 0.6) * p.windSensitivity / p.stemStiffness + e.pointerLeanZ;

      const curH = Math.max(0.05, p.height * g.stemGrowth);
      this.tempEuler.set(tiltX, p.yaw, tiltZ);
      this.tempQuat.setFromEuler(this.tempEuler);

      if (stemMesh) {
        this.tempScale.set(1, curH, 1);
        this.tempMatrix.compose(p.position, this.tempQuat, this.tempScale);
        stemMesh.setMatrixAt(i, this.tempMatrix);
      }

      this.tempPos.set(0.008, curH, 0.018).applyQuaternion(this.tempQuat).add(p.position);
      e.headWorldPosition.copy(this.tempPos);

      if (g.petalFade > 0.06) {
        const s = p.flowerSize * (0.35 + 0.65 * g.petalOpen) * g.petalFade;
        this.tempScale.set(s, s, s);
        this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);
      } else {
        this.tempMatrix.compose(this.tempPos, this.tempQuat, this.zeroScale);
      }
      bloomMesh.setMatrixAt(i, this.tempMatrix);

      if (g.seedHeadScale > 0.06) {
        const s = p.flowerSize * g.seedHeadScale * (0.72 + 0.28 * (1 - g.dispersalAmount * 0.3));
        this.tempScale.set(s, s, s);
        this.tempMatrix.compose(this.tempPos, this.tempQuat, this.tempScale);
        if (collectSpawns && g.dispersalAmount > 0.15 && i % 4 === 0) {
          this.spawnOrigins.push(this.tempPos.clone());
        }
      } else {
        this.tempMatrix.compose(this.tempPos, this.tempQuat, this.zeroScale);
      }
      pappusMesh.setMatrixAt(i, this.tempMatrix);
    }

    if (stemMesh) stemMesh.instanceMatrix.needsUpdate = true;
    bloomMesh.instanceMatrix.needsUpdate = true;
    pappusMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.resources.dispose();
    this.seedSystem.dispose();
    this.stemMaterial.dispose();
    this.leafMaterial.dispose();
    this.receptacleMaterial.dispose();
    this.seedCoreMaterial.dispose();
    this.filamentLineMaterial.dispose();
    this.attachedSeedsGeo.dispose();
    this.attachedSeedsMat.dispose();
    this.instancedPappusMat.dispose();
    for (const e of this.entities) {
      e.petalShader?.dispose();
      e.pappusMaterial?.dispose();
    }
    this.midBloomMat.dispose();
  }
}
