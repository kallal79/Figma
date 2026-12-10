import * as THREE from 'three';
import { createClayMaterial } from './clayMaterial.js';

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function applyHandSculptDisplacement(geometry, amplitude = 0.04, freq = 3.2, seed = 1) {
  const pos = geometry.attributes.position;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const hasNormals = Boolean(geometry.attributes.normal);

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (hasNormals) {
      n.fromBufferAttribute(geometry.attributes.normal, i);
    } else {
      n.copy(v).normalize();
    }
    const wave =
      Math.sin(v.x * freq + seed) *
        Math.cos(v.y * (freq * 1.13) - seed * 0.7) *
        Math.sin(v.z * (freq * 0.91) + seed * 1.3) +
      0.45 * Math.sin(v.x * freq * 2.3 + v.y * freq * 1.7 + seed);
    v.addScaledVector(n, wave * amplitude);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function sampleGroupPoints(group, count) {
  group.updateMatrixWorld(true);
  const meshes = [];
  group.traverse((obj) => {
    if (obj.isMesh && !obj.userData.skipSample && obj.geometry && obj.geometry.attributes.position) {
      meshes.push(obj);
    }
  });

  const result = new Float32Array(count * 3);
  if (meshes.length === 0) return result;

  const rand = seededRandom(4201);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const p = new THREE.Vector3();

  const weights = meshes.map((m) => Math.max(1, m.geometry.attributes.position.count));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  for (let i = 0; i < count; i++) {
    let pick = rand() * totalWeight;
    let chosen = meshes[0];
    for (let m = 0; m < meshes.length; m++) {
      pick -= weights[m];
      if (pick <= 0) {
        chosen = meshes[m];
        break;
      }
    }

    const posAttr = chosen.geometry.attributes.position;
    const indexAttr = chosen.geometry.index;

    if (indexAttr && indexAttr.count >= 3) {
      const triIdx = Math.floor(rand() * (indexAttr.count / 3)) * 3;
      a.fromBufferAttribute(posAttr, indexAttr.getX(triIdx));
      b.fromBufferAttribute(posAttr, indexAttr.getX(triIdx + 1));
      c.fromBufferAttribute(posAttr, indexAttr.getX(triIdx + 2));
    } else {
      const triIdx = Math.floor(rand() * (posAttr.count / 3)) * 3;
      a.fromBufferAttribute(posAttr, triIdx);
      b.fromBufferAttribute(posAttr, Math.min(posAttr.count - 1, triIdx + 1));
      c.fromBufferAttribute(posAttr, Math.min(posAttr.count - 1, triIdx + 2));
    }

    let u = rand();
    let v = rand();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const w = 1 - u - v;
    p.set(
      a.x * w + b.x * u + c.x * v,
      a.y * w + b.y * u + c.y * v,
      a.z * w + b.z * u + c.z * v
    );
    p.applyMatrix4(chosen.matrixWorld);

    result[i * 3] = p.x + (rand() - 0.5) * 0.035;
    result[i * 3 + 1] = p.y + (rand() - 0.5) * 0.035;
    result[i * 3 + 2] = p.z + (rand() - 0.5) * 0.035;
  }

  return result;
}

export function createGlowSpriteTexture(innerColor = '#ffffff', outerColor = 'rgba(245,184,85,0)') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.32, 'rgba(255, 226, 168, 0.72)');
  grad.addColorStop(0.7, 'rgba(245, 184, 85, 0.18)');
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Creates a soft volumetric light shaft cone for atmospheric studio lighting.
 */
function createVolumetricBeam() {
  const geo = new THREE.ConeGeometry(3.4, 9.5, 36, 1, true);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#f5b855') },
      uIntensity: { value: 0.18 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.2);
        float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float alpha = edge * verticalFade * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.4, 2.2, -0.4);
  mesh.rotation.z = -0.18;
  mesh.userData.skipSample = true;
  return { mesh, mat };
}

export function buildAllSculptures() {
  const clayMaterials = [];
  const registerMat = (mat) => {
    clayMaterials.push(mat);
    return mat;
  };
  const glowSprite = createGlowSpriteTexture('#fff7dc');

  // Volumetric studio beam + optional Sculptor's Clay Turntable Pedestal
  const volumetricBeam = createVolumetricBeam();

  const turntableGroup = new THREE.Group();
  turntableGroup.position.y = -1.38;
  turntableGroup.visible = false;
  const turntableMat = registerMat(
    createClayMaterial({ color: '#382f2d', roughness: 0.72, bumpScale: 0.018, rimColor: '#f5b855', rimStrength: 0.2 })
  );
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.16, 48), turntableMat);
  disc.receiveShadow = true;
  disc.userData.skipSample = true;
  const ringGroove = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, 0.025, 10, 48),
    createClayMaterial({ color: '#c87d4b', roughness: 0.65, rimColor: '#ffd27d' })
  );
  ringGroove.rotation.x = Math.PI / 2;
  ringGroove.position.y = 0.08;
  ringGroove.userData.skipSample = true;
  turntableGroup.add(disc, ringGroove);

  const enableShadows = (group) => {
    group.traverse((obj) => {
      if (obj.isMesh && !obj.userData.skipSample) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  };

  // =========================================================================
  // 0. OPENING SHOT: Sculpted Clay Sphere in the Void + Tiny Orbiting Spark
  // =========================================================================
  const voidGroup = new THREE.Group();
  const sphereGeo = applyHandSculptDisplacement(
    new THREE.SphereGeometry(1.12, 64, 48),
    0.038,
    3.1,
    1.7
  );
  const voidMat = registerMat(
    createClayMaterial({ color: '#c86f4c', roughness: 0.78, bumpScale: 0.038, rimColor: '#f5b855' })
  );
  const voidSphere = new THREE.Mesh(sphereGeo, voidMat);
  voidGroup.add(voidSphere);

  const voidSpark = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: new THREE.Color('#ffd98c'),
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  voidSpark.scale.set(0.32, 0.32, 1);
  voidGroup.add(voidSpark);
  enableShadows(voidGroup);

  // =========================================================================
  // 1. SCENE 1: Birth of an Idea — Brain + Neural Filaments + Memory Motes
  // =========================================================================
  const brainGroup = new THREE.Group();
  const brainMat = registerMat(
    createClayMaterial({
      color: '#cc745c',
      roughness: 0.72,
      bumpScale: 0.04,
      rimColor: '#72b8ff',
      rimStrength: 0.36,
    })
  );

  const createHemisphere = (side) => {
    const geo = new THREE.SphereGeometry(0.72, 56, 44);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      v.z *= 1.32;
      v.y *= 0.94;
      v.x *= 0.76;
      if (side < 0 && v.x > 0.04) v.x *= 0.18;
      if (side > 0 && v.x < -0.04) v.x *= 0.18;

      const fold =
        Math.sin(v.x * 13.0 + Math.cos(v.z * 7.0) * 1.4) *
        Math.cos(v.y * 12.0 + Math.sin(v.x * 8.0) * 1.3) *
        Math.sin(v.z * 11.0);
      const bump = Math.abs(fold) * 0.075 - 0.025;
      const dir = v.clone().normalize();
      v.addScaledVector(dir, bump);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, brainMat);
    mesh.position.set(side * 0.34, 0.08, 0);
    return mesh;
  };

  brainGroup.add(createHemisphere(-1));
  brainGroup.add(createHemisphere(1));

  const cerebellumGeo = applyHandSculptDisplacement(
    new THREE.SphereGeometry(0.36, 28, 20),
    0.028,
    14.0,
    4.2
  );
  cerebellumGeo.scale(1.28, 0.72, 0.85);
  const cerebellum = new THREE.Mesh(cerebellumGeo, brainMat);
  cerebellum.position.set(0, -0.45, -0.48);
  brainGroup.add(cerebellum);

  const stemGeo = applyHandSculptDisplacement(
    new THREE.CylinderGeometry(0.16, 0.12, 0.56, 20, 8),
    0.015,
    6.0,
    2.1
  );
  const stem = new THREE.Mesh(stemGeo, brainMat);
  stem.position.set(0, -0.74, -0.22);
  stem.rotation.x = 0.28;
  brainGroup.add(stem);

  // Glowing neural filament arcs + traveling synapse pulse sparks
  const synapseCurves = [];
  const synapsePulses = [];
  const synapseMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#77c9ff'),
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
  });
  const pulseSparkMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffe599'),
  });
  const randSyn = seededRandom(112);
  for (let i = 0; i < 6; i++) {
    const y0 = (randSyn() - 0.3) * 0.7;
    const z0 = (randSyn() - 0.5) * 1.2;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.62, y0, z0),
      new THREE.Vector3(0, y0 + 0.35 + randSyn() * 0.25, z0 * 0.7),
      new THREE.Vector3(0.62, y0 + (randSyn() - 0.5) * 0.2, z0),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.012, 6, false);
    const tube = new THREE.Mesh(tubeGeo, synapseMat);
    tube.userData.skipSample = true;
    synapseCurves.push(tube);
    brainGroup.add(tube);

    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), pulseSparkMat);
    spark.userData.skipSample = true;
    synapsePulses.push({ mesh: spark, curve, speed: 0.35 + randSyn() * 0.35, phase: randSyn() });
    brainGroup.add(spark);
  }

  const memoryCount = 280;
  const memoryGeo = new THREE.BufferGeometry();
  const memoryPositions = new Float32Array(memoryCount * 3);
  const memoryBase = new Float32Array(memoryCount * 3);
  const randMem = seededRandom(101);
  for (let i = 0; i < memoryCount; i++) {
    const theta = randMem() * Math.PI * 2;
    const phi = Math.acos(2 * randMem() - 1);
    const r = 0.75 + randMem() * 0.85;
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.cos(phi) * 0.85;
    const z = r * Math.sin(phi) * Math.sin(theta) * 1.15;
    memoryPositions[i * 3] = memoryBase[i * 3] = x;
    memoryPositions[i * 3 + 1] = memoryBase[i * 3 + 1] = y;
    memoryPositions[i * 3 + 2] = memoryBase[i * 3 + 2] = z;
  }
  memoryGeo.setAttribute('position', new THREE.BufferAttribute(memoryPositions, 3));
  const memoryMat = new THREE.PointsMaterial({
    size: 0.11,
    map: glowSprite,
    color: new THREE.Color('#ffd075'),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  brainGroup.add(new THREE.Points(memoryGeo, memoryMat));
  enableShadows(brainGroup);

  // =========================================================================
  // 2. SCENE 2: Childhood Dreams — Toy Airplane + Golden Sky Dome + Clouds
  // =========================================================================
  const airplaneGroup = new THREE.Group();

  // Warm Golden Sunset Sky Gradient Dome (only visible in Scene 2)
  const skyGeo = new THREE.SphereGeometry(32, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#203363') },
      uMidColor: { value: new THREE.Color('#d97a3a') },
      uLowColor: { value: new THREE.Color('#ffd584') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uLowColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = mix(uLowColor, uMidColor, smoothstep(-0.35, 0.18, h));
        col = mix(col, uTopColor, smoothstep(0.18, 0.78, h));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.userData.skipSample = true;
  airplaneGroup.add(skyDome);

  const planeBodyMat = registerMat(
    createClayMaterial({ color: '#de7847', roughness: 0.74, bumpScale: 0.03, rimColor: '#ffe09e' })
  );
  const planeTrimMat = registerMat(
    createClayMaterial({ color: '#f3c168', roughness: 0.7, bumpScale: 0.025, rimColor: '#fff4cf' })
  );
  const canopyMat = registerMat(
    createClayMaterial({ color: '#6ba4d9', roughness: 0.4, bumpScale: 0.012, rimColor: '#ffffff' })
  );
  const cloudMat = registerMat(
    createClayMaterial({
      color: '#f7dec2',
      roughness: 0.88,
      bumpScale: 0.028,
      rimColor: '#ffb76b',
      rimStrength: 0.35,
    })
  );

  const planeModel = new THREE.Group();

  const fuselagePts = [
    new THREE.Vector2(0.01, -1.25),
    new THREE.Vector2(0.14, -1.0),
    new THREE.Vector2(0.24, -0.45),
    new THREE.Vector2(0.32, 0.1),
    new THREE.Vector2(0.34, 0.65),
    new THREE.Vector2(0.28, 1.05),
    new THREE.Vector2(0.14, 1.22),
    new THREE.Vector2(0.0, 1.26),
  ];
  const fuselageGeo = applyHandSculptDisplacement(
    new THREE.LatheGeometry(fuselagePts, 28),
    0.015,
    5.0,
    3.3
  );
  fuselageGeo.rotateX(Math.PI / 2);
  planeModel.add(new THREE.Mesh(fuselageGeo, planeBodyMat));

  // Sculpted cockpit canopy
  const canopyGeo = new THREE.SphereGeometry(0.22, 24, 16);
  canopyGeo.scale(0.85, 0.75, 1.35);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.27, 0.18);
  planeModel.add(canopy);

  const wingGeo = applyHandSculptDisplacement(
    new THREE.BoxGeometry(2.75, 0.11, 0.68, 24, 4, 10),
    0.014,
    4.5,
    7.2
  );
  const wing = new THREE.Mesh(wingGeo, planeTrimMat);
  wing.position.set(0, 0.1, 0.25);
  planeModel.add(wing);

  const tailHGeo = applyHandSculptDisplacement(
    new THREE.BoxGeometry(0.95, 0.08, 0.36, 12, 3, 6),
    0.01,
    5.0,
    9.1
  );
  const tailH = new THREE.Mesh(tailHGeo, planeTrimMat);
  tailH.position.set(0, 0.08, -1.0);
  planeModel.add(tailH);

  const tailVGeo = applyHandSculptDisplacement(
    new THREE.BoxGeometry(0.09, 0.46, 0.38, 4, 10, 8),
    0.01,
    5.0,
    8.4
  );
  const tailV = new THREE.Mesh(tailVGeo, planeBodyMat);
  tailV.position.set(0, 0.28, -1.02);
  planeModel.add(tailV);

  const propellerGroup = new THREE.Group();
  propellerGroup.position.set(0, 0, 1.28);
  propellerGroup.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), planeTrimMat));
  const bladeGeo = applyHandSculptDisplacement(
    new THREE.BoxGeometry(0.92, 0.12, 0.045, 10, 3, 2),
    0.008,
    6.0,
    5.0
  );
  propellerGroup.add(new THREE.Mesh(bladeGeo, planeTrimMat));
  planeModel.add(propellerGroup);

  for (const side of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 18), planeTrimMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 0.34, -0.38, 0.48);
    planeModel.add(wheel);
  }

  // Golden wingtip contrail sparkles trailing behind the airplane
  const contrailCount = 90;
  const contrailGeo = new THREE.BufferGeometry();
  const contrailPos = new Float32Array(contrailCount * 3);
  for (let i = 0; i < contrailCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const step = Math.floor(i / 2) / (contrailCount / 2);
    contrailPos[i * 3] = side * 1.35;
    contrailPos[i * 3 + 1] = 0.1;
    contrailPos[i * 3 + 2] = 0.1 - step * 3.4;
  }
  contrailGeo.setAttribute('position', new THREE.BufferAttribute(contrailPos, 3));
  const contrailMat = new THREE.PointsMaterial({
    size: 0.09,
    map: glowSprite,
    color: new THREE.Color('#fff2c4'),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const contrails = new THREE.Points(contrailGeo, contrailMat);
  contrails.userData.skipSample = true;
  planeModel.add(contrails);

  airplaneGroup.add(planeModel);

  const clouds = [];
  const randCloud = seededRandom(202);
  for (let c = 0; c < 8; c++) {
    const cloud = new THREE.Group();
    const puffs = 4 + Math.floor(randCloud() * 3);
    for (let p = 0; p < puffs; p++) {
      const r = 0.24 + randCloud() * 0.22;
      const puffGeo = applyHandSculptDisplacement(
        new THREE.SphereGeometry(r, 24, 18),
        0.018,
        4.0,
        c + p
      );
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(
        (p - puffs * 0.5) * 0.28,
        (randCloud() - 0.5) * 0.14,
        (randCloud() - 0.5) * 0.2
      );
      cloud.add(puff);
    }
    const angle = (c / 8) * Math.PI * 2;
    const dist = 3.5 + randCloud() * 1.5;
    cloud.position.set(
      Math.cos(angle) * dist,
      (randCloud() - 0.5) * 1.8,
      Math.sin(angle) * dist - 1.8
    );
    clouds.push({ group: cloud, basePos: cloud.position.clone(), speed: 0.25 + randCloud() * 0.3 });
    airplaneGroup.add(cloud);
  }
  enableShadows(airplaneGroup);

  // =========================================================================
  // 3. SCENE 3: Learning — Ancient Clay Book + Runes + Bookmark Ribbon
  // =========================================================================
  const bookGroup = new THREE.Group();
  const coverMat = registerMat(
    createClayMaterial({ color: '#9f5d3e', roughness: 0.82, bumpScale: 0.04, rimColor: '#f5b855' })
  );
  const pageMat = registerMat(
    createClayMaterial({ color: '#e7d2b5', roughness: 0.84, bumpScale: 0.024, rimColor: '#ffd485' })
  );
  const ribbonMat = registerMat(
    createClayMaterial({ color: '#c94c38', roughness: 0.72, bumpScale: 0.02, rimColor: '#ffaa55' })
  );

  const bookBase = new THREE.Group();
  const spineGeo = applyHandSculptDisplacement(
    new THREE.CylinderGeometry(0.16, 0.16, 1.9, 16, 12),
    0.012,
    6.0,
    3.1
  );
  spineGeo.rotateX(Math.PI / 2);
  const spine = new THREE.Mesh(spineGeo, coverMat);
  spine.position.set(0, -0.06, 0);
  bookBase.add(spine);

  const buildPageSide = (side) => {
    const sideGroup = new THREE.Group();
    const coverGeo = applyHandSculptDisplacement(
      new THREE.BoxGeometry(1.38, 0.09, 1.92, 12, 2, 14),
      0.012,
      4.0,
      side + 5
    );
    const cover = new THREE.Mesh(coverGeo, coverMat);
    cover.position.set(side * 0.72, 0, 0);
    sideGroup.add(cover);

    const pagesGeo = new THREE.BoxGeometry(1.26, 0.18, 1.76, 20, 4, 16);
    const pAttr = pagesGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
      const x = pAttr.getX(i);
      const y = pAttr.getY(i);
      const z = pAttr.getZ(i);
      const normX = (x + 0.63) / 1.26;
      const distFromSpine = side > 0 ? normX : 1.0 - normX;
      const arch = Math.sin(distFromSpine * Math.PI) * 0.17;
      const ripple = Math.sin(z * 5.0 + x * 4.0) * 0.012;
      pAttr.setY(i, y + arch + ripple);
    }
    pagesGeo.computeVertexNormals();
    const pages = new THREE.Mesh(pagesGeo, pageMat);
    pages.position.set(side * 0.7, 0.13, 0);
    sideGroup.add(pages);

    // Sculpted raised clay script lines across the pages
    for (let r = 0; r < 6; r++) {
      const lineGeo = new THREE.BoxGeometry(0.75, 0.018, 0.04);
      const line = new THREE.Mesh(lineGeo, coverMat);
      line.position.set(side * 0.7, 0.36, -0.58 + r * 0.23);
      line.userData.skipSample = true;
      sideGroup.add(line);
    }

    sideGroup.rotation.z = side * -0.18;
    return sideGroup;
  };

  const leftBookSide = buildPageSide(-1);
  const rightBookSide = buildPageSide(1);
  bookBase.add(leftBookSide, rightBookSide);

  // Fanning dynamic clay pages turning gently above the spine
  const fanningLeafGeo = new THREE.BoxGeometry(1.18, 0.02, 1.66, 12, 1, 8);
  fanningLeafGeo.translate(0.59, 0, 0);
  const leftLeaf = new THREE.Mesh(fanningLeafGeo, pageMat);
  leftLeaf.position.set(0, 0.24, 0);
  leftLeaf.userData.skipSample = true;
  const rightLeaf = new THREE.Mesh(fanningLeafGeo.clone(), pageMat);
  rightLeaf.position.set(0, 0.24, 0);
  rightLeaf.userData.skipSample = true;
  bookBase.add(leftLeaf, rightLeaf);

  // Draped clay ribbon bookmark
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.15, 0.1),
    new THREE.Vector3(0.06, 0.14, 0.92),
    new THREE.Vector3(0.1, -0.15, 1.15),
    new THREE.Vector3(0.14, -0.45, 1.22),
  ]);
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 18, 0.028, 8, false), ribbonMat);
  bookBase.add(ribbon);

  bookBase.rotation.x = 0.22;
  bookGroup.add(bookBase);

  const symbolGroup = new THREE.Group();
  const symbolMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffd67a'),
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const floatingSymbols = [];
  const randSym = seededRandom(303);
  for (let i = 0; i < 40; i++) {
    const shapeType = i % 3;
    let symGeo;
    if (shapeType === 0) symGeo = new THREE.RingGeometry(0.035, 0.058, 16);
    else if (shapeType === 1) symGeo = new THREE.OctahedronGeometry(0.048, 0);
    else symGeo = new THREE.TorusGeometry(0.042, 0.012, 8, 16);
    const sym = new THREE.Mesh(symGeo, symbolMat);
    const base = new THREE.Vector3(
      (randSym() - 0.5) * 1.9,
      0.25 + randSym() * 1.7,
      (randSym() - 0.5) * 1.4
    );
    sym.position.copy(base);
    floatingSymbols.push({
      mesh: sym,
      base,
      speed: 0.35 + randSym() * 0.5,
      phase: randSym() * Math.PI * 2,
    });
    symbolGroup.add(sym);
  }
  bookGroup.add(symbolGroup);
  enableShadows(bookGroup);

  // =========================================================================
  // 4. SCENE 4: Time — Clock + Rapidly Spinning Hands + 4-Season Ring & Charms
  // =========================================================================
  const clockGroup = new THREE.Group();
  const clockCaseMat = registerMat(
    createClayMaterial({ color: '#b8764c', roughness: 0.76, bumpScale: 0.035, rimColor: '#f5b855' })
  );
  const clockDialMat = registerMat(
    createClayMaterial({ color: '#ead8be', roughness: 0.8, bumpScale: 0.02, rimColor: '#ffd485' })
  );
  const clockHandMat = registerMat(
    createClayMaterial({ color: '#42251d', roughness: 0.65, bumpScale: 0.02, rimColor: '#f5b855' })
  );

  const bezelGeo = applyHandSculptDisplacement(
    new THREE.TorusGeometry(1.22, 0.16, 20, 56),
    0.018,
    5.0,
    4.1
  );
  clockGroup.add(new THREE.Mesh(bezelGeo, clockCaseMat));

  const dialGeo = applyHandSculptDisplacement(
    new THREE.CylinderGeometry(1.16, 1.16, 0.18, 48),
    0.01,
    4.0,
    4.2
  );
  dialGeo.rotateX(Math.PI / 2);
  const dial = new THREE.Mesh(dialGeo, clockDialMat);
  dial.position.z = -0.04;
  clockGroup.add(dial);

  for (let h = 0; h < 12; h++) {
    const angle = (h / 12) * Math.PI * 2;
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, h % 3 === 0 ? 0.18 : 0.11, 0.06),
      clockCaseMat
    );
    marker.position.set(Math.sin(angle) * 0.96, Math.cos(angle) * 0.96, 0.07);
    marker.rotation.z = -angle;
    clockGroup.add(marker);
  }

  const centerBoss = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), clockCaseMat);
  centerBoss.position.z = 0.11;
  clockGroup.add(centerBoss);

  const hourHandPivot = new THREE.Group();
  hourHandPivot.position.z = 0.09;
  const hourMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.04), clockHandMat);
  hourMesh.position.y = 0.25;
  hourHandPivot.add(hourMesh);
  clockGroup.add(hourHandPivot);

  const minuteHandPivot = new THREE.Group();
  minuteHandPivot.position.z = 0.12;
  const minuteMesh = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.9, 0.04), clockHandMat);
  minuteMesh.position.y = 0.38;
  minuteHandPivot.add(minuteMesh);
  clockGroup.add(minuteHandPivot);

  // Orbiting 4-Season clay charms (Spring Blossom, Summer Sun, Autumn Leaf, Winter Crystal)
  const seasonOrbitGroup = new THREE.Group();
  const seasonCharmColors = ['#ff9ebb', '#ffd35a', '#e86a2c', '#7cc9ff'];
  seasonCharmColors.forEach((hex, idx) => {
    const cMat = registerMat(
      createClayMaterial({
        color: hex,
        roughness: 0.68,
        emissive: hex,
        emissiveIntensity: 0.22,
        rimColor: '#ffffff',
      })
    );
    const angle = (idx / 4) * Math.PI * 2;
    const charmGeo =
      idx === 0
        ? new THREE.TorusKnotGeometry(0.12, 0.035, 32, 8)
        : idx === 1
          ? new THREE.SphereGeometry(0.14, 18, 14)
          : idx === 2
            ? new THREE.ConeGeometry(0.13, 0.24, 6)
            : new THREE.OctahedronGeometry(0.15, 0);
    const charm = new THREE.Mesh(charmGeo, cMat);
    charm.position.set(Math.cos(angle) * 1.72, Math.sin(angle) * 1.72, 0.1);
    charm.userData.skipSample = true;
    seasonOrbitGroup.add(charm);
  });
  clockGroup.add(seasonOrbitGroup);

  const seasonCount = 340;
  const seasonGeo = new THREE.BufferGeometry();
  const seasonPos = new Float32Array(seasonCount * 3);
  const seasonColors = new Float32Array(seasonCount * 3);
  const seasonData = [];
  const randSeason = seededRandom(404);
  const seasonPalette = seasonCharmColors.map((hex) => new THREE.Color(hex));
  for (let i = 0; i < seasonCount; i++) {
    const q = Math.floor((i / seasonCount) * 4);
    const angle = (i / seasonCount) * Math.PI * 2 + (randSeason() - 0.5) * 0.2;
    const radius = 1.55 + randSeason() * 0.85;
    const zOff = (randSeason() - 0.5) * 0.7;
    seasonPos[i * 3] = Math.cos(angle) * radius;
    seasonPos[i * 3 + 1] = Math.sin(angle) * radius;
    seasonPos[i * 3 + 2] = zOff;
    const col = seasonPalette[q];
    seasonColors[i * 3] = col.r;
    seasonColors[i * 3 + 1] = col.g;
    seasonColors[i * 3 + 2] = col.b;
    seasonData.push({ angle, radius, zOff, speed: 0.4 + randSeason() * 0.4 });
  }
  seasonGeo.setAttribute('position', new THREE.BufferAttribute(seasonPos, 3));
  seasonGeo.setAttribute('color', new THREE.BufferAttribute(seasonColors, 3));
  const seasonMat = new THREE.PointsMaterial({
    size: 0.13,
    map: glowSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  clockGroup.add(new THREE.Points(seasonGeo, seasonMat));
  enableShadows(clockGroup);

  // =========================================================================
  // 5. SCENE 5: Love — Sculpted Beating Clay Heart + Pulse Rings + Embers
  // =========================================================================
  const heartGroup = new THREE.Group();
  const heartMat = registerMat(
    createClayMaterial({
      color: '#d45547',
      roughness: 0.68,
      bumpScale: 0.032,
      emissive: '#6e1915',
      emissiveIntensity: 0.25,
      rimColor: '#ffd27d',
      rimStrength: 0.48,
    })
  );

  const heartGeo = new THREE.SphereGeometry(1.0, 64, 48);
  const hPos = heartGeo.attributes.position;
  const hv = new THREE.Vector3();
  for (let i = 0; i < hPos.count; i++) {
    hv.fromBufferAttribute(hPos, i);
    const x = hv.x;
    const y = hv.y;
    const z = hv.z;
    const absX = Math.abs(x);
    let ny = y + 0.35 * Math.pow(absX, 0.72);
    if (y < 0) ny = y * 1.15;
    const taper = THREE.MathUtils.smoothstep(y, -1.0, 0.55);
    const nx = x * (0.38 + 0.78 * taper);
    const nz = z * (0.38 + 0.46 * taper);
    hv.set(nx, ny - 0.12, nz);
    hPos.setXYZ(i, hv.x, hv.y, hv.z);
  }
  applyHandSculptDisplacement(heartGeo, 0.025, 4.2, 5.5);
  const heartMesh = new THREE.Mesh(heartGeo, heartMat);
  heartGroup.add(heartMesh);

  // Expanding golden-rose pulse ring synced to heartbeat
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffaa77'),
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.04, 48), pulseRingMat);
  pulseRing.userData.skipSample = true;
  heartGroup.add(pulseRing);

  const emberCount = 240;
  const emberGeo = new THREE.BufferGeometry();
  const emberPos = new Float32Array(emberCount * 3);
  const emberBase = [];
  const randEmber = seededRandom(505);
  for (let i = 0; i < emberCount; i++) {
    const x = (randEmber() - 0.5) * 4.2;
    const y = (randEmber() - 0.5) * 3.4;
    const z = (randEmber() - 0.5) * 3.2;
    emberPos[i * 3] = x;
    emberPos[i * 3 + 1] = y;
    emberPos[i * 3 + 2] = z;
    emberBase.push({ x, y, z, speed: 0.25 + randEmber() * 0.45, phase: randEmber() * 6.28 });
  }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberMat = new THREE.PointsMaterial({
    size: 0.14,
    map: glowSprite,
    color: new THREE.Color('#ffaa66'),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  heartGroup.add(new THREE.Points(emberGeo, emberMat));

  // Foreground soft bokeh depth-of-field particles around the heart
  const bokehCount = 48;
  const bokehGeo = new THREE.BufferGeometry();
  const bokehPos = new Float32Array(bokehCount * 3);
  for (let i = 0; i < bokehCount; i++) {
    bokehPos[i * 3] = (randEmber() - 0.5) * 4.8;
    bokehPos[i * 3 + 1] = (randEmber() - 0.5) * 2.8;
    bokehPos[i * 3 + 2] = 1.1 + randEmber() * 1.4;
  }
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
  const bokehMat = new THREE.PointsMaterial({
    size: 0.36,
    map: glowSprite,
    color: new THREE.Color('#ffbd88'),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const heartBokeh = new THREE.Points(bokehGeo, bokehMat);
  heartBokeh.userData.skipSample = true;
  heartGroup.add(heartBokeh);

  enableShadows(heartGroup);

  // =========================================================================
  // 6 & 7. SCENE 6 & 7: Ambition (Futuristic Clay City) & Impermanence
  // =========================================================================
  const cityGroup = new THREE.Group();
  const cityClayMat = registerMat(
    createClayMaterial({ color: '#b67452', roughness: 0.78, bumpScale: 0.032, rimColor: '#f5b855' })
  );
  const cityAccentMat = registerMat(
    createClayMaterial({
      color: '#d99862',
      roughness: 0.72,
      bumpScale: 0.028,
      emissive: '#f5b855',
      emissiveIntensity: 0.18,
      rimColor: '#ffe099',
    })
  );
  const windowGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffe08c'),
  });

  const baseGeo = applyHandSculptDisplacement(
    new THREE.CylinderGeometry(3.4, 2.8, 0.42, 40, 4),
    0.04,
    3.0,
    6.1
  );
  const cityBase = new THREE.Mesh(baseGeo, cityClayMat);
  cityBase.position.y = -0.22;
  cityGroup.add(cityBase);

  const buildings = [];
  const randCity = seededRandom(606);

  const mainTowerGeo = applyHandSculptDisplacement(
    new THREE.CylinderGeometry(0.18, 0.48, 3.2, 16, 12),
    0.018,
    5.0,
    6.2
  );
  const mainTower = new THREE.Mesh(mainTowerGeo, cityAccentMat);
  mainTower.position.set(0, 1.6, 0);
  // Glowing crown beacon
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), windowGlowMat);
  beacon.position.y = 1.68;
  beacon.userData.skipSample = true;
  mainTower.add(beacon);
  cityGroup.add(mainTower);
  buildings.push({
    mesh: mainTower,
    targetY: 1.6,
    baseX: 0,
    baseZ: 0,
    delay: 0.0,
    tiltDir: new THREE.Vector2(0.4, -0.3),
  });

  for (let i = 0; i < 34; i++) {
    const ring = i < 12 ? 1.05 + randCity() * 0.55 : 1.75 + randCity() * 1.15;
    const angle = (i / (i < 12 ? 12 : 22)) * Math.PI * 2 + randCity() * 0.25;
    const bx = Math.cos(angle) * ring;
    const bz = Math.sin(angle) * ring;
    const height = (i < 12 ? 1.5 : 0.7) + randCity() * 1.35;
    const width = 0.24 + randCity() * 0.24;

    let geo;
    if (i % 5 === 0) {
      geo = applyHandSculptDisplacement(
        new THREE.SphereGeometry(width * 1.15, 24, 18),
        0.015,
        5.0,
        i
      );
      geo.scale(1, 1.45, 1);
    } else if (i % 3 === 0) {
      geo = applyHandSculptDisplacement(
        new THREE.CylinderGeometry(width * 0.45, width * 0.72, height, 8, 8),
        0.016,
        5.0,
        i
      );
    } else {
      geo = applyHandSculptDisplacement(
        new THREE.BoxGeometry(width, height, width, 4, 8, 4),
        0.014,
        4.5,
        i
      );
    }

    const mesh = new THREE.Mesh(geo, i % 4 === 0 ? cityAccentMat : cityClayMat);
    const targetY = i % 5 === 0 ? width * 0.7 : height * 0.5;
    mesh.position.set(bx, targetY, bz);

    // Add warm glowing architectural window bands on rectangular/obelisk towers
    if (i % 5 !== 0 && i % 2 === 0) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(width * 1.03, 0.04, width * 1.03),
        windowGlowMat
      );
      band.position.y = height * 0.22;
      band.userData.skipSample = true;
      mesh.add(band);
    }

    cityGroup.add(mesh);

    buildings.push({
      mesh,
      targetY,
      baseX: bx,
      baseZ: bz,
      delay: (ring / 3.0) * 0.35,
      tiltDir: new THREE.Vector2(Math.cos(angle), Math.sin(angle)),
    });
  }

  // Sculpted elevated skybridge rings connecting inner spires
  const skybridge = new THREE.Mesh(
    applyHandSculptDisplacement(new THREE.TorusGeometry(1.25, 0.045, 10, 42), 0.008, 6.0, 6.9),
    cityAccentMat
  );
  skybridge.rotation.x = Math.PI / 2;
  skybridge.position.y = 1.05;
  cityGroup.add(skybridge);

  // Ascending golden light-ships / elevator motes gliding up the futuristic spires
  const cityLiftCount = 60;
  const cityLiftGeo = new THREE.BufferGeometry();
  const cityLiftPos = new Float32Array(cityLiftCount * 3);
  const cityLiftMeta = [];
  for (let i = 0; i < cityLiftCount; i++) {
    const a = randCity() * Math.PI * 2;
    const rad = 0.5 + randCity() * 2.1;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const y = randCity() * 2.8;
    cityLiftPos[i * 3] = x;
    cityLiftPos[i * 3 + 1] = y;
    cityLiftPos[i * 3 + 2] = z;
    cityLiftMeta.push({ x, z, speed: 0.35 + randCity() * 0.5, phase: randCity() * 3.0 });
  }
  cityLiftGeo.setAttribute('position', new THREE.BufferAttribute(cityLiftPos, 3));
  const cityLiftPoints = new THREE.Points(
    cityLiftGeo,
    new THREE.PointsMaterial({
      size: 0.1,
      map: glowSprite,
      color: new THREE.Color('#ffe8a3'),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  cityLiftPoints.userData.skipSample = true;
  cityGroup.add(cityLiftPoints);

  enableShadows(cityGroup);

  // =========================================================================
  // 8. FINAL SCENE: Glowing Star Core + Nebula Halo + Twinkling Starfield
  // =========================================================================
  const starGroup = new THREE.Group();
  const starClayMat = registerMat(
    createClayMaterial({
      color: '#f5cb73',
      roughness: 0.45,
      bumpScale: 0.02,
      emissive: '#ffcf6e',
      emissiveIntensity: 1.4,
      rimColor: '#ffffff',
      rimStrength: 0.8,
    })
  );
  const starSphereGeo = applyHandSculptDisplacement(
    new THREE.SphereGeometry(0.45, 48, 36),
    0.015,
    4.0,
    8.8
  );
  const starCore = new THREE.Mesh(starSphereGeo, starClayMat);
  starGroup.add(starCore);

  const haloMat = new THREE.SpriteMaterial({
    map: glowSprite,
    color: new THREE.Color('#ffe49e'),
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starHalo = new THREE.Sprite(haloMat);
  starHalo.scale.set(3.4, 3.4, 1);
  starGroup.add(starHalo);

  // Subtle cosmic purple nebula aura behind star
  const nebulaSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowSprite,
      color: new THREE.Color('#6b3fa0'),
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  nebulaSprite.scale.set(6.8, 6.8, 1);
  starGroup.add(nebulaSprite);

  const rayMat = new THREE.SpriteMaterial({
    map: glowSprite,
    color: new THREE.Color('#ffd378'),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rayH = new THREE.Sprite(rayMat);
  rayH.scale.set(5.8, 0.32, 1);
  const rayV = new THREE.Sprite(rayMat);
  rayV.scale.set(0.32, 5.8, 1);
  starGroup.add(rayH, rayV);

  // Orbiting shooting stars across deep cosmos
  const shootingStars = [];
  const shootMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff1c9'),
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 4; i++) {
    const streak = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.65, 6), shootMat);
    streak.rotation.z = Math.PI / 2 + 0.35;
    streak.userData.skipSample = true;
    shootingStars.push({
      mesh: streak,
      offset: i * 2.4,
      yBase: -1.4 + i * 0.95,
      zBase: -3.5 - i * 1.4,
    });
    starGroup.add(streak);
  }

  // Twinkling Deep Space Starfield Shader
  const bgStarCount = 3400;
  const bgStarGeo = new THREE.BufferGeometry();
  const bgStarPos = new Float32Array(bgStarCount * 3);
  const bgStarCols = new Float32Array(bgStarCount * 3);
  const bgStarPhases = new Float32Array(bgStarCount);
  const randBg = seededRandom(808);
  for (let i = 0; i < bgStarCount; i++) {
    const r = 14 + randBg() * 44;
    const theta = randBg() * Math.PI * 2;
    const phi = Math.acos(2 * randBg() - 1);
    bgStarPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    bgStarPos[i * 3 + 1] = r * Math.cos(phi);
    bgStarPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const tint = randBg();
    const c =
      tint < 0.55
        ? new THREE.Color('#fff5dc')
        : tint < 0.85
          ? new THREE.Color('#9ec4ff')
          : new THREE.Color('#d2a8ff');
    bgStarCols[i * 3] = c.r;
    bgStarCols[i * 3 + 1] = c.g;
    bgStarCols[i * 3 + 2] = c.b;
    bgStarPhases[i] = randBg() * 6.2831;
  }
  bgStarGeo.setAttribute('position', new THREE.BufferAttribute(bgStarPos, 3));
  bgStarGeo.setAttribute('color', new THREE.BufferAttribute(bgStarCols, 3));
  bgStarGeo.setAttribute('aPhase', new THREE.BufferAttribute(bgStarPhases, 1));

  const bgStarShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.12 },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      void main() {
        vColor = color;
        vTwinkle = 0.55 + 0.45 * sin(uTime * 2.2 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (2.2 + vTwinkle * 2.2) * (22.0 / max(8.0, -mv.z));
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vColor, glow * uOpacity * vTwinkle);
      }
    `,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bgStars = new THREE.Points(bgStarGeo, bgStarShaderMat);

  const PARTICLE_COUNT = 18000;
  const morphTargets = [
    sampleGroupPoints(voidGroup, PARTICLE_COUNT),
    sampleGroupPoints(brainGroup, PARTICLE_COUNT),
    sampleGroupPoints(airplaneGroup, PARTICLE_COUNT),
    sampleGroupPoints(bookGroup, PARTICLE_COUNT),
    sampleGroupPoints(clockGroup, PARTICLE_COUNT),
    sampleGroupPoints(heartGroup, PARTICLE_COUNT),
    sampleGroupPoints(cityGroup, PARTICLE_COUNT),
    (() => {
      const arr = new Float32Array(PARTICLE_COUNT * 3);
      const rCollapse = seededRandom(707);
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const rad = Math.pow(rCollapse(), 1.6) * 1.1;
        const a = rCollapse() * Math.PI * 2;
        const p = Math.acos(2 * rCollapse() - 1);
        arr[i * 3] = rad * Math.sin(p) * Math.cos(a);
        arr[i * 3 + 1] = rad * Math.cos(p) * 0.65;
        arr[i * 3 + 2] = rad * Math.sin(p) * Math.sin(a);
      }
      return arr;
    })(),
    sampleGroupPoints(starGroup, PARTICLE_COUNT),
  ];

  const groups = [
    voidGroup,
    brainGroup,
    airplaneGroup,
    bookGroup,
    clockGroup,
    heartGroup,
    cityGroup,
    cityGroup,
    starGroup,
  ];

  function updateSceneAnimations(chapterIndex, localT, elapsed) {
    for (const mat of clayMaterials) {
      mat.userData.uTime.value = elapsed;
    }

    bgStarShaderMat.uniforms.uTime.value = elapsed;

    // 0: Void Sphere + orbiting spark
    voidGroup.rotation.y = elapsed * 0.28;
    voidGroup.rotation.x = Math.sin(elapsed * 0.4) * 0.12;
    voidSpark.position.set(
      Math.cos(elapsed * 0.9) * 1.55,
      Math.sin(elapsed * 1.3) * 0.5,
      Math.sin(elapsed * 0.9) * 1.55
    );

    // 1: Brain + pulsing synapse curves & traveling sparks
    brainGroup.rotation.y = Math.sin(elapsed * 0.35) * 0.45;
    synapseMat.opacity = 0.38 + Math.sin(elapsed * 3.2) * 0.24;
    for (const sp of synapsePulses) {
      const tCurve = (elapsed * sp.speed + sp.phase) % 1.0;
      sp.curve.getPoint(tCurve, sp.mesh.position);
    }
    const mAttr = memoryGeo.attributes.position;
    for (let i = 0; i < memoryCount; i++) {
      const bx = memoryBase[i * 3];
      const by = memoryBase[i * 3 + 1];
      const bz = memoryBase[i * 3 + 2];
      const pulse = 1.0 + 0.12 * Math.sin(elapsed * 1.8 + i * 0.3);
      mAttr.setXYZ(
        i,
        bx * pulse,
        by * pulse + Math.sin(elapsed * 1.2 + i) * 0.08,
        bz * pulse
      );
    }
    mAttr.needsUpdate = true;

    // 2: Toy Airplane, Wingtip Contrails & Clouds
    propellerGroup.rotation.z = elapsed * 18.0;
    planeModel.position.y = Math.sin(elapsed * 1.8) * 0.16;
    planeModel.rotation.z = Math.sin(elapsed * 1.3) * 0.22;
    planeModel.rotation.x = Math.cos(elapsed * 1.1) * 0.08;
    planeModel.rotation.y = elapsed * 0.25;
    const ctAttr = contrailGeo.attributes.position;
    for (let i = 0; i < contrailCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const step = ((Math.floor(i / 2) / (contrailCount / 2) + elapsed * 0.55) % 1.0);
      ctAttr.setXYZ(
        i,
        side * (1.35 + step * 0.16),
        0.1 + Math.sin(elapsed * 3.5 + step * 6.0) * 0.07,
        0.1 - step * 3.6
      );
    }
    ctAttr.needsUpdate = true;
    for (const c of clouds) {
      const zShift = ((c.basePos.z + elapsed * c.speed + 6.0) % 10.0) - 7.5;
      c.group.position.z = zShift;
    }

    // 3: Open Book, Fanning Leaves & Rising Symbols
    bookGroup.rotation.y = elapsed * 0.35;
    const breath = Math.sin(elapsed * 1.6) * 0.04;
    leftBookSide.rotation.z = 0.18 + breath;
    rightBookSide.rotation.z = -0.18 - breath;
    leftLeaf.rotation.z = Math.PI * 0.82 + Math.sin(elapsed * 1.8) * 0.28;
    rightLeaf.rotation.z = 0.18 + Math.cos(elapsed * 1.5) * 0.28;
    for (const s of floatingSymbols) {
      const lift = ((s.base.y + elapsed * s.speed) % 2.1) + 0.18;
      s.mesh.position.set(
        s.base.x + Math.sin(elapsed * 1.1 + s.phase) * 0.12,
        lift,
        s.base.z + Math.cos(elapsed * 0.9 + s.phase) * 0.12
      );
      s.mesh.rotation.y = elapsed * 1.4 + s.phase;
      s.mesh.rotation.x = elapsed * 0.9;
    }

    // 4: Clock & 4-Season Orbit
    minuteHandPivot.rotation.z = -elapsed * 3.8;
    hourHandPivot.rotation.z = -elapsed * 0.65;
    clockGroup.rotation.y = Math.sin(elapsed * 0.45) * 0.32;
    seasonOrbitGroup.rotation.z = elapsed * 0.5;
    seasonOrbitGroup.children.forEach((ch, idx) => {
      ch.rotation.y = elapsed * 1.5 + idx;
      ch.rotation.x = elapsed * 0.9;
    });
    const sAttr = seasonGeo.attributes.position;
    for (let i = 0; i < seasonCount; i++) {
      const d = seasonData[i];
      const a = d.angle + elapsed * d.speed;
      sAttr.setXYZ(
        i,
        Math.cos(a) * d.radius,
        Math.sin(a) * d.radius,
        d.zOff + Math.sin(elapsed * 1.5 + i) * 0.12
      );
    }
    sAttr.needsUpdate = true;

    // 5: Beating Clay Heart + Expanding Light Pulse Ring
    const beatCycle = (elapsed * 1.15) % 1.0;
    const lub = Math.exp(-Math.pow((beatCycle - 0.16) * 14.0, 2));
    const dub = Math.exp(-Math.pow((beatCycle - 0.34) * 16.0, 2)) * 0.72;
    const beatPulse = lub + dub;
    heartMesh.scale.setScalar(1.0 + beatPulse * 0.14);
    heartGroup.rotation.y = Math.sin(elapsed * 0.5) * 0.35;
    heartMat.emissiveIntensity = 0.2 + beatPulse * 0.48;

    const ringExpand = 1.0 + beatCycle * 1.65;
    pulseRing.scale.setScalar(ringExpand);
    pulseRingMat.opacity = Math.max(0, (1.0 - beatCycle) * 0.42);

    const eAttr = emberGeo.attributes.position;
    for (let i = 0; i < emberCount; i++) {
      const eb = emberBase[i];
      const yLoop = ((eb.y + elapsed * eb.speed + 1.7) % 3.4) - 1.7;
      eAttr.setXYZ(
        i,
        eb.x + Math.sin(elapsed + eb.phase) * 0.15,
        yLoop,
        eb.z + Math.cos(elapsed + eb.phase) * 0.15
      );
    }
    eAttr.needsUpdate = true;

    // 6 & 7: City Rising vs Crumbling Collapse
    if (chapterIndex === 6) {
      cityGroup.rotation.y = elapsed * 0.14;
      cityBase.scale.setScalar(1);
      cityLiftPoints.visible = true;
      const clAttr = cityLiftGeo.attributes.position;
      for (let i = 0; i < cityLiftCount; i++) {
        const m = cityLiftMeta[i];
        const yUp = (elapsed * m.speed + m.phase) % 2.9;
        clAttr.setXYZ(i, m.x, yUp, m.z);
      }
      clAttr.needsUpdate = true;
      skybridge.scale.setScalar(THREE.MathUtils.smoothstep(localT, 0.18, 0.58));
      skybridge.position.y = 1.05;
      for (const b of buildings) {
        const rise = THREE.MathUtils.smoothstep(localT, b.delay * 0.45, b.delay * 0.45 + 0.42);
        b.mesh.scale.set(1, Math.max(0.08, rise), 1);
        b.mesh.position.set(b.baseX, b.targetY * Math.max(0.08, rise), b.baseZ);
        b.mesh.rotation.set(0, 0, 0);
      }
    } else if (chapterIndex === 7) {
      cityLiftPoints.visible = false;
      cityGroup.rotation.y = elapsed * 0.14 + localT * 0.4;
      const crumble = THREE.MathUtils.smoothstep(localT, 0.05, 0.92);
      cityBase.scale.setScalar(Math.max(0.05, 1.0 - crumble * 0.92));
      skybridge.scale.setScalar(Math.max(0.05, 1.0 - crumble * 0.9));
      skybridge.position.y = 1.05 * (1.0 - crumble * 0.85);
      for (const b of buildings) {
        const pull = 1.0 - crumble * 0.85;
        b.mesh.position.set(
          b.baseX * pull,
          b.targetY * Math.max(0.02, 1.0 - crumble * 1.05),
          b.baseZ * pull
        );
        b.mesh.scale.set(
          Math.max(0.05, 1.0 - crumble * 0.75),
          Math.max(0.04, 1.0 - crumble * 0.9),
          Math.max(0.05, 1.0 - crumble * 0.75)
        );
        b.mesh.rotation.x = b.tiltDir.y * crumble * 0.65;
        b.mesh.rotation.z = -b.tiltDir.x * crumble * 0.65;
      }
    }

    // 8: Final Scene — Sphere rises & ignites into radiant Star
    if (chapterIndex === 8) {
      const riseT = THREE.MathUtils.smoothstep(localT, 0.0, 0.55);
      const igniteT = THREE.MathUtils.smoothstep(localT, 0.12, 0.78);
      starGroup.position.y = THREE.MathUtils.lerp(-0.45, 0.48, riseT);
      starCore.rotation.y = elapsed * 0.4;
      starCore.scale.setScalar(THREE.MathUtils.lerp(1.15, 0.58, igniteT));
      starClayMat.emissiveIntensity = THREE.MathUtils.lerp(0.35, 2.4, igniteT);
      const haloScale = THREE.MathUtils.lerp(1.0, 4.2 + Math.sin(elapsed * 3.0) * 0.25, igniteT);
      starHalo.scale.set(haloScale, haloScale, 1);
      nebulaSprite.material.opacity = 0.18 + igniteT * 0.32;
      rayH.material.opacity = igniteT * 0.85;
      rayV.material.opacity = igniteT * 0.85;
      rayH.scale.set(igniteT * 6.8, 0.3, 1);
      rayV.scale.set(0.3, igniteT * 6.8, 1);
      bgStarShaderMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(0.45, 1.0, igniteT);
      bgStars.rotation.y = elapsed * 0.015;
      for (const ss of shootingStars) {
        const progress = ((elapsed * 0.42 + ss.offset) % 3.2) / 3.2;
        ss.mesh.visible = progress < 0.42;
        const pNorm = progress / 0.42;
        ss.mesh.position.set(
          THREE.MathUtils.lerp(-5.5, 5.5, pNorm),
          ss.yBase + pNorm * 1.4,
          ss.zBase
        );
      }
    } else {
      bgStarShaderMat.uniforms.uOpacity.value =
        chapterIndex === 0 ? 0.12 : chapterIndex === 7 ? 0.5 : 0.16;
      bgStars.rotation.y = elapsed * 0.01;
    }

    if (turntableGroup.visible) {
      turntableGroup.rotation.y = elapsed * 0.22;
    }

    let seasonTint = null;
    if (chapterIndex === 4) {
      const scaled = localT * 3.0;
      const seg = Math.min(2, Math.floor(scaled));
      const frac = scaled - seg;
      seasonTint = seasonPalette[seg].clone().lerp(seasonPalette[seg + 1], frac);
    }

    return { beatPulse: chapterIndex === 5 ? beatPulse : 0, seasonTint };
  }

  // Backup original vertex buffers so Interactive Sculpt Brush can deform & restore clay cleanly
  const sculptBackups = new Map();
  const seenGeos = new Set();
  for (const grp of new Set(groups)) {
    grp.traverse((obj) => {
      if (obj.isMesh && !obj.userData.skipSample && obj.geometry && !seenGeos.has(obj.geometry)) {
        seenGeos.add(obj.geometry);
        const pos = obj.geometry.attributes.position;
        sculptBackups.set(obj.geometry, new Float32Array(pos.array));
      }
    });
  }

  function sculptAtWorldPoint(mesh, worldPoint, radius = 0.42, strength = 0.085) {
    if (!mesh || !mesh.geometry) return false;
    const pos = mesh.geometry.attributes.position;
    const norm = mesh.geometry.attributes.normal;
    if (!pos || !norm) return false;

    const localPt = mesh.worldToLocal(worldPoint.clone());
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    let changed = false;

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const d = v.distanceTo(localPt);
      if (d < radius) {
        const falloff = Math.cos((d / radius) * (Math.PI * 0.5));
        n.fromBufferAttribute(norm, i);
        v.addScaledVector(n, strength * falloff * falloff);
        pos.setXYZ(i, v.x, v.y, v.z);
        changed = true;
      }
    }
    if (changed) {
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    }
    return changed;
  }

  function restoreAllSculptedClay() {
    for (const [geo, originalArray] of sculptBackups.entries()) {
      geo.attributes.position.array.set(originalArray);
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
    }
  }

  function setWireframe(enabled) {
    for (const mat of clayMaterials) {
      mat.wireframe = Boolean(enabled);
    }
  }

  return {
    groups,
    clayMaterials,
    morphTargets,
    particleCount: PARTICLE_COUNT,
    bgStars,
    volumetricBeam,
    turntableGroup,
    updateSceneAnimations,
    sculptAtWorldPoint,
    restoreAllSculptedClay,
    setWireframe,
  };
}
