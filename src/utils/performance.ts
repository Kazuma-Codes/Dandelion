export interface QualityProfile {
  isMobile: boolean;
  enableBloom: boolean;
  pixelRatio: number;
  grassCount: number;
  farGrassCount: number;
  heroDandelionCount: number;
  midDandelionCount: number;
  farDandelionCount: number;
  floatingSeedMax: number;
  ambientPollenCount: number;
  dewdropCount: number;
  shadowMapSize: number;
  terrainSegments: number;
}

export function detectQualityProfile(): QualityProfile {
  const isTouch =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);
  const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const isMobile = (isTouch && width < 900) || width < 700;
  const isTablet = !isMobile && isTouch && width < 1200;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  const mem =
    typeof navigator !== 'undefined' && 'deviceMemory' in navigator
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8
      : 8;
  const isLowEnd = cores <= 4 || mem <= 4;

  if (isMobile && isLowEnd) {
    return {
      isMobile: true,
      enableBloom: false,
      pixelRatio: Math.min(dpr, 1.15),
      grassCount: 14000,
      farGrassCount: 8000,
      heroDandelionCount: 14,
      midDandelionCount: 65,
      farDandelionCount: 120,
      floatingSeedMax: 180,
      ambientPollenCount: 90,
      dewdropCount: 100,
      shadowMapSize: 512,
      terrainSegments: 72,
    };
  }

  if (isMobile) {
    return {
      isMobile: true,
      enableBloom: true,
      pixelRatio: Math.min(dpr, 1.25),
      grassCount: 20000,
      farGrassCount: 12000,
      heroDandelionCount: 16,
      midDandelionCount: 80,
      farDandelionCount: 150,
      floatingSeedMax: 240,
      ambientPollenCount: 120,
      dewdropCount: 140,
      shadowMapSize: 512,
      terrainSegments: 84,
    };
  }

  if (isTablet || isLowEnd) {
    return {
      isMobile: false,
      enableBloom: true,
      pixelRatio: Math.min(dpr, 1.35),
      grassCount: 34000,
      farGrassCount: 20000,
      heroDandelionCount: 20,
      midDandelionCount: 110,
      farDandelionCount: 200,
      floatingSeedMax: 320,
      ambientPollenCount: 180,
      dewdropCount: 220,
      shadowMapSize: 1024,
      terrainSegments: 100,
    };
  }

  return {
    isMobile: false,
    enableBloom: true,
    pixelRatio: Math.min(dpr, 1.5),
    grassCount: 56000,
    farGrassCount: 32000,
    heroDandelionCount: 24,
    midDandelionCount: 150,
    farDandelionCount: 260,
    floatingSeedMax: 420,
    ambientPollenCount: 260,
    dewdropCount: 320,
    shadowMapSize: 1024,
    terrainSegments: 120,
  };
}

export class AdaptiveResolutionController {
  private currentRatio: number;
  private maxRatio: number;
  private minRatio: number;
  private frameTimes: number[] = [];
  private cooldown = 0;

  constructor(initialRatio: number, minRatio = 0.85) {
    this.currentRatio = initialRatio;
    this.maxRatio = initialRatio;
    this.minRatio = Math.min(minRatio, initialRatio);
  }

  update(deltaSeconds: number): number | null {
    if (this.cooldown > 0) {
      this.cooldown -= deltaSeconds;
      return null;
    }

    if (deltaSeconds <= 0 || deltaSeconds > 0.25) return null;
    this.frameTimes.push(deltaSeconds);
    if (this.frameTimes.length < 45) return null;

    let sum = 0;
    for (let i = 0; i < this.frameTimes.length; i++) sum += this.frameTimes[i];
    const avg = sum / this.frameTimes.length;
    this.frameTimes.length = 0;

    let next = this.currentRatio;
    if (avg > 0.028 && this.currentRatio > this.minRatio) {
      next = Math.max(this.minRatio, this.currentRatio - 0.12);
    } else if (avg < 0.017 && this.currentRatio < this.maxRatio) {
      next = Math.min(this.maxRatio, this.currentRatio + 0.06);
    }

    if (Math.abs(next - this.currentRatio) > 0.02) {
      this.currentRatio = next;
      this.cooldown = 2.0;
      return next;
    }
    return null;
  }
}
