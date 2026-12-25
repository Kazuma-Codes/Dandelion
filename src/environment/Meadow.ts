import * as THREE from 'three';
import { TimelineState } from '../animation/Timeline';
import { QualityProfile } from '../utils/performance';
import { Terrain } from './Terrain';
import { Sky } from './Sky';
import { Lighting } from './Lighting';
import { Atmosphere } from './Atmosphere';

export class Meadow {
  public readonly group = new THREE.Group();
  public readonly terrain: Terrain;
  public readonly sky: Sky;
  public readonly lighting: Lighting;
  public readonly atmosphere: Atmosphere;

  constructor(quality: QualityProfile) {
    this.terrain = new Terrain(quality.terrainSegments);
    this.sky = new Sky();
    this.lighting = new Lighting(quality.shadowMapSize);
    this.atmosphere = new Atmosphere(quality.ambientPollenCount, quality.dewdropCount);

    this.group.add(this.sky.group);
    this.group.add(this.lighting.group);
    this.group.add(this.terrain.group);
    this.group.add(this.atmosphere.group);
  }

  public update(state: TimelineState, elapsed: number, renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
    this.sky.update(state, elapsed);
    this.lighting.update(state, renderer);
    this.terrain.update(state);
    this.atmosphere.update(state, elapsed, scene);
  }

  public dispose(): void {
    this.terrain.dispose();
    this.sky.dispose();
    this.lighting.dispose();
    this.atmosphere.dispose();
  }
}
