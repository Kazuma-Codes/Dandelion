import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../utils/seededRandom';

export type MeadowPhase = 'morning' | 'afternoon' | 'golden' | 'night';

export interface TimelineKeyframe {
  t: number;
  sunElevation: number; // radians
  sunAzimuth: number; // radians (0 = ahead/+Z, negative/positive = east/west)
  sunColor: THREE.Color;
  sunIntensity: number;
  moonIntensity: number;
  ambientSky: THREE.Color;
  ambientGround: THREE.Color;
  ambientIntensity: number;
  skyZenith: THREE.Color;
  skyHorizon: THREE.Color;
  skyGlow: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  exposure: number;
  starVisibility: number;
  mistOpacity: number;
  dewVisibility: number;
  windStrength: number;
  grassHeightScale: number;
  grassTint: THREE.Color;
  grassTipTint: THREE.Color;
  seedDispersalRate: number;
  ambientAudioWind: number;
  ambientAudioRustle: number;
  cameraHeight: number;
  cameraZ: number;
  cameraLookY: number;
  cameraFov: number;
}

export interface TimelineState {
  progress: number; // 0..1
  phase: MeadowPhase;
  sunDirection: THREE.Vector3;
  moonDirection: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  moonIntensity: number;
  ambientSky: THREE.Color;
  ambientGround: THREE.Color;
  ambientIntensity: number;
  skyZenith: THREE.Color;
  skyHorizon: THREE.Color;
  skyGlow: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  exposure: number;
  starVisibility: number;
  mistOpacity: number;
  dewVisibility: number;
  windStrength: number;
  grassHeightScale: number;
  grassTint: THREE.Color;
  grassTipTint: THREE.Color;
  seedDispersalRate: number;
  ambientAudioWind: number;
  ambientAudioRustle: number;
  cameraHeight: number;
  cameraZ: number;
  cameraLookY: number;
  cameraFov: number;
}

function c(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

const KEYFRAMES: TimelineKeyframe[] = [
  // 0.00: Early sunrise — misty morning meadow, low sun rising east
  {
    t: 0.0,
    sunElevation: 0.14,
    sunAzimuth: -1.05,
    sunColor: c('#ffd299'),
    sunIntensity: 2.15,
    moonIntensity: 0.0,
    ambientSky: c('#7eb2e2'),
    ambientGround: c('#2a3f1d'),
    ambientIntensity: 0.92,
    skyZenith: c('#2d62a4'),
    skyHorizon: c('#f4c49a'),
    skyGlow: c('#ffe0aa'),
    fogColor: c('#d4c4b5'),
    fogDensity: 0.0135,
    exposure: 0.98,
    starVisibility: 0.0,
    mistOpacity: 0.52,
    dewVisibility: 1.0,
    windStrength: 0.42,
    grassHeightScale: 0.72,
    grassTint: c('#1f4417'),
    grassTipTint: c('#6d993e'),
    seedDispersalRate: 0.0,
    ambientAudioWind: 0.35,
    ambientAudioRustle: 0.25,
    cameraHeight: 0.94,
    cameraZ: 6.85,
    cameraLookY: 0.66,
    cameraFov: 44,
  },
  // 0.20: Crisp late morning — sun higher, dew sparkling, mist thinning
  {
    t: 0.2,
    sunElevation: 0.46,
    sunAzimuth: -0.78,
    sunColor: c('#fff0d1'),
    sunIntensity: 2.65,
    moonIntensity: 0.0,
    ambientSky: c('#88bae6'),
    ambientGround: c('#2a421c'),
    ambientIntensity: 0.94,
    skyZenith: c('#2260a8'),
    skyHorizon: c('#b4d6ef'),
    skyGlow: c('#fff1cf'),
    fogColor: c('#b9d4e4'),
    fogDensity: 0.0085,
    exposure: 0.96,
    starVisibility: 0.0,
    mistOpacity: 0.2,
    dewVisibility: 0.55,
    windStrength: 0.62,
    grassHeightScale: 0.85,
    grassTint: c('#1d4215'),
    grassTipTint: c('#689634'),
    seedDispersalRate: 0.02,
    ambientAudioWind: 0.48,
    ambientAudioRustle: 0.45,
    cameraHeight: 1.2,
    cameraZ: 6.6,
    cameraLookY: 0.84,
    cameraFov: 45,
  },
  // 0.38: Bright afternoon — high sun, rich blue sky, vibrant blooming meadow
  {
    t: 0.38,
    sunElevation: 0.86,
    sunAzimuth: -0.18,
    sunColor: c('#fff6e3'),
    sunIntensity: 3.15,
    moonIntensity: 0.0,
    ambientSky: c('#8bc2f2'),
    ambientGround: c('#2c471c'),
    ambientIntensity: 1.02,
    skyZenith: c('#1258b8'),
    skyHorizon: c('#90c2ee'),
    skyGlow: c('#fff5dc'),
    fogColor: c('#96c2e8'),
    fogDensity: 0.0052,
    exposure: 0.97,
    starVisibility: 0.0,
    mistOpacity: 0.04,
    dewVisibility: 0.05,
    windStrength: 0.78,
    grassHeightScale: 1.02,
    grassTint: c('#1d4614'),
    grassTipTint: c('#6d9e34'),
    seedDispersalRate: 0.04,
    ambientAudioWind: 0.56,
    ambientAudioRustle: 0.62,
    cameraHeight: 1.48,
    cameraZ: 6.05,
    cameraLookY: 0.78,
    cameraFov: 46,
  },
  // 0.56: Early golden hour — warm amber light, long shadows
  {
    t: 0.56,
    sunElevation: 0.36,
    sunAzimuth: 0.58,
    sunColor: c('#ffc478'),
    sunIntensity: 2.9,
    moonIntensity: 0.0,
    ambientSky: c('#c9a69d'),
    ambientGround: c('#3c321c'),
    ambientIntensity: 0.85,
    skyZenith: c('#3a5380'),
    skyHorizon: c('#f1b27e'),
    skyGlow: c('#ffd594'),
    fogColor: c('#d8ae8e'),
    fogDensity: 0.0115,
    exposure: 0.98,
    starVisibility: 0.0,
    mistOpacity: 0.14,
    dewVisibility: 0.02,
    windStrength: 0.92,
    grassHeightScale: 1.06,
    grassTint: c('#36491c'),
    grassTipTint: c('#b49b42'),
    seedDispersalRate: 0.22,
    ambientAudioWind: 0.72,
    ambientAudioRustle: 0.75,
    cameraHeight: 1.15,
    cameraZ: 5.85,
    cameraLookY: 0.88,
    cameraFov: 45,
  },
  // 0.72: Deep sunset — rose, orange, amber sky, white seed heads glowing
  {
    t: 0.72,
    sunElevation: 0.09,
    sunAzimuth: 0.96,
    sunColor: c('#ff8d54'),
    sunIntensity: 2.0,
    moonIntensity: 0.18,
    ambientSky: c('#8f7090'),
    ambientGround: c('#221f19'),
    ambientIntensity: 0.58,
    skyZenith: c('#213058'),
    skyHorizon: c('#e28466'),
    skyGlow: c('#ffb06c'),
    fogColor: c('#8a6568'),
    fogDensity: 0.0135,
    exposure: 0.95,
    starVisibility: 0.22,
    mistOpacity: 0.24,
    dewVisibility: 0.1,
    windStrength: 1.08,
    grassHeightScale: 1.08,
    grassTint: c('#243219'),
    grassTipTint: c('#8f743c'),
    seedDispersalRate: 0.56,
    ambientAudioWind: 0.82,
    ambientAudioRustle: 0.82,
    cameraHeight: 1.1,
    cameraZ: 5.6,
    cameraLookY: 0.92,
    cameraFov: 45,
  },
  // 0.86: Blue hour twilight — moon rising, stars appearing, seeds floating
  {
    t: 0.86,
    sunElevation: -0.1,
    sunAzimuth: 1.2,
    sunColor: c('#d96848'),
    sunIntensity: 0.35,
    moonIntensity: 0.98,
    ambientSky: c('#2d4772'),
    ambientGround: c('#0c1414'),
    ambientIntensity: 0.42,
    skyZenith: c('#0b1630'),
    skyHorizon: c('#334974'),
    skyGlow: c('#6d5c7c'),
    fogColor: c('#17243d'),
    fogDensity: 0.014,
    exposure: 1.0,
    starVisibility: 0.78,
    mistOpacity: 0.28,
    dewVisibility: 0.22,
    windStrength: 0.95,
    grassHeightScale: 1.08,
    grassTint: c('#111f1b'),
    grassTipTint: c('#385552'),
    seedDispersalRate: 0.86,
    ambientAudioWind: 0.68,
    ambientAudioRustle: 0.55,
    cameraHeight: 1.04,
    cameraZ: 5.5,
    cameraLookY: 1.02,
    cameraFov: 46,
  },
  // 1.00: Peaceful moonlit night — deep blue sky, stars, drifting seeds
  {
    t: 1.0,
    sunElevation: -0.24,
    sunAzimuth: 1.35,
    sunColor: c('#5a6a99'),
    sunIntensity: 0.0,
    moonIntensity: 1.55,
    ambientSky: c('#233c66'),
    ambientGround: c('#080f12'),
    ambientIntensity: 0.38,
    skyZenith: c('#050b18'),
    skyHorizon: c('#142546'),
    skyGlow: c('#4a6e9e'),
    fogColor: c('#0b162a'),
    fogDensity: 0.013,
    exposure: 1.08,
    starVisibility: 1.0,
    mistOpacity: 0.24,
    dewVisibility: 0.3,
    windStrength: 0.82,
    grassHeightScale: 1.08,
    grassTint: c('#0b1718'),
    grassTipTint: c('#2c4852'),
    seedDispersalRate: 1.0,
    ambientAudioWind: 0.55,
    ambientAudioRustle: 0.42,
    cameraHeight: 0.98,
    cameraZ: 5.4,
    cameraLookY: 1.18,
    cameraFov: 47,
  },
];

export class Timeline {
  public readonly state: TimelineState;

  constructor() {
    this.state = {
      progress: 0,
      phase: 'morning',
      sunDirection: new THREE.Vector3(),
      moonDirection: new THREE.Vector3(-0.35, 0.56, -0.75).normalize(),
      sunColor: new THREE.Color(),
      sunIntensity: 1.8,
      moonIntensity: 0,
      ambientSky: new THREE.Color(),
      ambientGround: new THREE.Color(),
      ambientIntensity: 0.9,
      skyZenith: new THREE.Color(),
      skyHorizon: new THREE.Color(),
      skyGlow: new THREE.Color(),
      fogColor: new THREE.Color(),
      fogDensity: 0.018,
      exposure: 1.0,
      starVisibility: 0,
      mistOpacity: 0.5,
      dewVisibility: 1.0,
      windStrength: 0.4,
      grassHeightScale: 0.65,
      grassTint: new THREE.Color(),
      grassTipTint: new THREE.Color(),
      seedDispersalRate: 0,
      ambientAudioWind: 0.3,
      ambientAudioRustle: 0.25,
      cameraHeight: 1.1,
      cameraZ: 7.2,
      cameraLookY: 0.72,
      cameraFov: 44,
    };
    this.update(0);
  }

  public update(rawProgress: number): TimelineState {
    const p = clamp(rawProgress, 0, 1);
    const s = this.state;
    s.progress = p;

    if (p < 0.2) s.phase = 'morning';
    else if (p < 0.5) s.phase = 'afternoon';
    else if (p < 0.75) s.phase = 'golden';
    else s.phase = 'night';

    let k0 = KEYFRAMES[0];
    let k1 = KEYFRAMES[KEYFRAMES.length - 1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (p >= KEYFRAMES[i].t && p <= KEYFRAMES[i + 1].t) {
        k0 = KEYFRAMES[i];
        k1 = KEYFRAMES[i + 1];
        break;
      }
    }

    const local = k1.t > k0.t ? (p - k0.t) / (k1.t - k0.t) : 0;
    const e = smoothstep(0, 1, local);

    const elev = lerp(k0.sunElevation, k1.sunElevation, e);
    const azim = lerp(k0.sunAzimuth, k1.sunAzimuth, e);
    s.sunDirection.set(
      Math.sin(azim) * Math.cos(elev),
      Math.sin(elev),
      -Math.cos(azim) * Math.cos(elev)
    ).normalize();

    // Moon rises smoothly as night approaches
    const moonElev = lerp(0.18, 0.56, smoothstep(0.62, 1.0, p));
    const moonAzim = lerp(-0.55, -0.22, smoothstep(0.62, 1.0, p));
    s.moonDirection.set(
      Math.sin(moonAzim) * Math.cos(moonElev),
      Math.sin(moonElev),
      -Math.cos(moonAzim) * Math.cos(moonElev)
    ).normalize();

    s.sunColor.copy(k0.sunColor).lerp(k1.sunColor, e);
    s.sunIntensity = lerp(k0.sunIntensity, k1.sunIntensity, e);
    s.moonIntensity = lerp(k0.moonIntensity, k1.moonIntensity, e);
    s.ambientSky.copy(k0.ambientSky).lerp(k1.ambientSky, e);
    s.ambientGround.copy(k0.ambientGround).lerp(k1.ambientGround, e);
    s.ambientIntensity = lerp(k0.ambientIntensity, k1.ambientIntensity, e);
    s.skyZenith.copy(k0.skyZenith).lerp(k1.skyZenith, e);
    s.skyHorizon.copy(k0.skyHorizon).lerp(k1.skyHorizon, e);
    s.skyGlow.copy(k0.skyGlow).lerp(k1.skyGlow, e);
    s.fogColor.copy(k0.fogColor).lerp(k1.fogColor, e);
    s.fogDensity = lerp(k0.fogDensity, k1.fogDensity, e);
    s.exposure = lerp(k0.exposure, k1.exposure, e);
    s.starVisibility = lerp(k0.starVisibility, k1.starVisibility, e);
    s.mistOpacity = lerp(k0.mistOpacity, k1.mistOpacity, e);
    s.dewVisibility = lerp(k0.dewVisibility, k1.dewVisibility, e);
    s.windStrength = lerp(k0.windStrength, k1.windStrength, e);
    s.grassHeightScale = lerp(k0.grassHeightScale, k1.grassHeightScale, e);
    s.grassTint.copy(k0.grassTint).lerp(k1.grassTint, e);
    s.grassTipTint.copy(k0.grassTipTint).lerp(k1.grassTipTint, e);
    s.seedDispersalRate = lerp(k0.seedDispersalRate, k1.seedDispersalRate, e);
    s.ambientAudioWind = lerp(k0.ambientAudioWind, k1.ambientAudioWind, e);
    s.ambientAudioRustle = lerp(k0.ambientAudioRustle, k1.ambientAudioRustle, e);
    s.cameraHeight = lerp(k0.cameraHeight, k1.cameraHeight, e);
    s.cameraZ = lerp(k0.cameraZ, k1.cameraZ, e);
    s.cameraLookY = lerp(k0.cameraLookY, k1.cameraLookY, e);
    s.cameraFov = lerp(k0.cameraFov, k1.cameraFov, e);

    return s;
  }
}
