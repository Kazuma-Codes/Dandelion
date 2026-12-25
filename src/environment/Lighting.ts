import * as THREE from 'three';
import { TimelineState } from '../animation/Timeline';

export class Lighting {
  public readonly group = new THREE.Group();
  public readonly sunLight: THREE.DirectionalLight;
  public readonly moonLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly rimLight: THREE.DirectionalLight;
  private readonly colNightRim = new THREE.Color('#7ca8ea');

  constructor(shadowMapSize = 2048) {
    this.sunLight = new THREE.DirectionalLight('#fff4df', 2.6);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 48;
    const d = 12;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.group.add(this.sunLight);

    this.moonLight = new THREE.DirectionalLight('#9ab8ee', 0.0);
    this.moonLight.position.set(-8, 14, -18);
    this.group.add(this.moonLight);

    this.hemiLight = new THREE.HemisphereLight('#9cc6ec', '#2e4421', 1.0);
    this.group.add(this.hemiLight);

    // Subtle backlight rim for translucent yellow petals & glowing white pappus
    this.rimLight = new THREE.DirectionalLight('#ffe4bc', 0.45);
    this.rimLight.position.set(0, 6, -14);
    this.group.add(this.rimLight);
  }

  public update(state: TimelineState, renderer: THREE.WebGLRenderer): void {
    this.sunLight.position.copy(state.sunDirection).multiplyScalar(24);
    this.sunLight.position.y = Math.max(2.2, this.sunLight.position.y);
    this.sunLight.color.copy(state.sunColor);
    this.sunLight.intensity = state.sunIntensity;

    this.moonLight.position.copy(state.moonDirection).multiplyScalar(22);
    this.moonLight.intensity = state.moonIntensity;

    this.hemiLight.color.copy(state.ambientSky);
    this.hemiLight.groundColor.copy(state.ambientGround);
    this.hemiLight.intensity = state.ambientIntensity;

    // Warm rim at sunset, cool silver rim at night
    this.rimLight.color.copy(state.sunIntensity > 0.3 ? state.skyGlow : this.colNightRim);
    this.rimLight.intensity = state.sunIntensity > 0.3 ? 0.45 + (1 - state.sunDirection.y) * 0.25 : state.moonIntensity * 0.55;

    renderer.toneMappingExposure = state.exposure;
  }

  public dispose(): void {
    this.sunLight.shadow.map?.dispose();
  }
}
