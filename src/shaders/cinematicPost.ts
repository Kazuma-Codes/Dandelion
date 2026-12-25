import * as THREE from 'three';

/**
 * Photographic optical finishing pass:
 * - Subtle natural film grain to eliminate flat digital banding in sky & twilight gradients
 * - Gentle lens vignette
 * - Subtle filmic highlight roll-off & contrast
 */
export const CinematicLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 800) },
    uTime: { value: 0.0 },
    uGrainIntensity: { value: 0.018 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uGrainIntensity;

    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 col = texture2D(tDiffuse, vUv);

      // Subtle photographic micro-grain
      float grain = (hash12(vUv * uResolution + fract(uTime) * 173.1) - 0.5) * uGrainIntensity;
      col.rgb += grain;

      // Gentle natural optical lens vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.24;
      col.rgb *= clamp(vig, 0.76, 1.0);

      gl_FragColor = vec4(max(col.rgb, 0.0), col.a);
    }
  `,
};
