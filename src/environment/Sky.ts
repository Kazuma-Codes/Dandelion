import * as THREE from 'three';
import { TimelineState } from '../animation/Timeline';
import { createSeededRandom } from '../utils/seededRandom';

const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(worldPos.xyz);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uFogColor;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uSunVisibility;
uniform float uMoonVisibility;
uniform float uTime;

varying vec3 vWorldDir;

float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash2(i);
  float b = hash2(i + vec2(1.0, 0.0));
  float c = hash2(i + vec2(0.0, 1.0));
  float d = hash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise2(p);
    p = m * p * 2.03 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = clamp(dir.y, 0.0, 1.0);

  // Physically-inspired Rayleigh atmospheric gradient
  float horizonBlend = pow(1.0 - h, 2.35);
  vec3 col = mix(uZenith, uHorizon, horizonBlend);

  // Subtle Milky Way cosmic dust band at night
  if (uMoonVisibility > 0.05 && dir.y > 0.02) {
    float bandAxis = dot(dir, normalize(vec3(0.55, 0.55, -0.62)));
    float band = exp(-bandAxis * bandAxis * 14.0);
    float dust = fbm(dir.xz * 4.5 + dir.y * 3.0);
    float mw = band * smoothstep(0.28, 0.78, dust) * smoothstep(0.02, 0.3, dir.y);
    col += vec3(0.14, 0.21, 0.36) * mw * uMoonVisibility * 0.75;
  }

  // Solar corona & warm atmospheric Mie scattering
  vec3 sunDir = normalize(uSunDir);
  float sunDot = max(dot(dir, sunDir), 0.0);
  float wideGlow = pow(sunDot, 3.0) * 0.32;
  float midHalo = pow(sunDot, 14.0) * 0.45;
  float tightCorona = pow(sunDot, 110.0) * 0.9;
  float sunDisc = smoothstep(0.9990, 0.9996, sunDot);
  col += uGlow * (wideGlow + midHalo) * (0.2 + 0.8 * uSunVisibility);
  col += vec3(1.0, 0.96, 0.86) * (tightCorona + sunDisc * 3.2) * uSunVisibility;

  // Soft crepuscular dawn/golden-hour light shafts fanning above horizon
  if (uSunVisibility > 0.05 && sunDir.y < 0.45) {
    float angleToSun = atan(dir.x - sunDir.x, max(0.01, dir.y - sunDir.y));
    float rays = pow(max(0.0, sin(angleToSun * 11.0 + uTime * 0.06) * 0.5 + 0.5), 3.0);
    float rayMask = pow(sunDot, 4.0) * smoothstep(0.0, 0.35, dir.y) * (1.0 - smoothstep(0.18, 0.52, sunDir.y));
    col += uGlow * rays * rayMask * 0.26 * uSunVisibility;
  }

  // Sculpted, high-contrast cumulus & high wispy cirrus clouds
  if (dir.y > 0.02) {
    vec2 skyPlane = dir.xz / (dir.y + 0.24);
    vec2 cloudUV = skyPlane * 1.15 + vec2(uTime * 0.006, uTime * 0.002);
    float n1 = fbm(cloudUV);
    float n2 = fbm(cloudUV * 2.35 - vec2(uTime * 0.004, 0.0));
    float shape = n1 * 0.72 + n2 * 0.28;
    float cloudMask = smoothstep(0.49, 0.74, shape);

    // Directional lighting across cloud thickness
    float lightStep = fbm(cloudUV + sunDir.xz * 0.075);
    float thickness = clamp((shape - lightStep) * 4.2 + 0.52, 0.0, 1.0);
    float sunForward = pow(sunDot, 2.2);

    // Crisp white sunlit tops & soft sky-tinted undersides in daytime; warm coral/gold at sunset/dawn
    float lowSun = 1.0 - smoothstep(0.05, 0.55, max(0.0, sunDir.y));
    vec3 dayCloudTop = vec3(1.0, 0.99, 0.97);
    vec3 dayCloudBase = mix(uZenith * 0.65 + vec3(0.28, 0.34, 0.42), uHorizon * 0.86, 0.45);
    vec3 warmCloudTop = mix(uGlow * 1.25, vec3(1.0, 0.88, 0.72), 0.4);
    vec3 warmCloudBase = mix(uZenith * 0.7, uHorizon * 0.72, 0.6);

    vec3 cloudTop = mix(dayCloudTop, warmCloudTop, lowSun);
    vec3 cloudBase = mix(dayCloudBase, warmCloudBase, lowSun);
    vec3 cloudCol = mix(cloudBase, cloudTop, clamp(thickness * 0.8 + sunForward * 0.35, 0.0, 1.0));

    // Moonlit silver clouds at night
    vec3 moonDir = normalize(uMoonDir);
    float moonDot = max(dot(dir, moonDir), 0.0);
    vec3 nightCloud = mix(uZenith * 1.1, vec3(0.32, 0.43, 0.65), pow(moonDot, 3.0) * 0.7 + thickness * 0.3);
    cloudCol = mix(cloudCol, nightCloud, uMoonVisibility);

    float horizonFade = smoothstep(0.02, 0.14, dir.y);
    float alpha = cloudMask * horizonFade * mix(0.84, 0.45, uMoonVisibility);
    col = mix(col, cloudCol, alpha);
  }

  // Moon with subtle maria shading & soft atmospheric corona
  vec3 moonDir = normalize(uMoonDir);
  float moonDot = max(dot(dir, moonDir), 0.0);
  float moonHalo = pow(moonDot, 8.0) * 0.16 + pow(moonDot, 68.0) * 0.34;
  float moonDisc = smoothstep(0.9990, 0.99955, moonDot);
  float moonMare = noise2(dir.xy * 110.0) * 0.18 + noise2(dir.yz * 210.0) * 0.08;
  col += vec3(0.42, 0.60, 0.92) * moonHalo * uMoonVisibility;
  col += vec3(0.91 - moonMare, 0.94 - moonMare * 0.78, 1.0) * moonDisc * 1.65 * uMoonVisibility;

  // Seamless atmospheric horizon mist band
  float horizonMist = exp(-abs(dir.y) * 18.0);
  col = mix(col, uFogColor, horizonMist * 0.72);

  if (dir.y < 0.0) {
    col = mix(uFogColor, uZenith * 0.14, clamp(-dir.y * 5.0, 0.0, 1.0));
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export class Sky {
  public readonly group = new THREE.Group();
  private readonly dome: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly stars: THREE.Points;
  private readonly starMaterial: THREE.ShaderMaterial;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uZenith: { value: new THREE.Color('#1959b2') },
        uHorizon: { value: new THREE.Color('#9dc9ef') },
        uGlow: { value: new THREE.Color('#fff1cf') },
        uFogColor: { value: new THREE.Color('#9ec6e8') },
        uSunDir: { value: new THREE.Vector3(0, 0.4, -1) },
        uMoonDir: { value: new THREE.Vector3(-0.3, 0.55, -0.78) },
        uSunVisibility: { value: 1 },
        uMoonVisibility: { value: 0 },
        uTime: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(190, 36, 28), this.material);
    this.dome.name = 'sky-dome';
    this.group.add(this.dome);

    const rng = createSeededRandom(4099);
    const starCount = 1600;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const colors = new Float32Array(starCount * 3);
    const col = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(0.05 + v * 0.95);
      const r = 170;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      sizes[i] = 0.65 + Math.pow(rng(), 4.2) * 2.8;
      phases[i] = rng() * Math.PI * 2;

      const temp = rng();
      if (temp < 0.35) col.setRGB(0.78, 0.88, 1.0);
      else if (temp < 0.78) col.setRGB(0.95, 0.97, 1.0);
      else col.setRGB(1.0, 0.91, 0.78);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    this.starMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        attribute vec3 aColor;
        uniform float uTime;
        varying float vTwinkle;
        varying vec3 vColor;
        void main() {
          vColor = aColor;
          vTwinkle = 0.68 + 0.32 * sin(uTime * 1.4 + aPhase * 7.0);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (1.1 + vTwinkle * 0.3);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vTwinkle;
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float alpha = pow(smoothstep(1.0, 0.0, d), 1.6) * vTwinkle * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    this.stars = new THREE.Points(starGeo, this.starMaterial);
    this.stars.name = 'night-stars';
    this.group.add(this.stars);
  }

  public update(state: TimelineState, elapsed: number): void {
    const u = this.material.uniforms;
    u.uZenith.value.copy(state.skyZenith);
    u.uHorizon.value.copy(state.skyHorizon);
    u.uGlow.value.copy(state.skyGlow);
    u.uFogColor.value.copy(state.fogColor);
    u.uSunDir.value.copy(state.sunDirection);
    u.uMoonDir.value.copy(state.moonDirection);
    u.uSunVisibility.value = THREE.MathUtils.clamp((state.sunDirection.y + 0.06) / 0.22, 0, 1);
    u.uMoonVisibility.value = THREE.MathUtils.clamp(state.starVisibility * 1.15, 0, 1);
    u.uTime.value = elapsed;

    this.starMaterial.uniforms.uOpacity.value = state.starVisibility;
    this.starMaterial.uniforms.uTime.value = elapsed;
  }

  public dispose(): void {
    this.dome.geometry.dispose();
    this.material.dispose();
    this.stars.geometry.dispose();
    this.starMaterial.dispose();
  }
}
