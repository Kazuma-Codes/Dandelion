attribute vec3 aOffset;
attribute vec4 aParams; // x: yaw, y: height, z: width, w: phase

uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;
uniform float uHeightScale;
uniform vec3 uPointerPos;
uniform float uPointerActive;

varying float vHeightT;
varying float vRandom;
varying float vClump;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying float vFogDepth;
varying float vLateral;

void main() {
  float t = clamp(uv.y, 0.0, 1.0);
  vHeightT = t;
  vLateral = uv.x;
  vRandom = fract(sin(dot(aOffset.xz, vec2(12.9898, 78.233))) * 43758.5453);
  vClump = sin(aOffset.x * 0.45 + 1.2) * cos(aOffset.z * 0.42 - 0.7) * 0.5 + 0.5;

  float yaw = aParams.x;
  float h = aParams.y * uHeightScale;
  float w = aParams.z;
  float phase = aParams.w;

  vec3 local = position;
  local.x *= w;
  local.y *= h;

  // Natural botanical arch: firm lower sheath, gentle parabolic droop near the tip
  float arch = (0.16 + 0.22 * vRandom) * h * pow(t, 1.85);
  local.z += arch;

  // Rotate around Y axis
  float cy = cos(yaw);
  float sy = sin(yaw);
  vec3 rotated = vec3(
    local.x * cy - local.z * sy,
    local.y,
    local.x * sy + local.z * cy
  );

  vec3 worldPos = aOffset + rotated;

  // Multi-frequency traveling meadow wind waves + subtle gust eddies
  float waveA = sin(aOffset.x * 0.21 + aOffset.z * 0.14 - uTime * 1.55 + phase * 6.28);
  float waveB = sin(aOffset.x * 0.52 - aOffset.z * 0.39 - uTime * 2.45 + phase * 3.14);
  float eddy = cos(aOffset.x * 0.13 + aOffset.z * 0.29 - uTime * 0.88);
  float gust = (0.32 + 0.42 * waveA + 0.22 * waveB + 0.14 * eddy) * uWindStrength;
  float bend = gust * t * t * (0.30 + 0.20 * vRandom);

  worldPos.x += uWindDir.x * bend;
  worldPos.z += uWindDir.y * bend;
  worldPos.y -= min(h * 0.32, abs(bend) * 0.18 * t);

  // Interactive cursor / touch parting field
  vec2 toBlade = aOffset.xz - uPointerPos.xz;
  float dist = length(toBlade);
  float influence = smoothstep(2.3, 0.0, dist) * uPointerActive * t * t;
  if (influence > 0.001) {
    vec2 pushDir = dist > 0.001 ? normalize(toBlade) : vec2(1.0, 0.0);
    worldPos.xz += pushDir * influence * 0.48;
    worldPos.y -= influence * 0.15;
  }

  vWorldPos = worldPos;

  // Sculpted normal incorporating blade arch & slight lateral fold for realistic lighting
  vec3 nLocal = normalize(vec3(uv.x - 0.5, 0.55 + 0.35 * t, 0.85));
  vec3 nRot = vec3(
    nLocal.x * cy - nLocal.z * sy,
    nLocal.y,
    nLocal.x * sy + nLocal.z * cy
  );
  vNormalWorld = normalize(mix(nRot, vec3(0.0, 1.0, 0.0), 0.38 + 0.24 * t));

  vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}
