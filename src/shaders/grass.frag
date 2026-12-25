uniform vec3 uBaseColor;
uniform vec3 uTipColor;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uAmbient;
uniform float uDewVisibility;
uniform float uNightFactor;
uniform float uTime;

varying float vHeightT;
varying float vRandom;
varying float vClump;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;
varying float vFogDepth;
varying float vLateral;

void main() {
  // Fine longitudinal botanical fiber veins along blade width & subtle mottling
  float vein = 0.88 + 0.12 * sin(vLateral * 26.0 + vRandom * 12.0);
  float bladeShade = 0.82 + 0.34 * fract(vRandom * 17.3);

  vec3 freshBase = uBaseColor * (0.64 + 0.44 * vClump) * bladeShade;
  vec3 freshTip = mix(uTipColor, uTipColor * vec3(1.12, 1.06, 0.78), smoothstep(0.4, 0.95, vRandom));
  vec3 dryBlade = mix(vec3(0.24, 0.20, 0.10), vec3(0.50, 0.41, 0.20), vHeightT);
  dryBlade = mix(dryBlade, dryBlade * vec3(0.26, 0.36, 0.54), uNightFactor);

  float isDry = smoothstep(0.84, 0.94, vRandom);
  vec3 col = mix(mix(freshBase, freshTip, pow(vHeightT, 0.72)), dryBlade, isDry * 0.72) * vein;

  // Deep root-level ambient occlusion for grounded meadow thickness
  float ao = 0.14 + 0.86 * smoothstep(0.0, 0.65, vHeightT);
  col *= ao;

  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);

  float ndl = max(dot(vNormalWorld, sunDir), 0.0);
  float wrap = max(0.0, (dot(vNormalWorld, sunDir) + 0.45) / 1.45);
  float backScatter = pow(max(dot(viewDir, -sunDir), 0.0), 3.8) * pow(vHeightT, 1.45) * 0.45;
  float tipTranslucency = pow(vHeightT, 1.7) * 0.22 * wrap + backScatter;

  vec3 halfVec = normalize(sunDir + viewDir);
  float spec = pow(max(dot(vNormalWorld, halfVec), 0.0), 36.0) * (0.07 + 0.18 * uDewVisibility) * vHeightT;

  vec3 lit = col * (uAmbient + uSunColor * (ndl * 0.70 + tipTranslucency)) + uSunColor * spec;

  if (uDewVisibility > 0.01 && vHeightT > 0.58) {
    float spark = pow(max(0.0, sin(uTime * 1.45 + vRandom * 94.0 + vClump * 12.0)), 22.0);
    lit += uSunColor * spark * uDewVisibility * 0.95 * (vHeightT - 0.58);
  }

  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  lit = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(lit, 1.0);
}
