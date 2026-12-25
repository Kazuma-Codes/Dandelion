import * as THREE from 'three';

export interface WindSample {
  x: number;
  z: number;
  strength: number;
  gust: number;
}

export class WindField {
  public direction = new THREE.Vector2(0.88, -0.47).normalize();
  public strength = 0.5;
  public time = 0;
  private gustBoost = 0;

  public update(elapsedTime: number, delta: number, baseStrength: number, motionScale: number): void {
    this.time = elapsedTime;
    // Gently shift wind direction over time
    const angle = -0.48 + Math.sin(elapsedTime * 0.08) * 0.24 + Math.cos(elapsedTime * 0.031) * 0.12;
    this.direction.set(Math.cos(angle), Math.sin(angle));

    // Smooth breeze wave + decay any interactive gust boost
    this.gustBoost = Math.max(0, this.gustBoost - delta * 0.45);
    const wave = 0.78 + 0.22 * Math.sin(elapsedTime * 0.45) + 0.12 * Math.sin(elapsedTime * 1.13);
    this.strength = (baseStrength * wave + this.gustBoost) * motionScale;
  }

  public addGust(amount: number): void {
    this.gustBoost = Math.min(1.4, this.gustBoost + amount);
  }

  public sample(x: number, z: number, out: WindSample): WindSample {
    const t = this.time;
    const waveA = Math.sin(x * 0.22 + z * 0.14 - t * 1.45);
    const waveB = Math.sin(x * 0.48 - z * 0.37 - t * 2.15 + 1.4);
    const waveC = Math.cos(z * 0.31 + t * 0.85);
    const gust = Math.max(0, 0.55 + 0.45 * waveA + 0.25 * waveB + 0.15 * waveC);
    const s = this.strength * gust;
    out.x = this.direction.x * s;
    out.z = this.direction.y * s;
    out.strength = s;
    out.gust = gust;
    return out;
  }
}
