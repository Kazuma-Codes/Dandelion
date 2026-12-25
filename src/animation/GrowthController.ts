import { clamp, smoothstep } from '../utils/seededRandom';

export type DandelionGrowthStage =
  | 'seedling'
  | 'developing'
  | 'closed'
  | 'blooming'
  | 'seedhead'
  | 'dispersing';

export interface GrowthState {
  age: number; // 0..1 individual lifecycle progress
  stage: DandelionGrowthStage;
  stemGrowth: number; // 0..1
  leafGrowth: number; // 0..1
  budScale: number; // 0..1
  petalOpen: number; // 0..1
  petalFade: number; // 1 = full yellow, 0 = withered away
  seedHeadScale: number; // 0..1
  seedHeadFluff: number; // 0..1
  dispersalAmount: number; // 0..1
}

export class GrowthController {
  /**
   * Computes continuous, reversible growth state from master timeline progress
   * plus per-entity deterministic timing and optional local boost.
   */
  public static evaluate(
    timelineProgress: number,
    growthRate: number,
    ageOffset: number,
    localBoost: number,
    out: GrowthState
  ): GrowthState {
    // Remap timeline so entities mature across slightly staggered times
    const rawAge = (timelineProgress + ageOffset * 0.14) * growthRate + localBoost;
    const age = clamp(rawAge, 0, 1.15);
    out.age = age;

    // Continuous morph curves (never discrete swaps)
    // Morning already shows emerging rosettes & young budding shoots
    out.leafGrowth = smoothstep(-0.08, 0.22, age);
    out.stemGrowth = 0.08 + 0.92 * smoothstep(0.0, 0.42, age);
    out.budScale = (0.35 + 0.65 * smoothstep(0.02, 0.32, age)) * (1 - smoothstep(0.58, 0.72, age) * 0.55);

    // Yellow flower opens wide in late morning -> full afternoon sun, then closes & yields to white pappus
    const openUp = smoothstep(0.16, 0.34, age);
    const foldBack = 1 - smoothstep(0.52, 0.67, age);
    out.petalOpen = openUp * (0.28 + 0.72 * foldBack);
    out.petalFade = smoothstep(0.14, 0.24, age) * (1 - smoothstep(0.52, 0.68, age));

    // White seed head inflates gracefully as petals fade during Golden Hour
    out.seedHeadScale = smoothstep(0.52, 0.73, age);
    out.seedHeadFluff = smoothstep(0.56, 0.78, age);

    // Seeds begin dispersing toward late Golden Hour and throughout Night
    out.dispersalAmount = smoothstep(0.68, 1.02, age);

    if (age < 0.14) out.stage = 'seedling';
    else if (age < 0.26) out.stage = 'developing';
    else if (age < 0.34) out.stage = 'closed';
    else if (age < 0.56) out.stage = 'blooming';
    else if (age < 0.72) out.stage = 'seedhead';
    else out.stage = 'dispersing';

    return out;
  }
}
