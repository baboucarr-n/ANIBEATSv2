import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface BeatsHeroGlobe3DProps {
  paused?: boolean;
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// Exact circle crop inside /assets/aistudio/image_698dc7a6.png (2096x1184)
// Centered on Africa cleanly inside the headphones/earcup boundary
const REFERENCE_GLOBE_IMAGE_SRC = '/assets/aistudio/image_698dc7a6.png';
const REFERENCE_GLOBE_CROP = {
  cx: 1291,
  cy: 442,
  radius: 156,
};

function createCroppedGlobeTexture(
  maxAnisotropy: number,
  onReady: () => void
): { texture: THREE.CanvasTexture; cancel: () => void } {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#071d36';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;

  let cancelled = false;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (cancelled || !ctx) return;

    const { cx, cy, radius } = REFERENCE_GLOBE_CROP;
    const sx = cx - radius;
    const sy = cy - radius;
    const sSize = radius * 2;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
    ctx.clip();

    ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, size, size);

    // Subtle limb darkening so the circular crop blends seamlessly into the 3D sphere rim
    const limbGrad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.42,
      size / 2,
      size / 2,
      size * 0.5
    );
    limbGrad.addColorStop(0, 'rgba(6, 22, 42, 0)');
    limbGrad.addColorStop(0.75, 'rgba(6, 22, 42, 0.14)');
    limbGrad.addColorStop(1, 'rgba(4, 15, 30, 0.42)');
    ctx.fillStyle = limbGrad;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    texture.needsUpdate = true;
    onReady();
  };
  img.src = REFERENCE_GLOBE_IMAGE_SRC;

  return {
    texture,
    cancel: () => {
      cancelled = true;
    },
  };
}

function applyPlanarFrontProjectionUVs(
  geo: THREE.SphereGeometry,
  radius: number
) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z >= 0) {
      const u = THREE.MathUtils.clamp(0.5 + 0.5 * (x / radius), 0.005, 0.995);
      const v = THREE.MathUtils.clamp(0.5 + 0.5 * (y / radius), 0.005, 0.995);
      uv.setXY(i, u, v);
    } else {
      // Back hemisphere samples outer ocean limb smoothly
      const angle = Math.atan2(y, x);
      const u = 0.5 + 0.47 * Math.cos(angle);
      const v = 0.5 + 0.47 * Math.sin(angle);
      uv.setXY(i, u, v);
    }
  }
  uv.needsUpdate = true;
}


const TOTAL_FLAGS = 24;

function drawFlagCell(
  ctx: CanvasRenderingContext2D,
  idx: number,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const hStripes = (colors: string[]) => {
    const sh = h / colors.length;
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(x, y + i * sh, w, sh + 1);
    });
  };
  const vStripes = (colors: string[]) => {
    const sw = w / colors.length;
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(x + i * sw, y, sw + 1, h);
    });
  };
  const circle = (cx: number, cy: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  switch (idx % TOTAL_FLAGS) {
    case 0: // Senegal
      vStripes(['#00853F', '#FDEF42', '#E31B23']);
      circle(x + w / 2, y + h / 2, h * 0.13, '#00853F');
      break;
    case 1: // Ghana
      hStripes(['#CE1126', '#FCD116', '#006B3F']);
      circle(x + w / 2, y + h / 2, h * 0.13, '#000000');
      break;
    case 2: // Nigeria
      vStripes(['#008751', '#FFFFFF', '#008751']);
      break;
    case 3: // South Africa
      hStripes(['#E03C31', '#FFFFFF', '#001489']);
      ctx.fillStyle = '#007749';
      ctx.fillRect(x, y + h * 0.36, w, h * 0.28);
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w * 0.36, y + h / 2);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();
      break;
    case 4: // Morocco
      ctx.fillStyle = '#C1272D';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#006233';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, h * 0.18, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 5: // Kenya
      hStripes(['#000000', '#FFFFFF', '#BB0000', '#FFFFFF', '#006600']);
      circle(x + w / 2, y + h / 2, h * 0.16, '#BB0000');
      break;
    case 6: // Ethiopia
      hStripes(['#078930', '#FCDD09', '#DA121A']);
      circle(x + w / 2, y + h / 2, h * 0.16, '#0F47AF');
      break;
    case 7: // Egypt
      hStripes(['#CE1126', '#FFFFFF', '#000000']);
      circle(x + w / 2, y + h / 2, h * 0.11, '#C09300');
      break;
    case 8: // Japan
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y, w, h);
      circle(x + w / 2, y + h / 2, h * 0.28, '#BC002D');
      break;
    case 9: // Brazil
      ctx.fillStyle = '#009C3B';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#FFDF00';
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + h * 0.14);
      ctx.lineTo(x + w * 0.86, y + h / 2);
      ctx.lineTo(x + w / 2, y + h * 0.86);
      ctx.lineTo(x + w * 0.14, y + h / 2);
      ctx.closePath();
      ctx.fill();
      circle(x + w / 2, y + h / 2, h * 0.18, '#002776');
      break;
    case 10: // Jamaica
      ctx.fillStyle = '#009B3A';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.moveTo(x, y + h * 0.12);
      ctx.lineTo(x + w * 0.4, y + h / 2);
      ctx.lineTo(x, y + h * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + w, y + h * 0.12);
      ctx.lineTo(x + w * 0.6, y + h / 2);
      ctx.lineTo(x + w, y + h * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FED100';
      ctx.lineWidth = Math.max(2, h * 0.14);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x, y + h);
      ctx.stroke();
      break;
    case 11: // UK
      ctx.fillStyle = '#012169';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(2, h * 0.2);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.moveTo(x + w, y);
      ctx.lineTo(x, y + h);
      ctx.stroke();
      ctx.fillStyle = '#C8102E';
      ctx.fillRect(x + w * 0.43, y, w * 0.14, h);
      ctx.fillRect(x, y + h * 0.4, w, h * 0.2);
      break;
    case 12: // France
      vStripes(['#002395', '#FFFFFF', '#ED2939']);
      break;
    case 13: // South Korea
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(x, y, w, h);
      circle(x + w / 2, y + h / 2, h * 0.24, '#CD2E3A');
      ctx.fillStyle = '#0047A0';
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, h * 0.24, 0, Math.PI);
      ctx.fill();
      break;
    case 14: // Colombia
      ctx.fillStyle = '#FCD116';
      ctx.fillRect(x, y, w, h * 0.5);
      ctx.fillStyle = '#003893';
      ctx.fillRect(x, y + h * 0.5, w, h * 0.25);
      ctx.fillStyle = '#CE1126';
      ctx.fillRect(x, y + h * 0.75, w, h * 0.25);
      break;
    case 15: // India
      hStripes(['#FF9933', '#FFFFFF', '#138808']);
      circle(x + w / 2, y + h / 2, h * 0.13, '#000080');
      break;
    case 16: // Mexico
      vStripes(['#006847', '#FFFFFF', '#CE1126']);
      circle(x + w / 2, y + h / 2, h * 0.11, '#8B5E3C');
      break;
    case 17: // Spain
      ctx.fillStyle = '#AA151B';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#F1BF00';
      ctx.fillRect(x, y + h * 0.25, w, h * 0.5);
      break;
    case 18: // Argentina
      hStripes(['#74ACDF', '#FFFFFF', '#74ACDF']);
      circle(x + w / 2, y + h / 2, h * 0.12, '#F6B40E');
      break;
    case 19: // Canada
      vStripes(['#FF0000', '#FFFFFF', '#FF0000']);
      circle(x + w / 2, y + h / 2, h * 0.16, '#FF0000');
      break;
    case 20: // Turkey
      ctx.fillStyle = '#E30A17';
      ctx.fillRect(x, y, w, h);
      circle(x + w * 0.42, y + h / 2, h * 0.22, '#FFFFFF');
      circle(x + w * 0.47, y + h / 2, h * 0.17, '#E30A17');
      break;
    case 21: // Germany
      hStripes(['#000000', '#DD0000', '#FFCE00']);
      break;
    case 22: // Italy
      vStripes(['#009246', '#FFFFFF', '#CE2B37']);
      break;
    default: // USA
      hStripes(['#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234']);
      ctx.fillStyle = '#3C3B6E';
      ctx.fillRect(x, y, w * 0.45, h * 0.54);
      break;
  }

  // Thin crisp dark-silver divider line between adjacent flags
  ctx.fillStyle = 'rgba(10, 12, 16, 0.55)';
  ctx.fillRect(x + w - 2, y, 2, h);
  ctx.restore();
}

function buildThinFlagRibbonTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 2048;
  const height = 48;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const count = 48; // 2 full cycles of 24 flags for crisp slim flag proportions around circumference
    const cellW = width / count;
    for (let i = 0; i < count; i++) {
      drawFlagCell(ctx, i, i * cellW, 0, cellW, height);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

// Big, Sculptural Black Over-Ear Studio Headphones hugging the Earth Globe
function buildBigBlackHeadphonesGroup(
  globeRadius: number,
  geos: THREE.BufferGeometry[],
  mats: THREE.Material[]
): THREE.Group {
  const group = new THREE.Group();

  const matteBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x101216,
    roughness: 0.44,
    metalness: 0.14,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
  });
  const plushLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x090a0d,
    roughness: 0.84,
    metalness: 0.04,
  });
  const satinMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1d2028,
    roughness: 0.26,
    metalness: 0.88,
  });
  const darkChromeTrimMat = new THREE.MeshStandardMaterial({
    color: 0x454b58,
    roughness: 0.22,
    metalness: 0.92,
  });
  mats.push(matteBlackMat, plushLeatherMat, satinMetalMat, darkChromeTrimMat);

  // Heavy Contoured Black Headband Arch across the top of the Globe
  const bandRadius = globeRadius + 0.135;
  const outerBandGeo = new THREE.TorusGeometry(bandRadius, 0.125, 22, 80, Math.PI * 1.06);
  const outerBand = new THREE.Mesh(outerBandGeo, satinMetalMat);
  outerBand.rotation.z = -Math.PI * 0.03;
  group.add(outerBand);

  // Inner Padded Leatherette Headband Cushion
  const padGeo = new THREE.TorusGeometry(bandRadius - 0.078, 0.088, 16, 72, Math.PI * 0.92);
  const innerPad = new THREE.Mesh(padGeo, plushLeatherMat);
  innerPad.rotation.z = Math.PI * 0.04;
  group.add(innerPad);

  // Crisp Top Spine Trim Ridge along headband
  const spineGeo = new THREE.TorusGeometry(bandRadius + 0.115, 0.018, 10, 72, Math.PI * 0.96);
  const spine = new THREE.Mesh(spineGeo, darkChromeTrimMat);
  spine.rotation.z = Math.PI * 0.02;
  group.add(spine);

  // Substantial Over-Ear Cups, Cushions, Yoke Arms & Caps
  const cushionGeo = new THREE.TorusGeometry(0.54, 0.155, 22, 48);
  const cupOuterGeo = new THREE.CylinderGeometry(0.52, 0.58, 0.26, 48);
  const cupDomeGeo = new THREE.SphereGeometry(0.52, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.45);
  const bezelGeo = new THREE.TorusGeometry(0.52, 0.026, 12, 48);
  const centerBadgeGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.075, 32);
  const yokeArmGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.44, 14);
  const yokeForkGeo = new THREE.TorusGeometry(0.56, 0.042, 12, 36, Math.PI * 0.74);

  geos.push(
    outerBandGeo,
    padGeo,
    spineGeo,
    cushionGeo,
    cupOuterGeo,
    cupDomeGeo,
    bezelGeo,
    centerBadgeGeo,
    yokeArmGeo,
    yokeForkGeo
  );

  for (const side of [-1, 1] as const) {
    const cupGroup = new THREE.Group();
    cupGroup.position.set(side * (globeRadius + 0.04), -0.02, 0.06);
    cupGroup.rotation.y = side * 0.06;
    group.add(cupGroup);

    // Thick black plush earpad hugging the globe
    const cushion = new THREE.Mesh(cushionGeo, plushLeatherMat);
    cushion.rotation.y = Math.PI / 2;
    cushion.position.x = -side * 0.06;
    cupGroup.add(cushion);

    // Main sculpted matte-black acoustic housing
    const shell = new THREE.Mesh(cupOuterGeo, matteBlackMat);
    shell.rotation.z = side * (Math.PI / 2);
    shell.position.x = side * 0.08;
    cupGroup.add(shell);

    // Curved outer acoustic dome
    const dome = new THREE.Mesh(cupDomeGeo, satinMetalMat);
    dome.rotation.z = -side * (Math.PI / 2);
    dome.scale.set(1, 0.34, 1);
    dome.position.x = side * 0.18;
    cupGroup.add(dome);

    // Sleek dark-chrome outer rim catchlight
    const bezel = new THREE.Mesh(bezelGeo, darkChromeTrimMat);
    bezel.rotation.y = Math.PI / 2;
    bezel.position.x = side * 0.205;
    cupGroup.add(bezel);

    // Center studio hub plate
    const badge = new THREE.Mesh(centerBadgeGeo, plushLeatherMat);
    badge.rotation.z = side * (Math.PI / 2);
    badge.position.x = side * 0.24;
    cupGroup.add(badge);

    // Metallic slider stem connecting band -> earcup yoke
    const yokeArm = new THREE.Mesh(yokeArmGeo, darkChromeTrimMat);
    yokeArm.position.set(side * 0.075, 0.54, 0);
    yokeArm.rotation.z = -side * 0.14;
    cupGroup.add(yokeArm);

    // Outer swiveling yoke bracket hugging earcup
    const yokeFork = new THREE.Mesh(yokeForkGeo, satinMetalMat);
    yokeFork.rotation.y = Math.PI / 2;
    yokeFork.rotation.z = -Math.PI * 0.37;
    yokeFork.position.x = side * 0.11;
    cupGroup.add(yokeFork);
  }

  return group;
}

export function BeatsHeroGlobe3D({ paused = false }: BeatsHeroGlobe3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  const [fallbackVisible, setFallbackVisible] = useState(false);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const mqReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackVisible(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio RoomEnvironment reflection map so black satin/metallic headphones catch realistic highlights
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const width = Math.max(1, mountEl.clientWidth);
    const height = Math.max(1, mountEl.clientHeight);
    const FOV_DEG = 36;
    const camera = new THREE.PerspectiveCamera(FOV_DEG, width / height, 0.1, 80);

    // Balanced studio lighting rig: warm key highlighting Africa, cool atmospheric rim separating dark headphones
    const hemiLight = new THREE.HemisphereLight(0xd6eeff, 0x261d17, 0.85);
    scene.add(hemiLight);

    const sunDir = new THREE.Vector3(4.5, 3.2, 6.8).normalize();
    const keyLight = new THREE.DirectionalLight(0xfff2de, 2.25);
    keyLight.position.copy(sunDir).multiplyScalar(12);
    scene.add(keyLight);

    const rimCoolLight = new THREE.DirectionalLight(0x60a5fa, 1.55);
    rimCoolLight.position.set(-7.5, 3.5, -3.5);
    scene.add(rimCoolLight);

    const headphoneRimLight = new THREE.DirectionalLight(0xf1f5f9, 1.1);
    headphoneRimLight.position.set(-5.0, 5.5, 4.0);
    scene.add(headphoneRimLight);

    const warmUnderFill = new THREE.DirectionalLight(0xea843d, 0.72);
    warmUnderFill.position.set(2.5, -5.0, 4.0);
    scene.add(warmUnderFill);

    const rootPivot = new THREE.Group();
    scene.add(rootPivot);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTexs: THREE.Texture[] = [];

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // 1. Cropped Earth Globe from Attached Reference Image (Africa centered)
    const GLOBE_RADIUS = 1.56;
    let disposed = false;
    const globeAsset = createCroppedGlobeTexture(maxAniso, () => {
      if (!disposed) {
        renderer.render(scene, camera);
      }
    });
    disposableTexs.push(globeAsset.texture);

    const globeGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 72, 54);
    applyPlanarFrontProjectionUVs(globeGeo, GLOBE_RADIUS);

    const globeMat = new THREE.MeshStandardMaterial({
      map: globeAsset.texture,
      emissiveMap: globeAsset.texture,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.62,
      metalness: 0.04,
    });
    const globeMesh = new THREE.Mesh(globeGeo, globeMat);
    rootPivot.add(globeMesh);
    disposableGeos.push(globeGeo);
    disposableMats.push(globeMat);

    // Atmospheric Fresnel Glow
    const atmoGeo = new THREE.SphereGeometry(GLOBE_RADIUS * 1.045, 48, 36);
    const atmoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color(0x60a5fa) },
      },
      vertexShader: `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float ndotv = clamp(dot(vNormalView, vViewDir), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 3.2);
          gl_FragColor = vec4(uColor, rim * 0.58);
        }
      `,
    });
    rootPivot.add(new THREE.Mesh(atmoGeo, atmoMat));
    disposableGeos.push(atmoGeo);
    disposableMats.push(atmoMat);

    // 2. Big Black Over-Ear Studio Headphones on the Globe
    const headphones = buildBigBlackHeadphonesGroup(
      GLOBE_RADIUS,
      disposableGeos,
      disposableMats
    );
    headphones.rotation.z = -0.04;
    rootPivot.add(headphones);

    // 3. Single Thin Flag Ring Orbiting the Globe & Headphones
    const ribbonTex = buildThinFlagRibbonTexture(maxAniso);
    disposableTexs.push(ribbonTex);

    const flagRingGroup = new THREE.Group();
    flagRingGroup.rotation.x = 0.36;
    flagRingGroup.rotation.y = -0.18;
    flagRingGroup.rotation.z = -0.22;
    rootPivot.add(flagRingGroup);

    const FLAG_RING_R = 2.26;
    const FLAG_RING_H = 0.072;
    const bandGeo = new THREE.CylinderGeometry(
      FLAG_RING_R,
      FLAG_RING_R,
      FLAG_RING_H,
      160,
      1,
      true
    );
    const bandMat = new THREE.MeshStandardMaterial({
      map: ribbonTex,
      emissiveMap: ribbonTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.24,
      roughness: 0.35,
      metalness: 0.15,
      side: THREE.DoubleSide,
    });
    flagRingGroup.add(new THREE.Mesh(bandGeo, bandMat));
    disposableGeos.push(bandGeo);
    disposableMats.push(bandMat);

    // Razor-thin metallic borders along top & bottom edges of the thin flag ribbon
    const rimWireGeo = new THREE.TorusGeometry(FLAG_RING_R, 0.0045, 8, 160);
    const rimWireMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.9,
      roughness: 0.2,
    });
    for (const edgeY of [-FLAG_RING_H * 0.5, FLAG_RING_H * 0.5]) {
      const wire = new THREE.Mesh(rimWireGeo, rimWireMat);
      wire.rotation.x = Math.PI / 2;
      wire.position.y = edgeY;
      flagRingGroup.add(wire);
    }
    disposableGeos.push(rimWireGeo);
    disposableMats.push(rimWireMat);

    // Tight framing around Globe + Big Black Headphones + Thin Flag Ring ONLY
    const FIT_RADIUS_X = 2.4;
    const FIT_RADIUS_Y = 2.04;
    const updateCameraFraming = (w: number, h: number) => {
      const aspect = Math.max(0.5, w / Math.max(1, h));
      camera.aspect = aspect;
      const halfFovRad = THREE.MathUtils.degToRad(FOV_DEG * 0.5);
      const tanHalf = Math.tan(halfFovRad);
      const zVert = (FIT_RADIUS_Y * 1.04) / tanHalf;
      const zHoriz = (FIT_RADIUS_X * 1.04) / (tanHalf * aspect);
      camera.position.set(0, 0, Math.max(zVert, zHoriz));
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    updateCameraFraming(width, height);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      const w = Math.max(1, mountEl.clientWidth);
      const h = Math.max(1, mountEl.clientHeight);
      updateCameraFraming(w, h);
      renderer.render(scene, camera);
    };
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(handleResize)
        : null;
    resizeObserver?.observe(mountEl);

    let isInViewport = true;
    let isTabVisible =
      typeof document === 'undefined' || document.visibilityState === 'visible';
    let isContextLost = false;

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some((entry) => entry.isIntersecting);
            },
            { threshold: 0.02 }
          )
        : null;
    intersectionObserver?.observe(mountEl);

    const handleVisibilityChange = () => {
      isTabVisible = document.visibilityState === 'visible';
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
    };
    const handleContextRestored = () => {
      isContextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored
    );

    let frameId = 0;
    let prevTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const stepScene = (dt: number) => {
      elapsed += dt;
      // Keep the cropped Earth image facing forward cleanly; thin flag ring & headphones gently animate
      globeMesh.rotation.y = Math.sin(elapsed * 0.35) * 0.025;
      flagRingGroup.rotation.y += dt * 0.14;
      headphones.rotation.z = -0.04 + Math.sin(elapsed * 0.65) * 0.012;
    };

    renderer.render(scene, camera);

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const shouldAnimate =
        !mqReduced &&
        !pausedRef.current &&
        isInViewport &&
        isTabVisible &&
        !isContextLost;

      if (shouldAnimate) {
        stepScene(rawDt);
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (!mqReduced) {
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    return () => {
      disposed = true;
      globeAsset.cancel();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);

      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored
      );
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();

      envRenderTarget.dispose();
      disposableTexs.forEach((t) => t.dispose());
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());

      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallbackVisible) {
    return (
      <div
        aria-hidden="true"
        className="w-full h-full flex items-center justify-center"
      >
        <div
          className="w-72 h-72 rounded-full border-4 border-zinc-900 bg-no-repeat shadow-2xl"
          style={{
            backgroundImage: `url(${REFERENCE_GLOBE_IMAGE_SRC})`,
            backgroundSize: '671.8% 379.5%',
            backgroundPosition: '63.6% 32.8%',
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="w-full h-full min-h-[340px]"
    />
  );
}
