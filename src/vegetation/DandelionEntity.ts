import * as THREE from 'three';
import { GrowthState } from '../animation/GrowthController';

export interface DandelionEntityParams {
  id: number;
  position: THREE.Vector3;
  height: number;
  growthRate: number;
  ageOffset: number;
  flowerSize: number;
  windSensitivity: number;
  stemStiffness: number;
  swayFrequency: number;
  phaseOffset: number;
  seedCount: number;
  seedReleaseProbability: number;
  interactionRadius: number;
  yaw: number;
  leafCount: number;
  leanAngle: number;
}

export interface AttachedSeedSlot {
  baseDir: THREE.Vector3;
  threshold: number;
  pointIndex: number;
}

export class DandelionEntity {
  public readonly params: DandelionEntityParams;
  public readonly growth: GrowthState = {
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

  public swayX = 0;
  public swayZ = 0;
  public pointerLeanX = 0;
  public pointerLeanZ = 0;
  public localGrowthBoost = 0;
  public localGrowthTarget = 0;
  public lastTouchBurst = -10;
  public readonly headWorldPosition = new THREE.Vector3();

  public group?: THREE.Group;
  public stemPivot?: THREE.Group;
  public headGroup?: THREE.Group;
  public leafGroup?: THREE.Group;
  public petalMesh?: THREE.Mesh;
  public petalShader?: THREE.ShaderMaterial;
  public seedHeadGroup?: THREE.Group;
  public pappusSprite?: THREE.Sprite;
  public seedCoreMesh?: THREE.Mesh;
  public pappusMaterial?: THREE.SpriteMaterial;
  public attachedSeeds?: AttachedSeedSlot[];

  constructor(params: DandelionEntityParams) {
    this.params = params;
    this.headWorldPosition.set(params.position.x, params.position.y + params.height, params.position.z);
  }
}
