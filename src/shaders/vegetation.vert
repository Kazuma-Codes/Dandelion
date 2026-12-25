uniform float uTime;
uniform float uWindStrength;
uniform vec2 uWindDir;

varying vec2 vUv;
varying vec3 vNormalWorld;
varying float vFogDepth;

void main() {
  vUv = uv;
  vec3 pos = position;
  float h = clamp(pos.y, 0.0, 1.5);
  float sway = sin(uTime * 1.4 + pos.x * 1.8 + pos.z * 1.3) * uWindStrength * h * h * 0.14;
  pos.x += uWindDir.x * sway;
  pos.z += uWindDir.y * sway;

  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
