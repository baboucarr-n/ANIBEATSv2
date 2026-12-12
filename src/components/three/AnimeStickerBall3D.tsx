import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface AnimeStickerBall3DProps {
  imageUrl: string;
  boxImageUrls?: [string, string];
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

interface GlobeSurfaceTextures {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function buildGlobeSurfaceTextures(
  img: HTMLImageElement,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): GlobeSurfaceTextures {
  const width = isSoftwareGl ? 2048 : 4096;
  const height = isSoftwareGl ? 1024 : 2048;

  // 1. Vibrant Albedo Canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext('2d');

  if (ctx) {
    // Rich deep slate-white studio enamel base so gaps between stickers feel like oceanic globe lacquer
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
    oceanGrad.addColorStop(0, '#EEF2F8');
    oceanGrad.addColorStop(0.5, '#FFFFFF');
    oceanGrad.addColorStop(1, '#E8EEF6');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.filter = 'saturate(1.54) contrast(1.16) brightness(1.02)';

    const iw = img.naturalWidth || img.width || 1024;
    const ih = img.naturalHeight || img.height || 1024;

    // Edge-to-edge sticker collage wrap across full 360° globe
    const innerPad = 0.14;
    const sxInner = iw * innerPad;
    const syInner = ih * innerPad;
    const swInner = iw * (1 - innerPad * 2);
    const shInner = ih * (1 - innerPad * 2);

    const cols = 4;
    const rows = 2;
    const tileW = width / cols;
    const tileH = height / rows;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        ctx.save();
        ctx.translate(col * tileW + tileW / 2, row * tileH + tileH / 2);
        if ((row + col) % 2 === 1) {
          ctx.scale(-1, 1);
        }
        ctx.drawImage(
          img,
          sxInner,
          syInner,
          swInner,
          shInner,
          -tileW / 2 - 6,
          -tileH / 2 - 6,
          tileW + 12,
          tileH + 12
        );
        ctx.restore();
      }
    }

    // Upright hero circular collage stamps around the planet equator
    const circlePad = 0.045;
    const sxFull = iw * circlePad;
    const syFull = ih * circlePad;
    const swFull = iw * (1 - circlePad * 2);
    const shFull = ih * (1 - circlePad * 2);

    const stampCenters = [width * 0.16, width * 0.5, width * 0.84];
    const stampRadius = height * 0.43;
    for (const cx of stampCenters) {
      const cy = height * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, stampRadius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(
        img,
        sxFull,
        syFull,
        swFull,
        shFull,
        cx - stampRadius,
        cy - stampRadius,
        stampRadius * 2,
        stampRadius * 2
      );
      ctx.restore();
    }

    ctx.filter = 'none';
  }

  // 2. Derived Relief Bump & Roughness Maps (Linear data maps)
  const dataW = isSoftwareGl ? 512 : 1024;
  const dataH = isSoftwareGl ? 256 : 512;

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = dataW;
  sampleCanvas.height = dataH;
  const sCtx = sampleCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = dataW;
  bumpCanvas.height = dataH;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = dataW;
  roughCanvas.height = dataH;
  const rCtx = roughCanvas.getContext('2d');

  if (sCtx && bCtx && rCtx) {
    sCtx.drawImage(colorCanvas, 0, 0, dataW, dataH);
    const srcData = sCtx.getImageData(0, 0, dataW, dataH).data;
    const bumpImg = bCtx.createImageData(dataW, dataH);
    const roughImg = rCtx.createImageData(dataW, dataH);
    const bData = bumpImg.data;
    const rData = roughImg.data;

    for (let i = 0; i < srcData.length; i += 4) {
      const r = srcData[i];
      const g = srcData[i + 1];
      const b = srcData[i + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Colored/dark sticker continents stand raised; pure white enamel channels sit recessed & glossy
      const isWhiteGap = lum > 0.9 && sat < 0.12;
      const elevation = isWhiteGap
        ? 45
        : Math.round(135 + (1 - lum) * 75 + sat * 45);
      const roughnessVal = isWhiteGap ? 52 : Math.round(118 + sat * 42);

      bData[i] = elevation;
      bData[i + 1] = elevation;
      bData[i + 2] = elevation;
      bData[i + 3] = 255;

      rData[i] = roughnessVal;
      rData[i + 1] = roughnessVal;
      rData[i + 2] = roughnessVal;
      rData[i + 3] = 255;
    }

    bCtx.putImageData(bumpImg, 0, 0);
    rCtx.putImageData(roughImg, 0, 0);
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.ClampToEdgeWrapping;
  colorMap.minFilter = THREE.LinearMipmapLinearFilter;
  colorMap.magFilter = THREE.LinearFilter;
  colorMap.anisotropy = Math.max(1, maxAnisotropy);
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  return { colorMap, bumpMap, roughnessMap };
}

function buildGlobeGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    // Subtle cartographic longitude meridians (12 divisions = 30° each)
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 12; i++) {
      const x = (i / 12) * width;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Subtle latitude parallels (6 divisions)
    for (let j = 1; j < 6; j++) {
      const y = (j / 6) * height;
      const isEquator = j === 3;
      ctx.strokeStyle = isEquator
        ? 'rgba(168, 232, 74, 0.65)'
        : 'rgba(56, 189, 248, 0.3)';
      ctx.lineWidth = isEquator ? 2.6 : 1.3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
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

function buildCloudLayerTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    // Deterministic soft planetary cloud bands & atmospheric wisps
    let seed = 4217;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 64; i++) {
      const cx = rand() * width;
      const cy = height * (0.12 + rand() * 0.76);
      const rx = 55 + rand() * 140;
      const ry = 10 + rand() * 24;
      const alpha = 0.08 + rand() * 0.14;

      const drawBand = (ox: number) => {
        ctx.save();
        ctx.translate(cx + ox, cy);
        ctx.scale(1, ry / rx);
        const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
        grad.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(240, 249, 255, ${(alpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      // Wrap across seam seamlessly
      drawBand(0);
      if (cx - rx < 0) drawBand(width);
      if (cx + rx > width) drawBand(-width);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

type MiniPlanetVariant = 'oceanic' | 'gasGiant' | 'emerald';

function buildMiniPlanetTexture(
  variant: MiniPlanetVariant,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    let seed =
      variant === 'oceanic' ? 3109 : variant === 'gasGiant' ? 6721 : 9413;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    if (variant === 'oceanic') {
      const seaGrad = ctx.createLinearGradient(0, 0, 0, height);
      seaGrad.addColorStop(0, '#0369A1');
      seaGrad.addColorStop(0.5, '#0EA5E9');
      seaGrad.addColorStop(1, '#0284C7');
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, 0, width, height);

      // Vibrant stylized continents + cloud swirls
      const landColors = ['#A8E84A', '#FEF08A', '#FF6B9D'];
      for (let i = 0; i < 20; i++) {
        const x = rand() * width;
        const y = height * (0.16 + rand() * 0.68);
        const rx = 14 + rand() * 34;
        const ry = 10 + rand() * 22;
        ctx.fillStyle = landColors[i % landColors.length];
        for (const ox of [0, -width, width]) {
          ctx.beginPath();
          ctx.ellipse(x + ox, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Crisp polar caps & white cloud streaks
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillRect(0, 0, width, 16);
      ctx.fillRect(0, height - 16, width, 16);
      for (let i = 0; i < 16; i++) {
        const x = rand() * width;
        const y = height * (0.15 + rand() * 0.7);
        const w = 36 + rand() * 72;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.fillRect(x, y, w, 5 + rand() * 5);
      }
    } else if (variant === 'gasGiant') {
      const bandGrad = ctx.createLinearGradient(0, 0, 0, height);
      bandGrad.addColorStop(0.0, '#C2410C');
      bandGrad.addColorStop(0.14, '#FB923C');
      bandGrad.addColorStop(0.28, '#FEF3C7');
      bandGrad.addColorStop(0.42, '#EA843D');
      bandGrad.addColorStop(0.54, '#FF6B9D');
      bandGrad.addColorStop(0.68, '#FDE047');
      bandGrad.addColorStop(0.82, '#EA580C');
      bandGrad.addColorStop(1.0, '#9A3412');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(0, 0, width, height);

      // Horizontal atmospheric jet bands
      for (let i = 0; i < 24; i++) {
        const y = rand() * height;
        const h = 3 + rand() * 10;
        ctx.fillStyle =
          i % 2 === 0
            ? 'rgba(255, 255, 255, 0.24)'
            : 'rgba(124, 45, 18, 0.18)';
        ctx.fillRect(0, y, width, h);
      }

      // Iconic crimson-gold storm vortex
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.ellipse(width * 0.36, height * 0.56, 36, 20, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      const deepGrad = ctx.createLinearGradient(0, 0, 0, height);
      deepGrad.addColorStop(0, '#0F172A');
      deepGrad.addColorStop(0.5, '#0F766E');
      deepGrad.addColorStop(1, '#1E293B');
      ctx.fillStyle = deepGrad;
      ctx.fillRect(0, 0, width, height);

      // Luminous lime landmasses + cyan ridge highlights
      for (let i = 0; i < 22; i++) {
        const x = rand() * width;
        const y = height * (0.14 + rand() * 0.72);
        const rx = 12 + rand() * 28;
        const ry = 8 + rand() * 18;
        ctx.fillStyle = i % 3 === 0 ? '#38BDF8' : '#A8E84A';
        for (const ox of [0, -width, width]) {
          ctx.beginPath();
          ctx.ellipse(x + ox, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
      ctx.fillRect(0, 0, width, 14);
      ctx.fillRect(0, height - 14, width, 14);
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

function buildBoxStickerFaceTexture(
  img: HTMLImageElement,
  mode: 'round' | 'dense',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const iw = img.naturalWidth || img.width || 512;
    const ih = img.naturalHeight || img.height || 512;

    if (mode === 'dense') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.filter = 'saturate(1.36) contrast(1.12)';
      const pad = 0.03;
      ctx.drawImage(
        img,
        iw * pad,
        ih * pad,
        iw * (1 - pad * 2),
        ih * (1 - pad * 2),
        0,
        0,
        size,
        size
      );
      ctx.filter = 'none';
    } else {
      const bgGrad = ctx.createLinearGradient(0, 0, size, size);
      bgGrad.addColorStop(0, '#F8FAFC');
      bgGrad.addColorStop(1, '#EEF6FF');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, size, size);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.filter = 'saturate(1.38) contrast(1.12)';
      const pad = 0.04;
      const drawPad = 14;
      ctx.drawImage(
        img,
        iw * pad,
        ih * pad,
        iw * (1 - pad * 2),
        ih * (1 - pad * 2),
        drawPad,
        drawPad,
        size - drawPad * 2,
        size - drawPad * 2
      );
      ctx.filter = 'none';
    }

    // Crisp subtle edge frame so the 6 box faces separate cleanly in 3D space
    ctx.strokeStyle = 'rgba(18, 20, 23, 0.22)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, size - 10, size - 10);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function buildRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.06,
      size / 2,
      size / 2,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(18, 20, 23, 0.36)');
    grad.addColorStop(0.55, 'rgba(18, 20, 23, 0.14)');
    grad.addColorStop(1, 'rgba(18, 20, 23, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function buildPlanetaryRingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const width = 512;
  const height = 32;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0.0, 'rgba(56, 189, 248, 0.0)');
    grad.addColorStop(0.06, 'rgba(56, 189, 248, 0.85)');
    grad.addColorStop(0.22, 'rgba(168, 232, 74, 0.72)');
    grad.addColorStop(0.25, 'rgba(18, 20, 23, 0.05)');
    grad.addColorStop(0.32, 'rgba(18, 20, 23, 0.05)');
    grad.addColorStop(0.35, 'rgba(250, 204, 21, 0.92)');
    grad.addColorStop(0.50, 'rgba(234, 132, 61, 0.96)');
    grad.addColorStop(0.63, 'rgba(254, 240, 138, 0.88)');
    grad.addColorStop(0.66, 'rgba(18, 20, 23, 0.06)');
    grad.addColorStop(0.71, 'rgba(18, 20, 23, 0.06)');
    grad.addColorStop(0.74, 'rgba(168, 232, 74, 0.86)');
    grad.addColorStop(0.90, 'rgba(56, 189, 248, 0.88)');
    grad.addColorStop(1.0, 'rgba(56, 189, 248, 0.0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Crisp concentric sub-striations like real planetary ring grooves
    for (let x = 20; x < width - 16; x += 9) {
      ctx.fillStyle =
        x % 18 === 0
          ? 'rgba(255, 255, 255, 0.24)'
          : 'rgba(18, 20, 23, 0.14)';
      ctx.fillRect(x, 0, 2, height);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createRadialRingGeometry(
  innerRadius: number,
  outerRadius: number,
  thetaSegments = 128
): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerRadius, outerRadius, thetaSegments, 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const span = Math.max(0.0001, outerRadius - innerRadius);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r = Math.sqrt(x * x + y * y);
    const u = Math.max(0, Math.min(1, (r - innerRadius) / span));
    const v = (Math.atan2(y, x) + Math.PI) / (Math.PI * 2);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

const _dummyObj = new THREE.Object3D();
const _tempColor = new THREE.Color();

export function AnimeStickerBall3D({
  imageUrl,
  boxImageUrls,
  paused = false,
}: AnimeStickerBall3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  const [fallbackVisible, setFallbackVisible] = useState(false);

  const boxRoundUrl = boxImageUrls?.[0] ?? '/assets/aistudio/image_8c83c8d5.png';
  const boxDenseUrl = boxImageUrls?.[1] ?? '/assets/aistudio/image_d5843388.png';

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
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio RoomEnvironment reflection map for authentic 3D glossy globe curvature
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const width = Math.max(1, mountEl.clientWidth);
    const height = Math.max(1, mountEl.clientHeight);
    const FOV_DEG = 38;
    const camera = new THREE.PerspectiveCamera(FOV_DEG, width / height, 0.1, 80);

    // Warm/cool 3-point planetary lighting rig for clear day/night terminator depth
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.68);
    scene.add(hemiLight);

    const sunDir = new THREE.Vector3(8.5, 4.2, 3.6).normalize();
    const sunLight = new THREE.DirectionalLight(0xfff8eb, 2.05);
    sunLight.position.copy(sunDir).multiplyScalar(12);
    scene.add(sunLight);

    const nightRimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    nightRimLight.position.set(-8.0, -1.8, -4.5);
    scene.add(nightRimLight);

    const limeRimLight = new THREE.DirectionalLight(0xa8e84a, 0.88);
    limeRimLight.position.set(-3.5, 5.5, -4.5);
    scene.add(limeRimLight);

    // Whole Planetary World Assembly
    const worldPivot = new THREE.Group();
    scene.add(worldPivot);

    // Earth-like 23.4° axial tilt
    const planetAxis = new THREE.Group();
    planetAxis.rotation.z = 0.34;
    planetAxis.rotation.x = 0.16;
    worldPivot.add(planetAxis);

    const BALL_RADIUS = 2.34;
    const sphereGeo = new THREE.SphereGeometry(BALL_RADIUS, 72, 54);
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.03,
      clearcoat: 0.62,
      clearcoatRoughness: 0.18,
      reflectivity: 0.78,
      envMapIntensity: 0.85,
      bumpScale: 0.045,
    });
    const ballMesh = new THREE.Mesh(sphereGeo, sphereMat);
    planetAxis.add(ballMesh);

    // Subtle longitude/latitude globe meridian cage rotating in lockstep with surface
    const gridTex = buildGlobeGridTexture(
      renderer.capabilities.getMaxAnisotropy()
    );
    const gridGeo = new THREE.SphereGeometry(BALL_RADIUS * 1.005, 48, 36);
    const gridMat = new THREE.MeshBasicMaterial({
      map: gridTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const gridMesh = new THREE.Mesh(gridGeo, gridMat);
    ballMesh.add(gridMesh);

    // Independent slow-drifting cloud / upper-atmosphere layer for parallax depth
    const cloudTex = buildCloudLayerTexture();
    const cloudGeo = new THREE.SphereGeometry(BALL_RADIUS * 1.022, 56, 42);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.76,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    planetAxis.add(cloudMesh);

    // Inner atmospheric Fresnel rim (weighted toward sun-lit limb, crisp edge)
    const atmoGeo = new THREE.SphereGeometry(BALL_RADIUS * 1.038, 64, 48);
    const atmoMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: {
        uColorInner: { value: new THREE.Color(0x38bdf8) },
        uColorOuter: { value: new THREE.Color(0xa8e84a) },
        uSunDir: { value: sunDir.clone() },
      },
      vertexShader: `
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vWorldNormal;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColorInner;
        uniform vec3 uColorOuter;
        uniform vec3 uSunDir;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying vec3 vWorldNormal;
        void main() {
          float ndotv = clamp(dot(vNormalView, vViewDir), 0.0, 1.0);
          float rim = pow(1.0 - ndotv, 3.6);
          float sunFactor = 0.45 + 0.55 * clamp(dot(vWorldNormal, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uColorInner, uColorOuter, rim * 0.65);
          gl_FragColor = vec4(col, rim * sunFactor * 0.72);
        }
      `,
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    planetAxis.add(atmoMesh);

    // Outer planetary aura shell (BackSide soft horizon halo)
    const haloGeo = new THREE.SphereGeometry(BALL_RADIUS * 1.095, 56, 42);
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      uniforms: {
        uHaloColor: { value: new THREE.Color(0x38bdf8) },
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
        uniform vec3 uHaloColor;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float ndotv = dot(vNormalView, vViewDir);
          float glow = pow(clamp(0.65 + ndotv, 0.0, 1.0), 3.4);
          gl_FragColor = vec4(uHaloColor, glow * 0.28);
        }
      `,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    planetAxis.add(haloMesh);

    // Planetary equatorial orbital rings + instanced satellite stardust belt
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.x = Math.PI * 0.37;
    orbitGroup.rotation.y = -0.22;
    planetAxis.add(orbitGroup);

    const ringBandTex = buildPlanetaryRingTexture(
      renderer.capabilities.getMaxAnisotropy()
    );
    const discGeo = createRadialRingGeometry(2.56, 2.84, 128);
    const discMat = new THREE.MeshStandardMaterial({
      map: ringBandTex,
      emissiveMap: ringBandTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.38,
      roughness: 0.25,
      metalness: 0.55,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringDisc = new THREE.Mesh(discGeo, discMat);
    orbitGroup.add(ringDisc);

    const ringGeo = new THREE.TorusGeometry(2.56, 0.014, 14, 128);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.85,
      transparent: true,
      opacity: 0.88,
    });
    const orbitRing = new THREE.Mesh(ringGeo, ringMat);
    orbitGroup.add(orbitRing);

    const outerRimGeo = new THREE.TorusGeometry(2.84, 0.016, 14, 128);
    const outerRimMat = new THREE.MeshStandardMaterial({
      color: 0xea843d,
      emissive: 0xea843d,
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.85,
      transparent: true,
      opacity: 0.9,
    });
    const outerOrbitRim = new THREE.Mesh(outerRimGeo, outerRimMat);
    orbitGroup.add(outerOrbitRim);

    // Secondary cross-tilted thin orbital ring for subtle multi-plane 3D depth
    const crossRingGroup = new THREE.Group();
    crossRingGroup.rotation.x = Math.PI * 0.43;
    crossRingGroup.rotation.y = 0.44;
    planetAxis.add(crossRingGroup);

    const crossDiscGeo = createRadialRingGeometry(2.66, 2.78, 128);
    const crossDiscMat = new THREE.MeshStandardMaterial({
      map: ringBandTex,
      emissiveMap: ringBandTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.3,
      roughness: 0.28,
      metalness: 0.5,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const crossRingDisc = new THREE.Mesh(crossDiscGeo, crossDiscMat);
    crossRingGroup.add(crossRingDisc);

    const innerRingGeo = new THREE.TorusGeometry(2.72, 0.012, 12, 128);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: 0xa8e84a,
      emissive: 0xa8e84a,
      emissiveIntensity: 0.38,
      roughness: 0.22,
      metalness: 0.82,
      transparent: true,
      opacity: 0.84,
    });
    const innerOrbitRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    crossRingGroup.add(innerOrbitRing);

    // Instanced orbital asteroid / stardust nodes along the ring plane
    const BELT_COUNT = 44;
    const beltGeo = new THREE.OctahedronGeometry(0.026, 0);
    const beltMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.78,
    });
    const beltMesh = new THREE.InstancedMesh(beltGeo, beltMat, BELT_COUNT);
    const beltPalette = [0x38bdf8, 0xa8e84a, 0xff6b9d, 0xea843d];
    let beltSeed = 7331;
    const beltRand = () => {
      beltSeed = (beltSeed * 16807) % 2147483647;
      return (beltSeed - 1) / 2147483646;
    };
    for (let i = 0; i < BELT_COUNT; i++) {
      const theta = (i / BELT_COUNT) * Math.PI * 2 + beltRand() * 0.08;
      const r = 2.7 + (beltRand() - 0.5) * 0.24;
      const zOff = (beltRand() - 0.5) * 0.07;
      const s = 0.65 + beltRand() * 0.85;
      _dummyObj.position.set(Math.cos(theta) * r, Math.sin(theta) * r, zOff);
      _dummyObj.rotation.set(beltRand() * Math.PI, beltRand() * Math.PI, 0);
      _dummyObj.scale.setScalar(s);
      _dummyObj.updateMatrix();
      beltMesh.setMatrixAt(i, _dummyObj.matrix);
      _tempColor.setHex(beltPalette[i % beltPalette.length]);
      beltMesh.setColorAt(i, _tempColor);
    }
    beltMesh.instanceMatrix.needsUpdate = true;
    if (beltMesh.instanceColor) beltMesh.instanceColor.needsUpdate = true;
    beltMesh.computeBoundingSphere();
    orbitGroup.add(beltMesh);

    // 3 Distinct Small Planets Orbiting the Ball across inclined 3D orbital planes
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const planet1Tex = buildMiniPlanetTexture('oceanic', maxAniso);
    const planet2Tex = buildMiniPlanetTexture('gasGiant', maxAniso);
    const planet3Tex = buildMiniPlanetTexture('emerald', maxAniso);

    const planetExtraGeos: THREE.BufferGeometry[] = [];
    const planetExtraMats: THREE.Material[] = [];

    // --- Orbit 1: Sky-Cyan Oceanic Mini-Planet (surface + swirling clouds + glow shell) ---
    const orbitPivot1 = new THREE.Group();
    orbitPivot1.rotation.x = Math.PI * 0.36;
    orbitPivot1.rotation.y = 0.24;
    orbitPivot1.rotation.z = 0.26;
    worldPivot.add(orbitPivot1);

    const miniPlanet1 = new THREE.Group();
    miniPlanet1.position.set(3.14, 0, 0);
    miniPlanet1.rotation.z = 0.28;
    orbitPivot1.add(miniPlanet1);

    const p1CoreGeo = new THREE.SphereGeometry(0.24, 36, 26);
    const p1CoreMat = new THREE.MeshPhysicalMaterial({
      map: planet1Tex,
      roughness: 0.44,
      metalness: 0.04,
      clearcoat: 0.68,
      clearcoatRoughness: 0.16,
    });
    miniPlanet1.add(new THREE.Mesh(p1CoreGeo, p1CoreMat));

    const p1CloudGeo = new THREE.SphereGeometry(0.252, 28, 20);
    const p1CloudMat = new THREE.MeshStandardMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.65,
      roughness: 0.9,
      depthWrite: false,
    });
    const p1Clouds = new THREE.Mesh(p1CloudGeo, p1CloudMat);
    miniPlanet1.add(p1Clouds);

    const p1AuraGeo = new THREE.SphereGeometry(0.266, 24, 18);
    const p1AuraMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.BackSide,
      depthWrite: false,
    });
    miniPlanet1.add(new THREE.Mesh(p1AuraGeo, p1AuraMat));
    planetExtraGeos.push(p1CoreGeo, p1CloudGeo, p1AuraGeo);
    planetExtraMats.push(p1CoreMat, p1CloudMat, p1AuraMat);

    // --- Orbit 2: Ringed Coral-Gold Gas Giant (banded globe + tilted ring + inner/outer rims) ---
    const orbitPivot2 = new THREE.Group();
    orbitPivot2.rotation.x = Math.PI * 0.41;
    orbitPivot2.rotation.y = -0.34;
    orbitPivot2.rotation.z = 2.84;
    worldPivot.add(orbitPivot2);

    const miniPlanet2 = new THREE.Group();
    miniPlanet2.position.set(3.32, 0, 0);
    miniPlanet2.rotation.z = -0.36;
    orbitPivot2.add(miniPlanet2);

    const p2CoreGeo = new THREE.SphereGeometry(0.27, 36, 26);
    const p2CoreMat = new THREE.MeshPhysicalMaterial({
      map: planet2Tex,
      roughness: 0.56,
      metalness: 0.05,
      clearcoat: 0.35,
      clearcoatRoughness: 0.24,
    });
    miniPlanet2.add(new THREE.Mesh(p2CoreGeo, p2CoreMat));

    const p2RingGroup = new THREE.Group();
    p2RingGroup.rotation.x = Math.PI * 0.38;
    p2RingGroup.rotation.y = 0.22;
    miniPlanet2.add(p2RingGroup);

    const p2DiscGeo = createRadialRingGeometry(0.36, 0.48, 64);
    const p2DiscMat = new THREE.MeshStandardMaterial({
      map: ringBandTex,
      emissiveMap: ringBandTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.3,
      roughness: 0.28,
      metalness: 0.5,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    p2RingGroup.add(new THREE.Mesh(p2DiscGeo, p2DiscMat));

    const p2InnerRimGeo = new THREE.TorusGeometry(0.36, 0.007, 10, 64);
    const p2InnerRimMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.8,
    });
    p2RingGroup.add(new THREE.Mesh(p2InnerRimGeo, p2InnerRimMat));

    const p2OuterRimGeo = new THREE.TorusGeometry(0.48, 0.008, 10, 64);
    const p2OuterRimMat = new THREE.MeshStandardMaterial({
      color: 0xea843d,
      emissive: 0xea843d,
      emissiveIntensity: 0.38,
      roughness: 0.25,
      metalness: 0.82,
    });
    p2RingGroup.add(new THREE.Mesh(p2OuterRimGeo, p2OuterRimMat));
    planetExtraGeos.push(p2CoreGeo, p2DiscGeo, p2InnerRimGeo, p2OuterRimGeo);
    planetExtraMats.push(p2CoreMat, p2DiscMat, p2InnerRimMat, p2OuterRimMat);

    // --- Orbit 3: Weird Sticker Box Planet (6-face sticker cube using both attached images + edge trim + hoop) ---
    const orbitPivot3 = new THREE.Group();
    orbitPivot3.rotation.x = Math.PI * 0.29;
    orbitPivot3.rotation.y = 0.44;
    orbitPivot3.rotation.z = 2.02;
    worldPivot.add(orbitPivot3);

    const miniPlanet3 = new THREE.Group();
    miniPlanet3.position.set(3.04, 0, 0);
    orbitPivot3.add(miniPlanet3);

    const boxCoreGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const boxFaceMaterials = Array.from({ length: 6 }, () =>
      new THREE.MeshPhysicalMaterial({
        map: planet3Tex,
        roughness: 0.36,
        metalness: 0.04,
        clearcoat: 0.68,
        clearcoatRoughness: 0.16,
      })
    );
    const boxCubeMesh = new THREE.Mesh(boxCoreGeo, boxFaceMaterials);
    boxCubeMesh.rotation.set(0.35, 0.55, 0.18);
    miniPlanet3.add(boxCubeMesh);

    const boxEdgeGeo = new THREE.EdgesGeometry(boxCoreGeo, 15);
    const boxEdgeMat = new THREE.LineBasicMaterial({
      color: 0x121417,
      transparent: true,
      opacity: 0.35,
    });
    boxCubeMesh.add(new THREE.LineSegments(boxEdgeGeo, boxEdgeMat));

    const boxHoopGeo = new THREE.TorusGeometry(0.355, 0.0065, 10, 64);
    const boxHoopMat = new THREE.MeshStandardMaterial({
      color: 0xa8e84a,
      emissive: 0xa8e84a,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.85,
    });
    const boxHoop = new THREE.Mesh(boxHoopGeo, boxHoopMat);
    boxHoop.rotation.x = Math.PI * 0.36;
    miniPlanet3.add(boxHoop);

    const boxAuraGeo = new THREE.SphereGeometry(0.365, 24, 18);
    const boxAuraMat = new THREE.MeshBasicMaterial({
      color: 0xa8e84a,
      transparent: true,
      opacity: 0.14,
      side: THREE.BackSide,
      depthWrite: false,
    });
    miniPlanet3.add(new THREE.Mesh(boxAuraGeo, boxAuraMat));

    planetExtraGeos.push(boxCoreGeo, boxEdgeGeo, boxHoopGeo, boxAuraGeo);
    planetExtraMats.push(...boxFaceMaterials, boxEdgeMat, boxHoopMat, boxAuraMat);

    // Grounding planetary shadow ellipse directly underneath the floating world
    const shadowTex = buildRadialShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(5.1, 1.1);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.set(0, -2.56, -0.4);
    scene.add(shadowPlane);

    // Guarantee the WHOLE planet + sleek rings + all 3 orbiting planets + shadow fit 100% uncropped
    const FIT_RADIUS_X = 3.82;
    const FIT_RADIUS_Y = 3.12;
    const updateCameraFraming = (w: number, h: number) => {
      const aspect = Math.max(0.42, w / Math.max(1, h));
      camera.aspect = aspect;
      const halfFovRad = THREE.MathUtils.degToRad(FOV_DEG * 0.5);
      const tanHalf = Math.tan(halfFovRad);
      const zVert = (FIT_RADIUS_Y * 1.035) / tanHalf;
      const zHoriz = (FIT_RADIUS_X * 1.035) / (tanHalf * aspect);
      camera.position.set(0, -0.06, Math.max(zVert, zHoriz));
      camera.lookAt(0, -0.06, 0);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    updateCameraFraming(width, height);

    let loadedColorMap: THREE.CanvasTexture | null = null;
    let loadedBumpMap: THREE.CanvasTexture | null = null;
    let loadedRoughMap: THREE.CanvasTexture | null = null;
    let loadedBoxRoundTex: THREE.CanvasTexture | null = null;
    let loadedBoxDenseTex: THREE.CanvasTexture | null = null;
    let disposed = false;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (disposed) return;
      const maps = buildGlobeSurfaceTextures(
        img,
        renderer.capabilities.getMaxAnisotropy(),
        isSoftwareGl
      );
      loadedColorMap = maps.colorMap;
      loadedBumpMap = maps.bumpMap;
      loadedRoughMap = maps.roughnessMap;

      sphereMat.map = loadedColorMap;
      sphereMat.bumpMap = loadedBumpMap;
      sphereMat.roughnessMap = loadedRoughMap;
      sphereMat.needsUpdate = true;
      renderer.render(scene, camera);
    };
    img.onerror = () => {
      if (!disposed) setFallbackVisible(true);
    };
    img.src = imageUrl;

    const boxImgRound = new Image();
    boxImgRound.crossOrigin = 'anonymous';
    boxImgRound.onload = () => {
      if (disposed) return;
      loadedBoxRoundTex = buildBoxStickerFaceTexture(
        boxImgRound,
        'round',
        maxAniso
      );
      // Alternating faces [1, 3, 4] get the circular sticker collage
      for (const faceIdx of [1, 3, 4]) {
        boxFaceMaterials[faceIdx].map = loadedBoxRoundTex;
        boxFaceMaterials[faceIdx].needsUpdate = true;
      }
      renderer.render(scene, camera);
    };
    boxImgRound.src = boxRoundUrl;

    const boxImgDense = new Image();
    boxImgDense.crossOrigin = 'anonymous';
    boxImgDense.onload = () => {
      if (disposed) return;
      loadedBoxDenseTex = buildBoxStickerFaceTexture(
        boxImgDense,
        'dense',
        maxAniso
      );
      // Alternating faces [0, 2, 5] get the full-bleed sticker collage
      for (const faceIdx of [0, 2, 5]) {
        boxFaceMaterials[faceIdx].map = loadedBoxDenseTex;
        boxFaceMaterials[faceIdx].needsUpdate = true;
      }
      renderer.render(scene, camera);
    };
    boxImgDense.src = boxDenseUrl;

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

    const stepPlanet = (dt: number) => {
      elapsed += dt;
      // Continuous, slow planetary rotation + independent upper-atmosphere wind drift
      ballMesh.rotation.y += dt * 0.17;
      cloudMesh.rotation.y += dt * 0.24;
      cloudMesh.rotation.z = Math.sin(elapsed * 0.15) * 0.04;
      orbitGroup.rotation.z += dt * 0.042;
      crossRingGroup.rotation.z -= dt * 0.056;
      orbitPivot1.rotation.z += dt * 0.068;
      miniPlanet1.rotation.y += dt * 0.22;
      p1Clouds.rotation.y += dt * 0.11;
      orbitPivot2.rotation.z -= dt * 0.048;
      miniPlanet2.rotation.y += dt * 0.16;
      orbitPivot3.rotation.z += dt * 0.072;
      boxCubeMesh.rotation.y += dt * 0.24;
      boxCubeMesh.rotation.x += dt * 0.14;
      boxHoop.rotation.z -= dt * 0.18;
      const hoverY = Math.sin(elapsed * 0.58) * 0.075;
      worldPivot.position.y = hoverY;
      // Shadow breathes smoothly opposite planet float
      const shadowScale = 1 - hoverY * 0.34;
      shadowPlane.scale.set(shadowScale, shadowScale, 1);
      shadowMat.opacity = 0.88 - hoverY * 0.65;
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
        stepPlanet(rawDt);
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

      if (loadedColorMap) loadedColorMap.dispose();
      if (loadedBumpMap) loadedBumpMap.dispose();
      if (loadedRoughMap) loadedRoughMap.dispose();
      if (loadedBoxRoundTex) loadedBoxRoundTex.dispose();
      if (loadedBoxDenseTex) loadedBoxDenseTex.dispose();
      gridTex.dispose();
      cloudTex.dispose();
      planet1Tex.dispose();
      planet2Tex.dispose();
      planet3Tex.dispose();
      shadowTex.dispose();
      ringBandTex.dispose();
      envRenderTarget.dispose();

      sphereGeo.dispose();
      sphereMat.dispose();
      gridGeo.dispose();
      gridMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      discGeo.dispose();
      discMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      outerRimGeo.dispose();
      outerRimMat.dispose();
      crossDiscGeo.dispose();
      crossDiscMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      beltGeo.dispose();
      beltMat.dispose();
      planetExtraGeos.forEach((g) => g.dispose());
      planetExtraMats.forEach((m) => m.dispose());
      shadowGeo.dispose();
      shadowMat.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    };
  }, [imageUrl, boxRoundUrl, boxDenseUrl]);

  if (fallbackVisible) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center opacity-100"
      >
        <img
          src={imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] object-contain rounded-full select-none saturate-150 contrast-115"
        />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 opacity-100"
    />
  );
}
