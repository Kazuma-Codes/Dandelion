import * as THREE from 'three';
import { TimelineState } from '../animation/Timeline';
import { WindField } from '../animation/WindField';
import { createSeededRandom, fbm2D } from '../utils/seededRandom';
import { getTerrainHeight } from '../environment/Terrain';
import grassVert from '../shaders/grass.vert?raw';
import grassFrag from '../shaders/grass.frag?raw';

function createGrassBladeGeometry(segments = 5): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    // Fine natural blade taper with softly rounded tip
    const halfWidth = Math.max(0.03, (1 - Math.pow(t, 1.25))) * 0.5;
    const y = t;
    const midFoldZ = (1 - t) * 0.09;

    positions.push(-halfWidth, y, 0);
    uvs.push(0, t);

    positions.push(0, y, midFoldZ);
    uvs.push(0.5, t);

    positions.push(halfWidth, y, 0);
    uvs.push(1, t);

    if (i < segments) {
      const base = i * 3;
      indices.push(base, base + 1, base + 3);
      indices.push(base + 1, base + 4, base + 3);
      indices.push(base + 1, base + 2, base + 4);
      indices.push(base + 2, base + 5, base + 4);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class GrassSystem {
  public readonly group = new THREE.Group();
  private readonly nearMesh: THREE.Mesh;
  private readonly farMesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly colMoonSun = new THREE.Color('#86aef0');

  constructor(nearCount: number, farCount: number) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: grassVert,
      fragmentShader: grassFrag,
      uniforms: {
        uTime: { value: 0 },
        uWindDir: { value: new THREE.Vector2(0.88, -0.47) },
        uWindStrength: { value: 0.5 },
        uHeightScale: { value: 0.7 },
        uPointerPos: { value: new THREE.Vector3(0, -100, 0) },
        uPointerActive: { value: 0 },
        uBaseColor: { value: new THREE.Color('#2a4e21') },
        uTipColor: { value: new THREE.Color('#7ba34a') },
        uSunColor: { value: new THREE.Color('#ffe0a8') },
        uSunDir: { value: new THREE.Vector3(0, 0.4, -1) },
        uFogColor: { value: new THREE.Color('#d8c7b8') },
        uFogDensity: { value: 0.014 },
        uAmbient: { value: 0.5 },
        uDewVisibility: { value: 1.0 },
        uNightFactor: { value: 0.0 },
      },
      side: THREE.DoubleSide,
    });

    const nearGeo = this.buildInstancedGeo(nearCount, 1.5, 22.0, 5, 1207);
    this.nearMesh = new THREE.Mesh(nearGeo, this.material);
    this.nearMesh.frustumCulled = false;
    this.nearMesh.name = 'meadow-grass-near';
    this.group.add(this.nearMesh);

    const farGeo = this.buildInstancedGeo(farCount, 12.0, 74.0, 2, 8821);
    this.farMesh = new THREE.Mesh(farGeo, this.material);
    this.farMesh.frustumCulled = false;
    this.farMesh.name = 'meadow-grass-far';
    this.group.add(this.farMesh);
  }

  private buildInstancedGeo(
    count: number,
    minRadius: number,
    maxRadius: number,
    segments: number,
    seed: number
  ): THREE.InstancedBufferGeometry {
    const base = createGrassBladeGeometry(segments);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.attributes.position = base.attributes.position;
    geo.attributes.uv = base.attributes.uv;
    geo.instanceCount = count;

    const offsets = new Float32Array(count * 3);
    const params = new Float32Array(count * 4);
    const rng = createSeededRandom(seed);

    for (let i = 0; i < count; i++) {
      const u = rng();
      const isNear = minRadius < 5;
      const radius = isNear
        ? 0.25 + Math.pow(u, 0.68) * (maxRadius - 0.25)
        : minRadius + Math.pow(u, 0.72) * (maxRadius - minRadius);
      const spreadAngle = isNear ? Math.PI * 1.66 : Math.PI * 1.38;
      const angle = (rng() - 0.5) * spreadAngle + Math.PI * 0.5;

      const tuftJitter = (rng() - 0.5) * 0.24;
      const x = Math.cos(angle) * radius * 1.18 + tuftJitter;
      const z = -Math.sin(angle) * radius + 7.2 + (rng() - 0.5) * 0.24;
      const y = getTerrainHeight(x, z) - 0.03;

      const patch = fbm2D(x * 0.16 + 4.2, z * 0.16 - 1.9, 2);
      const isTallStem = rng() > 0.92 ? 1.28 : 1.0;
      // Keep blades close to camera gently shorter so no wide polygon edges poke the lens
      const camProximity = isNear ? Math.min(1.0, Math.max(0.48, (radius - 1.1) / 2.2)) : 1.0;
      const height = ((isNear ? 0.24 : 0.42) + patch * (isNear ? 0.38 : 0.52) + rng() * 0.20) * isTallStem * camProximity;
      // Fine realistic meadow blade width (never chunky paper triangles)
      const width = (isNear ? 0.015 : 0.044) + rng() * (isNear ? 0.011 : 0.028);

      offsets[i * 3] = x;
      offsets[i * 3 + 1] = y;
      offsets[i * 3 + 2] = z;

      params[i * 4] = rng() * Math.PI * 2;
      params[i * 4 + 1] = height;
      params[i * 4 + 2] = width;
      params[i * 4 + 3] = rng();
    }

    geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    geo.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
    base.dispose();
    return geo;
  }

  public update(
    state: TimelineState,
    wind: WindField,
    pointerPos: THREE.Vector3,
    pointerActive: boolean,
    elapsed: number
  ): void {
    const u = this.material.uniforms;
    u.uTime.value = elapsed;
    u.uWindDir.value.copy(wind.direction);
    u.uWindStrength.value = wind.strength;
    u.uHeightScale.value = state.grassHeightScale;
    u.uPointerPos.value.copy(pointerPos);
    u.uPointerActive.value = pointerActive ? 1.0 : 0.0;
    u.uBaseColor.value.copy(state.grassTint);
    u.uTipColor.value.copy(state.grassTipTint);
    u.uSunColor.value.copy(state.sunIntensity > 0.25 ? state.sunColor : this.colMoonSun);
    u.uSunDir.value.copy(
      state.sunIntensity > 0.25 ? state.sunDirection : state.moonDirection
    );
    u.uFogColor.value.copy(state.fogColor);
    u.uFogDensity.value = state.fogDensity;
    u.uAmbient.value = Math.max(0.24, state.ambientIntensity * 0.62);
    u.uDewVisibility.value = state.dewVisibility;
    u.uNightFactor.value = state.starVisibility;
  }

  public dispose(): void {
    this.nearMesh.geometry.dispose();
    this.farMesh.geometry.dispose();
    this.material.dispose();
  }
}
