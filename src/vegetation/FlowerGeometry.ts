import * as THREE from 'three';
import { createSeededRandom } from '../utils/seededRandom';

export interface SharedDandelionResources {
  stemGeometry: THREE.BufferGeometry;
  leafGeometry: THREE.BufferGeometry;
  receptacleGeometry: THREE.SphereGeometry;
  mergedBractsGeometry: THREE.BufferGeometry;
  heroBloomGeometry: THREE.BufferGeometry;
  petalTexture: THREE.CanvasTexture;
  instancedBloomGeometry: THREE.BufferGeometry;
  seedCoreGeometry: THREE.SphereGeometry;
  filamentSpokesGeometry: THREE.BufferGeometry;
  crossedPappusGeometry: THREE.BufferGeometry;
  pappusSpriteGeometry: THREE.PlaneGeometry;
  pappusTexture: THREE.CanvasTexture;
  seedFilamentTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function createCurvedStemGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.008, 0.0145, 1.0, 7, 8);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const curveZ = Math.sin(y * Math.PI * 0.85) * 0.036;
    const curveX = Math.sin(y * Math.PI * 1.15) * 0.014;
    pos.setXYZ(i, x + curveX, y, z + curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createLeafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  const lobes = 5;
  for (let i = 1; i <= lobes; i++) {
    const t = i / lobes;
    const w = Math.sin(Math.pow(t, 0.82) * Math.PI) * 0.14 * (0.72 + 0.35 * t);
    shape.lineTo(w, t * 0.68);
    shape.lineTo(w * 0.34, t * 0.68 + 0.028);
  }
  shape.lineTo(0, 0.84);
  for (let i = lobes; i >= 1; i--) {
    const t = i / lobes;
    const w = Math.sin(Math.pow(t, 0.82) * Math.PI) * 0.14 * (0.72 + 0.35 * t);
    shape.lineTo(-w * 0.34, t * 0.68 + 0.028);
    shape.lineTo(-w, t * 0.68);
  }
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.min(1, y / 0.84);
    const archZ = Math.sin(t * Math.PI * 0.82) * 0.14 - Math.abs(x) * 0.3;
    pos.setZ(i, archZ);
  }
  geo.rotateX(-Math.PI * 0.43);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Merges all 10 reflexed involucral bracts into 1 geometry (1 draw call instead of 10 per flower).
 */
function createMergedBractsGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.0065, 0);
  shape.lineTo(-0.004, 0.048);
  shape.lineTo(0, 0.078);
  shape.lineTo(0.004, 0.048);
  shape.lineTo(0.0065, 0);
  shape.closePath();

  const base = new THREE.ShapeGeometry(shape, 2);
  const bPos = base.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bPos.count; i++) {
    const y = bPos.getY(i);
    const t = Math.min(1, y / 0.078);
    bPos.setZ(i, -t * t * 0.028);
  }
  base.computeVertexNormals();

  const rng = createSeededRandom(4177);
  const count = 10;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const quat = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const baseIdx = base.index!;
  const baseNorm = base.attributes.normal as THREE.BufferAttribute;

  for (let b = 0; b < count; b++) {
    const ba = (b / count) * Math.PI * 2 + (rng() - 0.5) * 0.18;
    euler.set(2.42, ba, 0, 'YXZ');
    quat.setFromEuler(euler);
    const ox = Math.sin(ba) * 0.024;
    const oy = -0.008;
    const oz = Math.cos(ba) * 0.024;
    const vOffset = b * bPos.count;

    for (let i = 0; i < bPos.count; i++) {
      v.set(bPos.getX(i), bPos.getY(i), bPos.getZ(i)).multiplyScalar(0.8).applyQuaternion(quat);
      positions.push(v.x + ox, v.y + oy, v.z + oz);

      n.set(baseNorm.getX(i), baseNorm.getY(i), baseNorm.getZ(i)).applyQuaternion(quat);
      normals.push(n.x, n.y, n.z);
    }
    for (let i = 0; i < baseIdx.count; i++) {
      indices.push(baseIdx.getX(i) + vOffset);
    }
  }

  base.dispose();
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setIndex(indices);
  return merged;
}

/**
 * Merges all 128 5-ring florets of a hero dandelion into ONE shared BufferGeometry
 * with per-vertex attributes (aOffset, aParams) so the GPU vertex shader opens all
 * petals radially 360 degrees in 1 draw call per flower.
 */
function createHeroBloomGeometry(): THREE.BufferGeometry {
  const segmentsY = 4;
  const pPos: number[] = [];
  const pUv: number[] = [];
  const pIdx: number[] = [];

  for (let i = 0; i <= segmentsY; i++) {
    const t = i / segmentsY;
    const y = t * 0.142;
    const halfW = 0.0032 + Math.sin(Math.pow(t, 0.72) * Math.PI * 0.82) * 0.0068;
    const archZ = Math.sin(t * Math.PI * 0.65) * 0.016 - t * t * 0.006;
    const notchDip = i === segmentsY ? -0.006 : 0;

    pPos.push(-halfW, y, archZ);
    pUv.push(0, t);
    pPos.push(0, y + notchDip, archZ + 0.0018);
    pUv.push(0.5, t);
    pPos.push(halfW, y, archZ);
    pUv.push(1, t);

    if (i < segmentsY) {
      const b = i * 3;
      pIdx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3, b + 1, b + 2, b + 4, b + 2, b + 5, b + 4);
    }
  }

  const vertsPerPetal = pPos.length / 3;
  const rings = [
    { count: 14, radius: 0.006, tilt: 0.22, scale: 0.44, y: 0.044 },
    { count: 20, radius: 0.012, tilt: 0.52, scale: 0.65, y: 0.037 },
    { count: 26, radius: 0.020, tilt: 0.84, scale: 0.84, y: 0.029 },
    { count: 32, radius: 0.028, tilt: 1.15, scale: 1.02, y: 0.020 },
    { count: 36, radius: 0.036, tilt: 1.44, scale: 1.16, y: 0.011 },
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const offsets: number[] = [];
  const params: number[] = []; // x: yaw, y: ringTilt, z: roll, w: scale
  const indices: number[] = [];
  const rng = createSeededRandom(6011);

  let vBase = 0;
  for (const ring of rings) {
    for (let p = 0; p < ring.count; p++) {
      const pyaw = (p / ring.count) * Math.PI * 2 + (rng() - 0.5) * 0.12;
      const ox = Math.sin(pyaw) * ring.radius;
      const oy = ring.y;
      const oz = Math.cos(pyaw) * ring.radius;
      const tilt = ring.tilt + (rng() - 0.5) * 0.12;
      const roll = (rng() - 0.5) * 0.16;
      const sc = ring.scale * (0.92 + rng() * 0.16);

      for (let v = 0; v < vertsPerPetal; v++) {
        positions.push(pPos[v * 3], pPos[v * 3 + 1], pPos[v * 3 + 2]);
        uvs.push(pUv[v * 2], pUv[v * 2 + 1]);
        offsets.push(ox, oy, oz);
        params.push(pyaw, tilt, roll, sc);
      }
      for (let k = 0; k < pIdx.length; k++) {
        indices.push(vBase + pIdx[k]);
      }
      vBase += vertsPerPetal;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('aOffset', new THREE.Float32BufferAttribute(offsets, 3));
  geo.setAttribute('aPetalParams', new THREE.Float32BufferAttribute(params, 4));
  geo.setIndex(indices);
  return geo;
}

function createPetalTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0.0, '#f2a800');
  grad.addColorStop(0.28, '#ffca14');
  grad.addColorStop(0.75, '#ffe02b');
  grad.addColorStop(1.0, '#ffef66');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let x = 0; x < w; x += 6) {
    ctx.fillStyle = 'rgba(205, 130, 0, 0.12)';
    ctx.fillRect(x, 0, 2, h);
  }
  const edgeGrad = ctx.createLinearGradient(0, 0, w, 0);
  edgeGrad.addColorStop(0.0, 'rgba(190, 120, 0, 0.24)');
  edgeGrad.addColorStop(0.15, 'rgba(190, 120, 0, 0.0)');
  edgeGrad.addColorStop(0.85, 'rgba(190, 120, 0, 0.0)');
  edgeGrad.addColorStop(1.0, 'rgba(190, 120, 0, 0.24)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createInstancedBloomGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cInner = new THREE.Color('#eba000');
  const cMid = new THREE.Color('#ffc712');
  const cTip = new THREE.Color('#ffe542');

  const tiers = [
    { count: 10, rInner: 0.004, rOuter: 0.044, yInner: 0.046, yOuter: 0.072, halfW: 0.009, col: cInner },
    { count: 16, rInner: 0.014, rOuter: 0.082, yInner: 0.036, yOuter: 0.064, halfW: 0.011, col: cMid },
    { count: 22, rInner: 0.024, rOuter: 0.122, yInner: 0.022, yOuter: 0.048, halfW: 0.012, col: cTip },
    { count: 26, rInner: 0.032, rOuter: 0.152, yInner: 0.008, yOuter: 0.024, halfW: 0.013, col: cTip },
  ];

  let vOffset = 0;
  for (const tier of tiers) {
    for (let i = 0; i < tier.count; i++) {
      const a = (i / tier.count) * Math.PI * 2 + tier.count * 0.37;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const tx = -sa;
      const tz = ca;

      const x0 = ca * tier.rInner;
      const z0 = sa * tier.rInner;
      const x1 = ca * tier.rOuter;
      const z1 = sa * tier.rOuter;

      positions.push(
        x0 - tx * tier.halfW * 0.4, tier.yInner, z0 - tz * tier.halfW * 0.4,
        x0 + tx * tier.halfW * 0.4, tier.yInner, z0 + tz * tier.halfW * 0.4,
        x1 + tx * tier.halfW, tier.yOuter, z1 + tz * tier.halfW,
        x1 - tx * tier.halfW, tier.yOuter, z1 - tz * tier.halfW
      );

      colors.push(
        cInner.r, cInner.g, cInner.b,
        cInner.r, cInner.g, cInner.b,
        tier.col.r, tier.col.g, tier.col.b,
        tier.col.r, tier.col.g, tier.col.b
      );

      indices.push(vOffset, vOffset + 1, vOffset + 2);
      indices.push(vOffset, vOffset + 2, vOffset + 3);
      vOffset += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createFilamentSpokesGeometry(): THREE.BufferGeometry {
  const rng = createSeededRandom(3341);
  const count = 115;
  const positions = new Float32Array(count * 2 * 3);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 1.72;
    const r = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    const theta = goldenAngle * i + (rng() - 0.5) * 0.14;
    const dir = new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r).normalize();
    const len = 0.135 + rng() * 0.028;

    const base = i * 6;
    positions[base] = dir.x * 0.015;
    positions[base + 1] = dir.y * 0.015;
    positions[base + 2] = dir.z * 0.015;
    positions[base + 3] = dir.x * len;
    positions[base + 4] = dir.y * len;
    positions[base + 5] = dir.z * len;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return geo;
}

function createCrossedPappusGeometry(): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(0.36, 0.36);
  const p2 = new THREE.PlaneGeometry(0.36, 0.36);
  p2.rotateY(Math.PI / 3);
  const p3 = new THREE.PlaneGeometry(0.36, 0.36);
  p3.rotateY((Math.PI * 2) / 3);

  const merged = new THREE.BufferGeometry();
  const planes = [p1, p2, p3];
  const totalVerts = 12;
  const pos = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const norm = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  for (let i = 0; i < planes.length; i++) {
    const g = planes[i];
    const p = g.attributes.position as THREE.BufferAttribute;
    const u = g.attributes.uv as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    pos.set(p.array as Float32Array, i * 12);
    uv.set(u.array as Float32Array, i * 8);
    norm.set(n.array as Float32Array, i * 12);
    const idx = g.index!;
    for (let k = 0; k < idx.count; k++) indices.push(idx.getX(k) + i * 4);
    g.dispose();
  }

  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setIndex(indices);
  return merged;
}

function createPappusTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const rng = createSeededRandom(8219);

  ctx.clearRect(0, 0, size, size);

  const halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.36);
  halo.addColorStop(0.0, 'rgba(245, 244, 238, 0.34)');
  halo.addColorStop(0.45, 'rgba(255, 255, 255, 0.16)');
  halo.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
  ctx.fill();

  const rays = 140;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + (rng() - 0.5) * 0.06;
    const len = size * (0.31 + rng() * 0.14);
    const ex = cx + Math.cos(a) * len;
    const ey = cy + Math.sin(a) * len;

    const grad = ctx.createLinearGradient(cx, cy, ex, ey);
    grad.addColorStop(0, 'rgba(240, 238, 228, 0.14)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.38)');
    grad.addColorStop(0.85, 'rgba(255, 255, 255, 0.56)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const tufts = 5;
    for (let b = 0; b < tufts; b++) {
      const spread = (b - 2) * 0.24 + (rng() - 0.5) * 0.1;
      const tipLen = 10 + rng() * 14;
      const bx = ex + Math.cos(a + spread + Math.PI * 0.5) * tipLen * 0.45 - Math.cos(a) * 6;
      const by = ey + Math.sin(a + spread + Math.PI * 0.5) * tipLen * 0.45 - Math.sin(a) * 6;
      const tGrad = ctx.createLinearGradient(ex * 0.85 + cx * 0.15, ey * 0.85 + cy * 0.15, bx, by);
      tGrad.addColorStop(0, 'rgba(255,255,255,0.48)');
      tGrad.addColorStop(1, 'rgba(255,255,255,0.0)');
      ctx.strokeStyle = tGrad;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(ex * 0.84 + cx * 0.16, ey * 0.84 + cy * 0.16);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createSeedFilamentTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const baseY = h * 0.92;
  const acheneTopY = h * 0.80;
  const hubY = h * 0.36;

  const seedGrad = ctx.createLinearGradient(cx - 4, baseY, cx + 4, acheneTopY);
  seedGrad.addColorStop(0, 'rgba(116, 86, 52, 0.96)');
  seedGrad.addColorStop(1, 'rgba(168, 138, 96, 0.95)');
  ctx.strokeStyle = seedGrad;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.lineTo(cx, acheneTopY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(235, 232, 224, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, acheneTopY);
  ctx.lineTo(cx, hubY);
  ctx.stroke();

  const bristles = 30;
  for (let i = 0; i < bristles; i++) {
    const t = i / (bristles - 1);
    const angle = -Math.PI * 0.92 + t * Math.PI * 0.84;
    const len = 78 + Math.sin(t * Math.PI) * 28;
    const ex = cx + Math.cos(angle) * len;
    const ey = hubY + Math.sin(angle) * len * 0.66 - 6;
    const grad = ctx.createLinearGradient(cx, hubY, ex, ey);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(cx, hubY);
    ctx.quadraticCurveTo(cx + (ex - cx) * 0.48, hubY - 18, ex, ey);
    ctx.stroke();
  }

  const g = ctx.createRadialGradient(cx, hubY, 1, cx, hubY, 18);
  g.addColorStop(0, 'rgba(255,255,255,0.75)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, hubY, 18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createSharedDandelionResources(): SharedDandelionResources {
  const stemGeometry = createCurvedStemGeometry();
  const leafGeometry = createLeafGeometry();
  const receptacleGeometry = new THREE.SphereGeometry(0.028, 10, 8);
  receptacleGeometry.scale(1.1, 0.56, 1.1);

  const mergedBractsGeometry = createMergedBractsGeometry();
  const heroBloomGeometry = createHeroBloomGeometry();
  const petalTexture = createPetalTexture();
  const instancedBloomGeometry = createInstancedBloomGeometry();
  const seedCoreGeometry = new THREE.SphereGeometry(0.014, 8, 6);
  const filamentSpokesGeometry = createFilamentSpokesGeometry();
  const crossedPappusGeometry = createCrossedPappusGeometry();
  const pappusSpriteGeometry = new THREE.PlaneGeometry(0.44, 0.44);

  const pappusTexture = createPappusTexture();
  const seedFilamentTexture = createSeedFilamentTexture();

  return {
    stemGeometry,
    leafGeometry,
    receptacleGeometry,
    mergedBractsGeometry,
    heroBloomGeometry,
    petalTexture,
    instancedBloomGeometry,
    seedCoreGeometry,
    filamentSpokesGeometry,
    crossedPappusGeometry,
    pappusSpriteGeometry,
    pappusTexture,
    seedFilamentTexture,
    dispose: () => {
      stemGeometry.dispose();
      leafGeometry.dispose();
      receptacleGeometry.dispose();
      mergedBractsGeometry.dispose();
      heroBloomGeometry.dispose();
      petalTexture.dispose();
      instancedBloomGeometry.dispose();
      seedCoreGeometry.dispose();
      filamentSpokesGeometry.dispose();
      crossedPappusGeometry.dispose();
      pappusSpriteGeometry.dispose();
      pappusTexture.dispose();
      seedFilamentTexture.dispose();
    },
  };
}
