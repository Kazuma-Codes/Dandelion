import * as THREE from 'three';
import { TimelineState } from '../animation/Timeline';
import { WindField } from '../animation/WindField';
import { createSeededRandom } from '../utils/seededRandom';

interface PooledSeed {
  active: boolean;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  rotation: number;
  rotSpeed: number;
  scale: number;
  phase: number;
  swayAmp: number;
}

export class SeedSystem {
  public readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly pool: PooledSeed[] = [];
  private readonly maxSeeds: number;
  private readonly positions: Float32Array;
  private readonly sizes: Float32Array;
  private readonly alphas: Float32Array;
  private readonly rotations: Float32Array;
  private readonly rng = createSeededRandom(5519);
  private ambientSpawnAcc = 0;
  private readonly tempRayPt = new THREE.Vector3();
  private readonly colOffWhite = new THREE.Color('#fffaf2');
  private readonly colNightTint = new THREE.Color('#eef4ff');
  private readonly colNightGlow = new THREE.Color('#c2daff');

  constructor(maxSeeds: number, seedTexture: THREE.CanvasTexture) {
    this.maxSeeds = maxSeeds;
    this.positions = new Float32Array(maxSeeds * 3);
    this.sizes = new Float32Array(maxSeeds);
    this.alphas = new Float32Array(maxSeeds);
    this.rotations = new Float32Array(maxSeeds);

    for (let i = 0; i < maxSeeds; i++) {
      this.pool.push({
        active: false,
        position: new THREE.Vector3(0, -100, 0),
        velocity: new THREE.Vector3(),
        age: 0,
        maxAge: 10,
        rotation: 0,
        rotSpeed: 0,
        scale: 1,
        phase: 0,
        swayAmp: 0.4,
      });
      this.positions[i * 3 + 1] = -100;
      this.sizes[i] = 0;
      this.alphas[i] = 0;
      this.rotations[i] = 0;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geometry.setAttribute('aRot', new THREE.BufferAttribute(this.rotations, 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: seedTexture },
        uTint: { value: new THREE.Color('#f7f9ff') },
        uGlow: { value: new THREE.Color('#b6d0ff') },
        uNightFactor: { value: 0.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        attribute float aRot;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vRot;
        void main() {
          vAlpha = aAlpha;
          vRot = aRot;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(0.8, -mv.z);
          gl_PointSize = clamp(aSize * uPixelRatio * (185.0 / dist), 0.0, 96.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexture;
        uniform vec3 uTint;
        uniform vec3 uGlow;
        uniform float uNightFactor;
        varying float vAlpha;
        varying float vRot;
        void main() {
          if (vAlpha <= 0.01) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vRot);
          float s = sin(vRot);
          vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          ruv.y = 1.0 - ruv.y;
          vec4 tex = texture2D(uTexture, ruv);
          if (tex.a < 0.04) discard;
          vec3 col = mix(uTint, uGlow, uNightFactor * 0.42);
          gl_FragColor = vec4(col, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.name = 'floating-dandelion-seeds';
  }

  public spawn(
    origin: THREE.Vector3,
    windDir: THREE.Vector2,
    initialSpeed = 0.65,
    upwardBoost = 0.35
  ): void {
    let slot: PooledSeed | undefined;
    for (let i = 0; i < this.maxSeeds; i++) {
      if (!this.pool[i].active) {
        slot = this.pool[i];
        break;
      }
    }
    if (!slot) return;

    slot.active = true;
    slot.position.copy(origin);
    slot.position.x += (this.rng() - 0.5) * 0.14;
    slot.position.y += (this.rng() - 0.5) * 0.14;
    slot.position.z += (this.rng() - 0.5) * 0.14;

    const spread = (this.rng() - 0.5) * 0.6;
    slot.velocity.set(
      windDir.x * (initialSpeed + this.rng() * 0.55) + spread * 0.5,
      upwardBoost + this.rng() * 0.48,
      windDir.y * (initialSpeed + this.rng() * 0.55) + spread * 0.5
    );
    slot.age = 0;
    slot.maxAge = 8.5 + this.rng() * 9.5;
    slot.rotation = (this.rng() - 0.5) * 0.8;
    slot.rotSpeed = (this.rng() - 0.5) * 0.6;
    slot.scale = 0.72 + this.rng() * 0.75;
    slot.phase = this.rng() * Math.PI * 2;
    slot.swayAmp = 0.25 + this.rng() * 0.45;
  }

  public update(
    delta: number,
    elapsed: number,
    state: TimelineState,
    wind: WindField,
    pointerWorld: THREE.Vector3,
    pointerVelocity: THREE.Vector3,
    pointerRay: THREE.Ray,
    pointerActive: boolean,
    spawnOrigins: THREE.Vector3[]
  ): void {
    // Organic continuous dispersal during Golden Hour & Night
    const rate = state.seedDispersalRate;
    if (rate > 0.02 && spawnOrigins.length > 0) {
      const targetPerSec = rate * (state.starVisibility > 0.4 ? 14.0 : 8.0);
      this.ambientSpawnAcc += delta * targetPerSec;
      while (this.ambientSpawnAcc >= 1) {
        this.ambientSpawnAcc -= 1;
        const origin = spawnOrigins[Math.floor(this.rng() * spawnOrigins.length)];
        this.spawn(origin, wind.direction, 0.35 + wind.strength * 0.65, 0.22 + rate * 0.38);
      }
    }

    const nightFactor = state.starVisibility;
    this.material.uniforms.uNightFactor.value = nightFactor;
    if (nightFactor > 0.45) {
      this.material.uniforms.uTint.value.copy(this.colNightTint);
      this.material.uniforms.uGlow.value.copy(this.colNightGlow);
    } else {
      this.material.uniforms.uTint.value.copy(state.sunColor).lerp(this.colOffWhite, 0.62);
      this.material.uniforms.uGlow.value.copy(state.skyGlow);
    }

    const drag = Math.exp(-delta * 1.18);
    for (let i = 0; i < this.maxSeeds; i++) {
      const s = this.pool[i];
      if (!s.active) {
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }

      s.age += delta;
      if (s.age >= s.maxAge || s.position.y > 14.0) {
        s.active = false;
        this.positions[i * 3 + 1] = -100;
        this.alphas[i] = 0;
        this.sizes[i] = 0;
        continue;
      }

      // Wind + gentle buoyancy + subtle air turbulence + very light gravity
      const turbX = Math.sin(elapsed * 1.15 + s.phase + s.position.y * 0.5) * s.swayAmp;
      const turbY = Math.cos(elapsed * 0.85 + s.phase * 1.7 + s.position.x * 0.4) * 0.28;
      const turbZ = Math.sin(elapsed * 0.95 + s.phase * 2.1 + s.position.z * 0.35) * s.swayAmp;

      const windPull = 0.55 + wind.strength * 0.9;
      s.velocity.x += (wind.direction.x * windPull + turbX) * delta;
      s.velocity.z += (wind.direction.y * windPull + turbZ) * delta;
      // Night breeze lifts seeds poetically upward toward the sky
      const buoyancy = 0.24 + nightFactor * 0.28;
      s.velocity.y += (buoyancy + turbY - 0.12) * delta;

      // Cursor / touch swirl interaction using 3D ray proximity (works high in sky & near flowers)
      if (pointerActive) {
        pointerRay.closestPointToPoint(s.position, this.tempRayPt);
        const dx = s.position.x - this.tempRayPt.x;
        const dy = s.position.y - this.tempRayPt.y;
        const dz = s.position.z - this.tempRayPt.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < 2.6 && distSq > 0.001) {
          const dist = Math.sqrt(distSq);
          const falloff = (1 - dist / 1.62) * delta * 4.2;
          s.velocity.x += (pointerVelocity.x * 0.28 + (dx / dist) * 0.9) * falloff;
          s.velocity.y += (0.55 + Math.abs(pointerVelocity.z) * 0.08) * falloff;
          s.velocity.z += (pointerVelocity.z * 0.28 + (dz / dist) * 0.9) * falloff;
        }
      }

      s.velocity.multiplyScalar(drag);
      s.position.addScaledVector(s.velocity, delta);

      // Gentle pendulum tilt in the breeze
      s.rotation += (s.rotSpeed * delta + (s.velocity.x * 0.28 - s.rotation) * delta * 1.4);

      const lifeT = s.age / s.maxAge;
      const fadeIn = Math.min(1, s.age * 1.8);
      const fadeOut = lifeT > 0.65 ? Math.max(0, 1 - (lifeT - 0.65) / 0.35) : 1;
      const heightFade = s.position.y > 7.5 ? Math.max(0, 1 - (s.position.y - 7.5) / 6.0) : 1;

      this.positions[i * 3] = s.position.x;
      this.positions[i * 3 + 1] = s.position.y;
      this.positions[i * 3 + 2] = s.position.z;
      this.sizes[i] = 0.68 * s.scale;
      this.alphas[i] = fadeIn * fadeOut * heightFade * 0.92;
      this.rotations[i] = s.rotation;
    }

    (this.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.attributes.aRot as THREE.BufferAttribute).needsUpdate = true;
  }

  public getActiveCount(): number {
    let n = 0;
    for (let i = 0; i < this.pool.length; i++) if (this.pool[i].active) n++;
    return n;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
