import * as THREE from 'three';

/**
 * Generates seamless procedural clay textures (bump & roughness)
 * simulating hand-sculpted fingerprints, tool marks, and matte polymer clay grain.
 */
function createClayTextures() {
  const size = 512;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Organic thumbprint whorls and sculpting strokes
  for (let i = 0; i < 48; i++) {
    const cx = Math.random() * size;
    const cy = Math.random() * size;
    const maxR = 24 + Math.random() * 48;
    const rings = 5 + Math.floor(Math.random() * 5);
    const alpha = 0.045 + Math.random() * 0.05;
    bCtx.strokeStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    bCtx.lineWidth = 1.6 + Math.random() * 1.4;

    for (let r = 1; r <= rings; r++) {
      bCtx.beginPath();
      const radius = (r / rings) * maxR;
      bCtx.ellipse(
        cx,
        cy,
        radius,
        radius * (0.65 + Math.random() * 0.3),
        Math.random() * Math.PI,
        0,
        Math.PI * 1.65
      );
      bCtx.stroke();
    }
  }

  // Fine mineral clay grain
  const imgData = bCtx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const grain = (Math.random() - 0.5) * 18;
    data[i] = Math.max(0, Math.min(255, data[i] + grain));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + grain));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + grain));
  }
  bCtx.putImageData(imgData, 0, 0);

  const bumpTexture = new THREE.CanvasTexture(bumpCanvas);
  bumpTexture.wrapS = THREE.RepeatWrapping;
  bumpTexture.wrapT = THREE.RepeatWrapping;
  bumpTexture.repeat.set(2, 2);

  return { bumpTexture };
}

const sharedTextures = createClayTextures();

/**
 * Creates a physical clay MeshStandardMaterial enhanced with:
 * - Subsurface-scattering rim glow
 * - Organic clay melt displacement during transitions
 * - Interactive tactile surface ripple when touched/hovered
 * - Live palette theme tinting support
 */
export function createClayMaterial({
  color = '#c96f4b',
  roughness = 0.78,
  metalness = 0.03,
  bumpScale = 0.034,
  emissive = '#000000',
  emissiveIntensity = 0.0,
  rimColor = '#f5b855',
  rimStrength = 0.28,
} = {}) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    bumpMap: sharedTextures.bumpTexture,
    bumpScale,
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
  });

  mat.userData.baseColor = new THREE.Color(color);
  mat.userData.uRimColor = { value: new THREE.Color(rimColor) };
  mat.userData.uRimStrength = { value: rimStrength };
  mat.userData.uMelt = { value: 0.0 };
  mat.userData.uTime = { value: 0.0 };
  mat.userData.uTouchPos = { value: new THREE.Vector3(0, 0, 0) };
  mat.userData.uTouchStrength = { value: 0.0 };

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = mat.userData.uRimColor;
    shader.uniforms.uRimStrength = mat.userData.uRimStrength;
    shader.uniforms.uMelt = mat.userData.uMelt;
    shader.uniforms.uTime = mat.userData.uTime;
    shader.uniforms.uTouchPos = mat.userData.uTouchPos;
    shader.uniforms.uTouchStrength = mat.userData.uTouchStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uMelt;
        uniform float uTime;
        uniform vec3 uTouchPos;
        uniform float uTouchStrength;
        varying vec3 vClayLocalPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vClayLocalPos = position;
        if (uMelt > 0.001) {
          float wobble = sin(position.x * 4.5 + uTime * 2.4) *
                         cos(position.y * 4.5 - uTime * 2.0) *
                         sin(position.z * 4.5 + uTime * 1.7);
          transformed += normal * wobble * 0.16 * uMelt;
          transformed.y -= uMelt * 0.12 * (1.0 - smoothstep(-1.0, 1.0, position.y));
        }
        if (uTouchStrength > 0.001) {
          vec4 wp = modelMatrix * vec4(transformed, 1.0);
          float dTouch = distance(wp.xyz, uTouchPos);
          float ripple = sin(dTouch * 9.0 - uTime * 8.0) * exp(-dTouch * 2.2);
          transformed += normal * ripple * 0.065 * uTouchStrength;
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        varying vec3 vClayLocalPos;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 clayViewDir = normalize(vViewPosition);
        float clayRim = 1.0 - max(dot(normalize(vNormal), clayViewDir), 0.0);
        clayRim = pow(clamp(clayRim, 0.0, 1.0), 2.5);
        gl_FragColor.rgb += uRimColor * clayRim * uRimStrength;
        #include <dithering_fragment>`
      );
  };

  return mat;
}
