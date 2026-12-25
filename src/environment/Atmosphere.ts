import * as THREE from 'three';
import { TimelineState } from '../animation/Timeline';
import { createSeededRandom } from '../utils/seededRandom';
import { getTerrainHeight } from './Terrain';

function createMistTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.42)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class Atmosphere {
  public readonly group = new THREE.Group();
  public readonly fog: THREE.FogExp2;
  private readonly mistPlanes: THREE.Mesh[] = [];
  private readonly mistMaterial: THREE.MeshBasicMaterial;
  private readonly mistTexture: THREE.CanvasTexture;
  private readonly pollen: THREE.Points;
  private readonly pollenMaterial: THREE.ShaderMaterial;
  private readonly dew: THREE.Points;
  private readonly dewMaterial: THREE.ShaderMaterial;
  private readonly mistBasePositions: THREE.Vector3[] = [];
  private readonly colPollenNight = new THREE.Color('#a6c7ff');
  private readonly colDewNight = new THREE.Color('#b8d6ff');
  private readonly colDewDay = new THREE.Color('#fff6e2');

  constructor(ambientPollenCount = 240, dewdropCount = 280) {
    this.fog = new THREE.FogExp2('#d8c7b8', 0.018);

    // Low ground mist layers (soft alpha planes drifting gently above the meadow)
    this.mistTexture = createMistTexture();
    this.mistMaterial = new THREE.MeshBasicMaterial({
      map: this.mistTexture,
      color: new THREE.Color('#efe4d6'),
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const rng = createSeededRandom(7331);
    const mistGeo = new THREE.PlaneGeometry(24, 6.5);
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(mistGeo, this.mistMaterial);
      const x = (rng() - 0.5) * 44;
      const z = -2 - rng() * 34;
      const y = getTerrainHeight(x, z) + 0.9 + rng() * 1.4;
      mesh.position.set(x, y, z);
      mesh.rotation.y = (rng() - 0.5) * 0.45;
      mesh.scale.set(0.85 + rng() * 0.9, 0.75 + rng() * 0.5, 1);
      this.mistBasePositions.push(mesh.position.clone());
      this.mistPlanes.push(mesh);
      this.group.add(mesh);
    }

    // Soft floating atmospheric pollen / dust motes
    const pollenPos = new Float32Array(ambientPollenCount * 3);
    const pollenSeed = new Float32Array(ambientPollenCount);
    for (let i = 0; i < ambientPollenCount; i++) {
      const x = (rng() - 0.5) * 26;
      const z = (rng() - 0.5) * 26 - 3;
      const y = getTerrainHeight(x, z) + 0.3 + rng() * 4.2;
      pollenPos[i * 3] = x;
      pollenPos[i * 3 + 1] = y;
      pollenPos[i * 3 + 2] = z;
      pollenSeed[i] = rng() * Math.PI * 2;
    }
    const pollenGeo = new THREE.BufferGeometry();
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
    pollenGeo.setAttribute('aSeed', new THREE.BufferAttribute(pollenSeed, 1));

    this.pollenMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#fff2cf') },
        uOpacity: { value: 0.42 },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.28 + aSeed * 3.0) * 0.65;
          p.y += sin(uTime * 0.42 + aSeed * 5.0) * 0.28;
          p.z += cos(uTime * 0.24 + aSeed * 2.0) * 0.45;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vAlpha = 0.35 + 0.65 * sin(uTime * 1.1 + aSeed * 4.0);
          gl_PointSize = clamp(24.0 / max(1.0, -mv.z), 1.4, 5.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.0, d) * vAlpha * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.pollen = new THREE.Points(pollenGeo, this.pollenMaterial);
    this.pollen.name = 'atmospheric-pollen';
    this.group.add(this.pollen);

    // Morning dewdrops glinting on low grass tips
    const dewPos = new Float32Array(dewdropCount * 3);
    const dewPhase = new Float32Array(dewdropCount);
    for (let i = 0; i < dewdropCount; i++) {
      const r = 1.4 + Math.pow(rng(), 0.72) * 14.0;
      const a = (rng() - 0.5) * Math.PI * 1.35 + Math.PI * 0.5;
      const x = Math.cos(a) * r * 1.15;
      const z = -Math.sin(a) * r + 5.0;
      const y = getTerrainHeight(x, z) + 0.14 + rng() * 0.36;
      dewPos[i * 3] = x;
      dewPos[i * 3 + 1] = y;
      dewPos[i * 3 + 2] = z;
      dewPhase[i] = rng() * Math.PI * 2;
    }
    const dewGeo = new THREE.BufferGeometry();
    dewGeo.setAttribute('position', new THREE.BufferAttribute(dewPos, 3));
    dewGeo.setAttribute('aPhase', new THREE.BufferAttribute(dewPhase, 1));

    this.dewMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uVisibility: { value: 1.0 },
        uColor: { value: new THREE.Color('#fff7e6') },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        varying float vSpark;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vSpark = pow(max(0.0, sin(uTime * 1.9 + aPhase * 6.28)), 4.0);
          gl_PointSize = clamp((18.0 + vSpark * 22.0) / max(1.0, -mv.z), 1.5, 6.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uVisibility;
        uniform vec3 uColor;
        varying float vSpark;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.0, d) * (0.35 + 0.65 * vSpark) * uVisibility;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.dew = new THREE.Points(dewGeo, this.dewMaterial);
    this.dew.name = 'morning-dewdrops';
    this.group.add(this.dew);
  }

  public update(state: TimelineState, elapsed: number, scene: THREE.Scene): void {
    this.fog.color.copy(state.fogColor);
    this.fog.density = state.fogDensity;
    if (scene.fog !== this.fog) scene.fog = this.fog;

    this.mistMaterial.opacity = state.mistOpacity * 0.34;
    this.mistMaterial.color.copy(state.fogColor).lerp(state.skyGlow, 0.25);
    for (let i = 0; i < this.mistPlanes.length; i++) {
      const m = this.mistPlanes[i];
      const base = this.mistBasePositions[i];
      m.position.x = base.x + Math.sin(elapsed * 0.07 + i * 1.4) * 2.2;
      m.position.y = base.y + Math.sin(elapsed * 0.14 + i * 0.8) * 0.12;
    }

    this.pollenMaterial.uniforms.uTime.value = elapsed;
    this.pollenMaterial.uniforms.uColor.value.copy(
      state.starVisibility > 0.5 ? this.colPollenNight : state.skyGlow
    );
    this.pollenMaterial.uniforms.uOpacity.value = state.starVisibility > 0.5 ? 0.32 : 0.42;

    this.dewMaterial.uniforms.uTime.value = elapsed;
    this.dewMaterial.uniforms.uVisibility.value = state.dewVisibility * 0.82;
    this.dewMaterial.uniforms.uColor.value.copy(
      state.starVisibility > 0.45 ? this.colDewNight : this.colDewDay
    );
  }

  public dispose(): void {
    this.mistPlanes[0]?.geometry.dispose();
    this.mistMaterial.dispose();
    this.mistTexture.dispose();
    this.pollen.geometry.dispose();
    this.pollenMaterial.dispose();
    this.dew.geometry.dispose();
    this.dewMaterial.dispose();
  }
}
