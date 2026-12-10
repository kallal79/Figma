import * as THREE from 'three';

/**
 * GPU-accelerated 18,000-particle Clay & Light Morphing System
 * with interactive pointer repulsion/swirl.
 */
export function createMorphParticleSystem(morphTargets, particleCount) {
  const geometry = new THREE.BufferGeometry();

  const initialPos = new Float32Array(morphTargets[0]);
  const targetPos = new Float32Array(morphTargets[0]);
  const seeds = new Float32Array(particleCount);
  for (let i = 0; i < particleCount; i++) {
    seeds[i] = Math.random();
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(initialPos, 3));
  geometry.setAttribute('aTarget', new THREE.BufferAttribute(targetPos, 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uMorph: { value: 0.0 },
      uTime: { value: 0.0 },
      uOpacity: { value: 0.2 },
      uVortex: { value: 0.0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      uColorA: { value: new THREE.Color('#e87444') },
      uColorB: { value: new THREE.Color('#f5b855') },
      uTouchPos: { value: new THREE.Vector3(0, 0, 0) },
      uTouchStrength: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uMorph;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uVortex;
      uniform vec3 uTouchPos;
      uniform float uTouchStrength;

      attribute vec3 aTarget;
      attribute float aSeed;

      varying float vSeed;
      varying float vSwirl;

      void main() {
        vSeed = aSeed;

        float localMorph = clamp((uMorph - aSeed * 0.22) / 0.78, 0.0, 1.0);
        localMorph = smoothstep(0.0, 1.0, localMorph);

        vec3 basePos = mix(position, aTarget, localMorph);

        float burst = sin(localMorph * 3.14159265);
        vSwirl = burst;

        float angle = burst * (2.2 + aSeed * 2.5) + uTime * 0.45 + aSeed * 6.2831;
        float radius = burst * (0.35 + aSeed * 0.75);
        vec3 swirlOffset = vec3(
          cos(angle) * radius,
          sin(angle * 0.7 + aSeed * 3.14) * radius * 0.65,
          sin(angle) * radius
        );

        vec3 drift = vec3(
          sin(uTime * 0.9 + aSeed * 18.0),
          cos(uTime * 0.8 + aSeed * 23.0),
          sin(uTime * 0.7 + aSeed * 13.0)
        ) * 0.025;

        vec3 finalPos = basePos + swirlOffset + drift;

        // Gravitational spiral collapse vortex (Scene 7 Impermanence)
        if (uVortex > 0.001) {
          float spin = uTime * 1.4 + (1.0 - clamp(length(finalPos) / 3.5, 0.0, 1.0)) * 5.0 * uVortex;
          float cs = cos(spin * uVortex * 0.45);
          float sn = sin(spin * uVortex * 0.45);
          finalPos.xz = mat2(cs, -sn, sn, cs) * finalPos.xz;
          finalPos *= mix(1.0, 0.52 + 0.35 * sin(aSeed * 6.28 + uTime), uVortex);
        }

        // Interactive cursor swirl/repulsion near touched point
        if (uTouchStrength > 0.001) {
          vec3 diff = finalPos - uTouchPos;
          float d = length(diff);
          float influence = exp(-d * 1.4) * uTouchStrength;
          finalPos += normalize(diff + vec3(0.001)) * influence * 0.45;
        }

        vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float baseSize = mix(9.0, 21.0, burst);
        gl_PointSize = baseSize * uPixelRatio * (1.0 / max(1.2, -mvPosition.z));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColorA;
      uniform vec3 uColorB;

      varying float vSeed;
      varying float vSwirl;

      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        if (dist > 0.5) discard;

        float soft = smoothstep(0.5, 0.05, dist);
        vec3 col = mix(uColorA, uColorB, fract(vSeed * 7.13) * 0.65 + vSwirl * 0.35);
        float alpha = soft * uOpacity * (0.65 + vSwirl * 0.55);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);

  let currentFromIdx = 0;
  let currentToIdx = 0;

  function setMorphPair(fromIndex, toIndex) {
    if (fromIndex !== currentFromIdx) {
      geometry.attributes.position.array.set(morphTargets[fromIndex]);
      geometry.attributes.position.needsUpdate = true;
      currentFromIdx = fromIndex;
    }
    if (toIndex !== currentToIdx) {
      geometry.attributes.aTarget.array.set(morphTargets[toIndex]);
      geometry.attributes.aTarget.needsUpdate = true;
      currentToIdx = toIndex;
    }
  }

  return {
    points,
    material,
    setMorphPair,
  };
}
