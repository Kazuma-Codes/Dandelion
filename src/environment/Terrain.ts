import * as THREE from 'three';
import { createSeededRandom, fbm2D } from '../utils/seededRandom';
import { TimelineState } from '../animation/Timeline';

export function getTerrainHeight(x: number, z: number): number {
  // Rolling pastoral meadow hills with multi-scale natural contours
  const n1 = Math.sin(x * 0.042 + 0.35) * Math.cos(z * 0.038 - 0.15) * 0.95;
  const n2 = fbm2D(x * 0.065 + 12.3, z * 0.065 - 4.1, 4) * 1.35 - 0.65;
  const micro = (fbm2D(x * 0.32 + 2.7, z * 0.32 + 5.1, 2) - 0.5) * 0.12;
  // Gentle multi-ridge countryside horizon
  const distFromValley = Math.hypot(x * 0.65, z + 24);
  const hillRise = Math.pow(Math.max(0, (distFromValley - 36) * 0.024), 1.22);
  const ridgeUndulation =
    (Math.sin(x * 0.035 + 1.1) * 0.65 + Math.cos(x * 0.08 - 0.5) * 0.35) *
    Math.max(0, (distFromValley - 32) * 0.055);
  const fgFlatten = Math.exp(-((x * x) / 38 + ((z - 2) * (z - 2)) / 30)) * 0.72;
  return (n1 + n2 + micro) * (1 - fgFlatten * 0.62) + hillRise + ridgeUndulation;
}

function createMeadowGroundTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  const rng = createSeededRandom(9941);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;
      const n =
        0.5 +
        0.25 * Math.sin(nx * Math.PI * 4 + Math.cos(ny * Math.PI * 4)) +
        0.15 * Math.cos(ny * Math.PI * 8 - Math.sin(nx * Math.PI * 6)) +
        0.1 * (rng() - 0.5);

      const moss = Math.max(0, Math.min(1, n));
      cImg.data[idx] = 28 + moss * 26 + rng() * 8;
      cImg.data[idx + 1] = 44 + moss * 34 + rng() * 10;
      cImg.data[idx + 2] = 15 + moss * 12 + rng() * 5;
      cImg.data[idx + 3] = 255;

      const bv = Math.floor(90 + moss * 110 + (rng() - 0.5) * 45);
      bImg.data[idx] = bv;
      bImg.data[idx + 1] = bv;
      bImg.data[idx + 2] = bv;
      bImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  for (let i = 0; i < 2400; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 6 + rng() * 16;
    const ang = rng() * Math.PI * 2;
    const isDry = rng() > 0.45;
    cCtx.strokeStyle = isDry
      ? `rgba(${92 + Math.floor(rng() * 30)}, ${80 + Math.floor(rng() * 24)}, ${44 + Math.floor(rng() * 14)}, 0.4)`
      : `rgba(${34 + Math.floor(rng() * 22)}, ${64 + Math.floor(rng() * 28)}, ${20 + Math.floor(rng() * 10)}, 0.45)`;
    cCtx.lineWidth = 1 + rng() * 1.4;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    cCtx.stroke();

    bCtx.strokeStyle = 'rgba(220,220,220,0.28)';
    bCtx.lineWidth = 1.2;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(38, 38);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(38, 38);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createFineTreelineTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const rng = createSeededRandom(7713);
  // Natural irregular distant treeline ridge (fine leafy stippling, not giant spheres)
  for (let x = 0; x < w; x += 2) {
    const nx = x / w;
    const ridge =
      0.34 +
      0.22 * Math.sin(nx * Math.PI * 10 + 0.5) +
      0.16 * Math.cos(nx * Math.PI * 24 - 1.2) +
      0.12 * Math.sin(nx * Math.PI * 52) +
      (rng() - 0.5) * 0.14;
    const topY = h * (1 - Math.max(0.12, Math.min(0.88, ridge)));
    const grad = ctx.createLinearGradient(0, topY, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.92)');
    grad.addColorStop(1, 'rgba(255,255,255,0.98)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, topY, 2.5, h - topY);
  }

  // Fine scattered treetop stipples for organic silhouette edge
  for (let i = 0; i < 650; i++) {
    const x = rng() * w;
    const nx = x / w;
    const ridge =
      0.34 +
      0.22 * Math.sin(nx * Math.PI * 10 + 0.5) +
      0.16 * Math.cos(nx * Math.PI * 24 - 1.2);
    const y = h * (1 - ridge) + (rng() - 0.5) * 18;
    const r = 2 + rng() * 5.5;
    ctx.fillStyle = `rgba(255,255,255,${0.3 + rng() * 0.55})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export class Terrain {
  public readonly group = new THREE.Group();
  public readonly mesh: THREE.Mesh;
  public readonly geometry: THREE.PlaneGeometry;
  public readonly material: THREE.MeshStandardMaterial;
  private readonly textures: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  private readonly treelineRing: THREE.Mesh;
  private readonly treeTexture: THREE.CanvasTexture;
  private readonly treeMaterial: THREE.MeshStandardMaterial;
  private readonly colTreeDay = new THREE.Color('#2c4627');
  private readonly colTreeWarm = new THREE.Color('#474c2c');
  private readonly colTreeNight = new THREE.Color('#0c1726');

  constructor(segments = 128) {
    const size = 280;
    this.geometry = new THREE.PlaneGeometry(size, size, segments, segments);
    this.geometry.rotateX(-Math.PI / 2);

    const pos = this.geometry.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = getTerrainHeight(x, z);
      pos.setY(i, h);

      const patch = fbm2D(x * 0.14 + 3.1, z * 0.14 + 7.7, 3);
      const dry = Math.max(0, patch - 0.5) * 0.65;
      c.setRGB(
        0.54 + dry * 0.32 + patch * 0.2,
        0.68 + patch * 0.24 - dry * 0.08,
        0.44 + patch * 0.15
      );
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometry.computeVertexNormals();

    this.textures = createMeadowGroundTextures();
    this.material = new THREE.MeshStandardMaterial({
      map: this.textures.map,
      bumpMap: this.textures.bumpMap,
      bumpScale: 0.08,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'meadow-terrain';
    this.group.add(this.mesh);

    // Subtle low distant woodland treeline hugging the far valley ridge cleanly grounded in terrain
    this.treeTexture = createFineTreelineTexture();
    const ringGeo = new THREE.CylinderGeometry(118, 118, 5.2, 96, 1, true, Math.PI * 0.35, Math.PI * 1.3);
    const rPos = ringGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const ry = rPos.getY(i);
      const rz = rPos.getZ(i) - 6;
      const groundY = getTerrainHeight(rx, rz);
      rPos.setY(i, ry + groundY + 1.4);
    }
    ringGeo.computeVertexNormals();
    this.treeMaterial = new THREE.MeshStandardMaterial({
      map: this.treeTexture,
      color: new THREE.Color('#2c4627'),
      roughness: 1.0,
      metalness: 0.0,
      transparent: true,
      alphaTest: 0.28,
      side: THREE.DoubleSide,
    });

    this.treelineRing = new THREE.Mesh(ringGeo, this.treeMaterial);
    this.treelineRing.position.set(0, 0, -6);
    this.treelineRing.name = 'distant-treeline';
    this.group.add(this.treelineRing);
  }

  public update(state: TimelineState): void {
    const nightT = state.starVisibility;
    this.treeMaterial.color
      .copy(this.colTreeDay)
      .lerp(this.colTreeWarm, Math.max(0, 1 - state.sunDirection.y) * (1 - nightT) * 0.4)
      .lerp(this.colTreeNight, nightT * 0.88);
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.textures.map.dispose();
    this.textures.bumpMap.dispose();
    this.treelineRing.geometry.dispose();
    this.treeMaterial.dispose();
    this.treeTexture.dispose();
  }
}
