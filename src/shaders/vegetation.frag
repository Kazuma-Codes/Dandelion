uniform vec3 uColor;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uAmbient;

varying vec2 vUv;
varying vec3 vNormalWorld;
varying float vFogDepth;

void main() {
  float wrap = max(0.0, (dot(vNormalWorld, normalize(uSunDir)) + 0.5) / 1.5);
  vec3 lit = uColor * (uAmbient + uSunColor * wrap * 0.9);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  lit = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));
  gl_FragColor = vec4(lit, 1.0);
}
