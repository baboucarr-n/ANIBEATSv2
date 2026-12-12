import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const RAIN_STREAK_COUNT = 260;
const BOKEH_LIGHT_COUNT = 54;
const GLASS_DROP_COUNT = 44;

interface BokehSeed {
  x: number;
  y: number;
  z: number;
  phase: number;
  speed: number;
  baseAlpha: number;
}

interface GlassDropSeed {
  x: number;
  y: number;
  z: number;
  slideSpeed: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSoftCircleTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, innerRgba);
    grad.addColorStop(0.38, midRgba);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function RainyWindowScene() {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const width = container.clientWidth || window.innerWidth || 1280;
    const height = container.clientHeight || window.innerHeight || 720;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color('#0B121A');
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2(0x0b121a, 0.036);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 5.2);
    camera.lookAt(0, 0.1, -12);

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. Distant out-of-focus skyline silhouettes in cool deep slate
    const buildingGeom = new THREE.BoxGeometry(1, 1, 1);
    const buildingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#0E1823'),
      transparent: true,
      opacity: 0.92,
    });
    disposables.push(buildingGeom, buildingMat);

    const buildingCount = 26;
    const skyline = new THREE.InstancedMesh(buildingGeom, buildingMat, buildingCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < buildingCount; i++) {
      const w = 1.6 + ((i * 37) % 19) * 0.14;
      const h = 4.5 + ((i * 53) % 23) * 0.48;
      const x = -22 + i * 1.75 + (((i * 17) % 7) - 3) * 0.18;
      const z = -22 - ((i * 29) % 11);
      dummy.position.set(x, -6.5 + h * 0.5, z);
      dummy.scale.set(w, h, 1.4);
      dummy.updateMatrix();
      skyline.setMatrixAt(i, dummy.matrix);
    }
    skyline.instanceMatrix.needsUpdate = true;
    skyline.computeBoundingSphere();
    scene.add(skyline);

    // 2. Soft out-of-focus distant city lights (cool blue-grey, muted teal, soft warm cream)
    const bokehTexture = createSoftCircleTexture(
      'rgba(255, 255, 255, 0.85)',
      'rgba(215, 232, 240, 0.24)'
    );
    disposables.push(bokehTexture);

    const bokehPositions = new Float32Array(BOKEH_LIGHT_COUNT * 3);
    const bokehColors = new Float32Array(BOKEH_LIGHT_COUNT * 3);
    const bokehSeeds: BokehSeed[] = [];
    const palette = [
      new THREE.Color('#6D9FA8'), // muted teal
      new THREE.Color('#6F8CA6'), // soft slate blue
      new THREE.Color('#C8CFD4'), // quiet misty cream
      new THREE.Color('#4B7785'), // deep cool teal
    ];

    for (let i = 0; i < BOKEH_LIGHT_COUNT; i++) {
      const x = (Math.random() - 0.5) * 34;
      const y = -5.2 + Math.random() * 9.5;
      const z = -17 - Math.random() * 14;
      bokehPositions[i * 3] = x;
      bokehPositions[i * 3 + 1] = y;
      bokehPositions[i * 3 + 2] = z;

      const c = palette[i % palette.length];
      const dim = 0.42 + Math.random() * 0.36;
      bokehColors[i * 3] = c.r * dim;
      bokehColors[i * 3 + 1] = c.g * dim;
      bokehColors[i * 3 + 2] = c.b * dim;

      bokehSeeds.push({
        x,
        y,
        z,
        phase: Math.random() * Math.PI * 2,
        speed: 0.14 + Math.random() * 0.18,
        baseAlpha: dim,
      });
    }

    const bokehGeom = new THREE.BufferGeometry();
    bokehGeom.setAttribute('position', new THREE.BufferAttribute(bokehPositions, 3));
    bokehGeom.setAttribute('color', new THREE.BufferAttribute(bokehColors, 3));
    const bokehMat = new THREE.PointsMaterial({
      size: 2.35,
      map: bokehTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    disposables.push(bokehGeom, bokehMat);

    const bokehPoints = new THREE.Points(bokehGeom, bokehMat);
    scene.add(bokehPoints);

    // 3. Gentle thin 3D rain streaks falling slowly across multiple depth planes
    const rainPositions = new Float32Array(RAIN_STREAK_COUNT * 6);
    const rainSpeeds = new Float32Array(RAIN_STREAK_COUNT);
    const rainLengths = new Float32Array(RAIN_STREAK_COUNT);
    const rainSeeds = new Float32Array(RAIN_STREAK_COUNT * 3); // x, y, z

    for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
      const x = (Math.random() - 0.5) * 26;
      const y = (Math.random() - 0.5) * 16;
      const z = -1.5 - Math.random() * 14; // Behind glass plane, layered in 3D depth
      const depthNorm = 1 - Math.min(1, Math.abs(z) / 16);
      const len = 0.28 + depthNorm * 0.34;
      const spd = 2.6 + depthNorm * 2.4;

      rainSeeds[i * 3] = x;
      rainSeeds[i * 3 + 1] = y;
      rainSeeds[i * 3 + 2] = z;
      rainSpeeds[i] = spd;
      rainLengths[i] = len;

      const slant = -0.055 * len;
      rainPositions[i * 6] = x;
      rainPositions[i * 6 + 1] = y;
      rainPositions[i * 6 + 2] = z;
      rainPositions[i * 6 + 3] = x + slant;
      rainPositions[i * 6 + 4] = y + len;
      rainPositions[i * 6 + 5] = z;
    }

    const rainGeom = new THREE.BufferGeometry();
    const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
    rainPosAttr.setUsage(THREE.DynamicDrawUsage);
    rainGeom.setAttribute('position', rainPosAttr);
    const rainMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#8CB1C7'),
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    disposables.push(rainGeom, rainMat);

    const rainLines = new THREE.LineSegments(rainGeom, rainMat);
    rainLines.frustumCulled = false;
    scene.add(rainLines);

    // 4. Subtle window glass mist & soft rain beads sliding down the window pane
    const dropTexture = createSoftCircleTexture(
      'rgba(210, 228, 240, 0.72)',
      'rgba(130, 165, 190, 0.2)'
    );
    disposables.push(dropTexture);

    const dropPositions = new Float32Array(GLASS_DROP_COUNT * 3);
    const dropSeeds: GlassDropSeed[] = [];
    for (let i = 0; i < GLASS_DROP_COUNT; i++) {
      const x = (Math.random() - 0.5) * 11;
      const y = (Math.random() - 0.5) * 6.5;
      const z = 1.65;
      dropPositions[i * 3] = x;
      dropPositions[i * 3 + 1] = y;
      dropPositions[i * 3 + 2] = z;
      dropSeeds.push({
        x,
        y,
        z,
        slideSpeed: 0.04 + Math.random() * 0.09,
      });
    }

    const dropGeom = new THREE.BufferGeometry();
    const dropPosAttr = new THREE.BufferAttribute(dropPositions, 3);
    dropPosAttr.setUsage(THREE.DynamicDrawUsage);
    dropGeom.setAttribute('position', dropPosAttr);
    const dropMat = new THREE.PointsMaterial({
      size: 0.14,
      map: dropTexture,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      sizeAttenuation: true,
    });
    disposables.push(dropGeom, dropMat);

    const glassDrops = new THREE.Points(dropGeom, dropMat);
    scene.add(glassDrops);

    // Subtle window mullion framing so it feels like looking out a rainy night window
    const frameMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#090F16'),
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    const centerBarGeom = new THREE.BoxGeometry(0.08, 7.6, 0.05);
    const sillBarGeom = new THREE.BoxGeometry(14, 0.16, 0.08);
    disposables.push(frameMat, centerBarGeom, sillBarGeom);

    const centerMullion = new THREE.Mesh(centerBarGeom, frameMat);
    centerMullion.position.set(0, 0, 1.55);
    const windowSill = new THREE.Mesh(sillBarGeom, frameMat);
    windowSill.position.set(0, -2.25, 1.55);
    scene.add(centerMullion, windowSill);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const handleResize = () => {
      if (disposed || !container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };

    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => handleResize())
        : null;
    resizeObserver?.observe(container);

    function afterDraw(cb: () => void) {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } catch {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function updateScene(delta: number, elapsed: number) {
      // Gentle slow camera breathing
      camera.position.x = Math.sin(elapsed * 0.14) * 0.16;
      camera.position.y = 0.4 + Math.cos(elapsed * 0.1) * 0.08;
      camera.lookAt(0, 0.1, -12);

      // Update slow falling 3D rain streaks
      const posArray = rainPosAttr.array as Float32Array;
      for (let i = 0; i < RAIN_STREAK_COUNT; i++) {
        let x = rainSeeds[i * 3] - delta * 0.22;
        let y = rainSeeds[i * 3 + 1] - rainSpeeds[i] * delta;
        const z = rainSeeds[i * 3 + 2];

        if (y < -8.5) {
          y = 8.5 + Math.random() * 2;
          x = (Math.random() - 0.5) * 26;
        }
        if (x < -13.5) x = 13.5;

        rainSeeds[i * 3] = x;
        rainSeeds[i * 3 + 1] = y;

        const len = rainLengths[i];
        const slant = -0.055 * len;
        posArray[i * 6] = x;
        posArray[i * 6 + 1] = y;
        posArray[i * 6 + 2] = z;
        posArray[i * 6 + 3] = x + slant;
        posArray[i * 6 + 4] = y + len;
        posArray[i * 6 + 5] = z;
      }
      rainPosAttr.needsUpdate = true;

      // Update slow sliding raindrops on window pane
      const dropArr = dropPosAttr.array as Float32Array;
      for (let i = 0; i < GLASS_DROP_COUNT; i++) {
        const seed = dropSeeds[i];
        seed.y -= seed.slideSpeed * delta;
        if (seed.y < -3.4) {
          seed.y = 3.4;
          seed.x = (Math.random() - 0.5) * 11;
        }
        dropArr[i * 3] = seed.x;
        dropArr[i * 3 + 1] = seed.y;
      }
      dropPosAttr.needsUpdate = true;

      // Very subtle soft drift on bokeh city lights (no flashing)
      const bColorAttr = bokehGeom.attributes.color as THREE.BufferAttribute;
      const bColorArr = bColorAttr.array as Float32Array;
      for (let i = 0; i < BOKEH_LIGHT_COUNT; i++) {
        const seed = bokehSeeds[i];
        const c = palette[i % palette.length];
        const calmBreath = seed.baseAlpha * (0.9 + 0.1 * Math.sin(elapsed * seed.speed + seed.phase));
        bColorArr[i * 3] = c.r * calmBreath;
        bColorArr[i * 3 + 1] = c.g * calmBreath;
        bColorArr[i * 3 + 2] = c.b * calmBreath;
      }
      bColorAttr.needsUpdate = true;
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(0.08, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      updateScene(delta, elapsed);
      renderer.render(scene, camera);

      if (prefersReducedMotion) return;

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    if (prefersReducedMotion) {
      renderer.render(scene, camera);
    } else if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();

      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#0B121A]"
    />
  );
}
