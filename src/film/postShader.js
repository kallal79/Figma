import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const LUT_PRESETS = {
  warm: { id: 0, label: 'Warm Cinema' },
  kodak: { id: 1, label: 'Kodak Amber' },
  noir: { id: 2, label: 'Noir Gold' },
  violet: { id: 3, label: 'Cosmic Violet' },
  vibrant: { id: 4, label: 'Vibrant Clay' },
};

/**
 * Custom GLSL Cinematic Finishing Pass:
 * - 5 Real-Time Cinema Color LUT Gradings (Warm Cinema, Kodak Amber, Noir Gold, Cosmic Violet, Vibrant Clay)
 * - Dynamic Chromatic Aberration (spikes subtly during morph transitions)
 * - Soft Depth-of-Field peripheral blur (heightened in Love & Star scenes)
 * - Subtle animated 35mm Film Grain & Warm/Cool Vignette
 */
export function createCinematicGradePass() {
  const shader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0.0 },
      uChromatic: { value: 0.0018 },
      uDofBlur: { value: 0.0 },
      uGrain: { value: 0.028 },
      uVignette: { value: 0.28 },
      uLutMode: { value: 0 },
      uResolution: { value: new THREE.Vector2(1280, 720) },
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
      uniform float uTime;
      uniform float uChromatic;
      uniform float uDofBlur;
      uniform float uGrain;
      uniform float uVignette;
      uniform int uLutMode;
      uniform vec2 uResolution;
      varying vec2 vUv;

      float hash12(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      vec3 applyCinemaLut(vec3 col, int mode) {
        float luma = dot(col, vec3(0.299, 0.587, 0.114));
        if (mode == 1) {
          // Kodak Amber: golden highlights, rich sepia-amber shadows
          vec3 graded = col * vec3(1.08, 0.99, 0.84) + vec3(0.025, 0.012, -0.01);
          return mix(col, graded, 0.72);
        } else if (mode == 2) {
          // Noir Gold: crisp silver monochrome preserving luminous warm gold highlights
          float goldMask = smoothstep(0.45, 0.92, luma) * clamp((col.r - col.b) * 2.0, 0.0, 1.0);
          vec3 mono = vec3(pow(luma, 1.08));
          vec3 warmGold = vec3(1.0, 0.78, 0.42) * luma;
          return mix(mono, warmGold, goldMask * 0.85);
        } else if (mode == 3) {
          // Cosmic Violet: ultraviolet deep shadows & luminous lavender highlights
          vec3 violetTint = col * vec3(0.95, 0.86, 1.18) + vec3(0.03, 0.0, 0.05) * (1.0 - luma);
          return mix(col, violetTint, 0.78);
        } else if (mode == 4) {
          // Vibrant Clay: elevated saturation & sculpted contrast
          vec3 sat = mix(vec3(luma), col, 1.32);
          return pow(max(sat, vec3(0.0)), vec3(0.96));
        }
        // Mode 0: Warm Cinema (subtle gold highlights + cool deep shadows)
        return col + vec3(0.012, 0.006, -0.008) * luma + vec3(-0.006, 0.0, 0.012) * (1.0 - luma);
      }

      void main() {
        vec2 centered = vUv - 0.5;
        float dist = length(centered);
        vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

        float caOffset = uChromatic * (0.4 + dist * 1.4);
        vec3 col;
        col.r = texture2D(tDiffuse, vUv + dir * caOffset).r;
        col.g = texture2D(tDiffuse, vUv).g;
        col.b = texture2D(tDiffuse, vUv - dir * caOffset).b;

        if (uDofBlur > 0.0005) {
          float edgeMask = smoothstep(0.2, 0.72, dist);
          float r = uDofBlur * edgeMask;
          vec3 blurCol = col * 0.4;
          blurCol += texture2D(tDiffuse, vUv + vec2(r, 0.0)).rgb * 0.15;
          blurCol += texture2D(tDiffuse, vUv - vec2(r, 0.0)).rgb * 0.15;
          blurCol += texture2D(tDiffuse, vUv + vec2(0.0, r)).rgb * 0.15;
          blurCol += texture2D(tDiffuse, vUv - vec2(0.0, r)).rgb * 0.15;
          col = mix(col, blurCol, edgeMask * 0.85);
        }

        col = applyCinemaLut(col, uLutMode);

        float grain = (hash12(vUv * uResolution + fract(uTime * 13.7) * 100.0) - 0.5) * uGrain;
        col += grain;

        float vig = smoothstep(0.32, 0.92, dist) * uVignette;
        col *= (1.0 - vig);

        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  };

  return new ShaderPass(shader);
}
