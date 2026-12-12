import { useEffect, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface AnimeChatVibe3DProps {
  containerRef: RefObject<HTMLDivElement | null>;
  burstKey: number;
  paused?: boolean;
}

interface PrismAssembly {
  root: THREE.Group;
  core: THREE.Mesh;
  innerRing: THREE.Mesh;
  outerRing: THREE.Mesh;
  satellites: THREE.Group;
  cage: THREE.LineSegments;
  basePos: THREE.Vector3;
  phase: number;
  speedMul: number;
}

interface RibbonAssembly {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
}

interface PetalParticle {
  baseX: number;
  baseY: number;
  baseZ: number;
  speedY: number;
  driftAmp: number;
  phase: number;
  spinSpeed: number;
  scale: number;
}

// Pre-allocated math helpers — zero GC inside animation loop
const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();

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

function createSpiritPrism(
  accentHex: number,
  secondaryHex: number,
  scale: number,
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] }
): PrismAssembly {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  // 1. Faceted inner iridescent crystal core
  const coreGeo = new THREE.OctahedronGeometry(0.54, 0);
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.42,
    roughness: 0.14,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    iridescence: 1.0,
    iridescenceIOR: 1.5,
    flatShading: true,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  root.add(core);
  disposables.geometries.push(coreGeo);
  disposables.materials.push(coreMat);

  // 2. Crisp glowing wireframe shell surrounding the core (anime cyber-spirit geometry)
  const cageBaseGeo = new THREE.OctahedronGeometry(0.68, 0);
  const cageGeo = new THREE.EdgesGeometry(cageBaseGeo, 1);
  cageBaseGeo.dispose();
  const cageMat = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
  });
  const cage = new THREE.LineSegments(cageGeo, cageMat);
  root.add(cage);
  disposables.geometries.push(cageGeo);
  disposables.materials.push(cageMat);

  // 3. Inner metallic gyroscope ring
  const innerRingGeo = new THREE.TorusGeometry(0.84, 0.032, 14, 56);
  const innerRingMat = new THREE.MeshStandardMaterial({
    color: secondaryHex,
    emissive: secondaryHex,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.9,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.rotation.x = Math.PI * 0.35;
  root.add(innerRing);
  disposables.geometries.push(innerRingGeo);
  disposables.materials.push(innerRingMat);

  // 4. Outer celestial halo ring (contrasting roughness >= 0.25 difference via clearcoat & hue)
  const outerRingGeo = new THREE.TorusGeometry(1.12, 0.022, 12, 64);
  const outerRingMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.28,
    roughness: 0.48,
    metalness: 0.65,
    clearcoat: 0.8,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.rotation.y = Math.PI * 0.28;
  outerRing.rotation.x = -Math.PI * 0.22;
  root.add(outerRing);
  disposables.geometries.push(outerRingGeo);
  disposables.materials.push(outerRingMat);

  // 5. Four orbiting diamond shard satellites around the prism equator
  const satellites = new THREE.Group();
  const shardGeo = new THREE.OctahedronGeometry(0.11, 0);
  shardGeo.scale(0.65, 1.45, 0.65);
  const shardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: secondaryHex,
    emissiveIntensity: 0.65,
    roughness: 0.12,
    metalness: 0.85,
  });
  disposables.geometries.push(shardGeo);
  disposables.materials.push(shardMat);

  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.position.set(Math.cos(angle) * 1.12, 0, Math.sin(angle) * 1.12);
    shard.rotation.z = Math.PI * 0.15;
    satellites.add(shard);
  }
  root.add(satellites);

  return {
    root,
    core,
    innerRing,
    outerRing,
    satellites,
    cage,
    basePos: new THREE.Vector3(),
    phase: 0,
    speedMul: 1,
  };
}

export function AnimeChatVibe3D({
  containerRef,
  burstKey,
  paused = false,
}: AnimeChatVibe3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  const burstImpulseRef = useRef(0);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (burstKey > 0) {
      burstImpulseRef.current = 1.0;
    }
  }, [burstKey]);

  useEffect(() => {
    const mountEl = mountRef.current;
    const stageEl = containerRef.current;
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
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio IBL environment for vibrant metallic & crystal specular highlights
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const width = Math.max(1, mountEl.clientWidth);
    const height = Math.max(1, mountEl.clientHeight);
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(0, 0.2, 9.2);
    renderer.setSize(width, height, false);

    // Balanced warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(0x88f7ff, 0x162238, 1.1);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4d6, 2.2);
    keyLight.position.set(5.5, 6.5, 7.0);
    scene.add(keyLight);

    const sakuraLight = new THREE.PointLight(0xff3e8a, 14, 18, 1.6);
    sakuraLight.position.set(-4.5, 2.2, 4.0);
    scene.add(sakuraLight);

    const auroraLight = new THREE.PointLight(0x00f0ff, 14, 18, 1.6);
    auroraLight.position.set(4.8, -1.6, 4.2);
    scene.add(auroraLight);

    const disposables: {
      geometries: THREE.BufferGeometry[];
      materials: THREE.Material[];
    } = { geometries: [], materials: [] };

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // 1. Three composite multi-part Anime Spirit Prisms framing the open chat depth
    const prismSpecs = [
      {
        accent: 0xff3e8a, // Vibrant Sakura Magenta
        secondary: 0x00f0ff, // Electric Cyan
        scale: 0.92,
        pos: new THREE.Vector3(-4.1, 1.75, -0.6),
        phase: 0.2,
        speedMul: 1.0,
      },
      {
        accent: 0x00e5ff, // Neon Cyan
        secondary: 0xa8e84a, // Anime Lime
        scale: 1.05,
        pos: new THREE.Vector3(3.95, 1.35, -0.9),
        phase: 2.1,
        speedMul: 0.85,
      },
      {
        accent: 0xffb800, // Solar Gold
        secondary: 0xff3e8a, // Sakura Coral
        scale: 0.78,
        pos: new THREE.Vector3(0.45, -2.05, -0.4),
        phase: 4.0,
        speedMul: 1.18,
      },
    ];

    const prisms: PrismAssembly[] = prismSpecs.map((spec) => {
      const assembly = createSpiritPrism(
        spec.accent,
        spec.secondary,
        spec.scale,
        disposables
      );
      assembly.basePos.copy(spec.pos);
      assembly.root.position.copy(spec.pos);
      assembly.phase = spec.phase;
      assembly.speedMul = spec.speedMul;
      stageGroup.add(assembly.root);
      return assembly;
    });

    // 2. Sweeping 3D Kinetic Aurora Energy Ribbons (TubeGeometry along smooth 3D Catmull-Rom paths)
    const ribbonPaths = [
      {
        points: [
          new THREE.Vector3(-7.2, -2.3, -2.2),
          new THREE.Vector3(-3.2, 0.8, -1.5),
          new THREE.Vector3(0.4, -0.5, -1.8),
          new THREE.Vector3(3.9, 1.9, -1.3),
          new THREE.Vector3(7.4, 0.2, -2.0),
        ],
        color: 0x00f5d4,
        emissive: 0x00bbf9,
        radius: 0.042,
        phase: 0.4,
      },
      {
        points: [
          new THREE.Vector3(-7.0, 2.0, -2.4),
          new THREE.Vector3(-2.6, -1.1, -1.7),
          new THREE.Vector3(1.1, 1.2, -2.1),
          new THREE.Vector3(4.5, -1.4, -1.4),
          new THREE.Vector3(7.2, 1.4, -2.3),
        ],
        color: 0xff4d8d,
        emissive: 0xff2a85,
        radius: 0.036,
        phase: 2.3,
      },
    ];

    const ribbons: RibbonAssembly[] = ribbonPaths.map((cfg) => {
      const curve = new THREE.CatmullRomCurve3(cfg.points);
      const tubeGeo = new THREE.TubeGeometry(curve, 96, cfg.radius, 10, false);
      const tubeMat = new THREE.MeshPhysicalMaterial({
        color: cfg.color,
        emissive: cfg.emissive,
        emissiveIntensity: 0.52,
        roughness: 0.2,
        metalness: 0.35,
        clearcoat: 1.0,
        iridescence: 1.0,
        transparent: true,
        opacity: 0.86,
      });
      const mesh = new THREE.Mesh(tubeGeo, tubeMat);
      stageGroup.add(mesh);
      disposables.geometries.push(tubeGeo);
      disposables.materials.push(tubeMat);
      return {
        mesh,
        basePos: mesh.position.clone(),
        phase: cfg.phase,
      };
    });

    // 3. InstancedMesh: 96 vibrant rising diamond-petal anime stardust shards
    const PETAL_COUNT = 96;
    const petalGeo = new THREE.OctahedronGeometry(0.085, 0);
    petalGeo.scale(1.15, 0.35, 0.72);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.4,
      flatShading: true,
    });
    const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
    petalMesh.frustumCulled = false;

    const paletteHex = [
      0xff4d8d, // Sakura Pink
      0x00f0ff, // Electric Cyan
      0xa8e84a, // Anime Lime
      0xffd166, // Solar Gold
      0xb388ff, // Lavender Star
    ];
    const petals: PetalParticle[] = [];
    for (let i = 0; i < PETAL_COUNT; i++) {
      const bx = (Math.random() - 0.5) * 13.5;
      const by = (Math.random() - 0.5) * 6.8;
      const bz = -2.4 + Math.random() * 2.8;
      petals.push({
        baseX: bx,
        baseY: by,
        baseZ: bz,
        speedY: 0.25 + Math.random() * 0.48,
        driftAmp: 0.22 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        spinSpeed: 0.9 + Math.random() * 1.9,
        scale: 0.6 + Math.random() * 1.05,
      });

      _tempColor.setHex(paletteHex[i % paletteHex.length]);
      petalMesh.setColorAt(i, _tempColor);
      _dummy.position.set(bx, by, bz);
      _dummy.scale.setScalar(petals[i].scale);
      _dummy.updateMatrix();
      petalMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;
    petalMesh.instanceMatrix.needsUpdate = true;
    petalMesh.computeBoundingSphere();
    stageGroup.add(petalMesh);
    disposables.geometries.push(petalGeo);
    disposables.materials.push(petalMat);

    // Pre-warm shaders on real GPU only (avoid software GL hitch)
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Cursor parallax state
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const targetEl = stageEl ?? mountEl;
      const rect = targetEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pointerTarget.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerTarget.y = THREE.MathUtils.clamp(ny, -1, 1);
    };

    const handlePointerLeave = () => {
      pointerTarget.x = 0;
      pointerTarget.y = 0;
    };

    const pointerOwner = stageEl ?? mountEl;
    pointerOwner.addEventListener('pointermove', handlePointerMove, { passive: true });
    pointerOwner.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    // ResizeObserver keeps viewport crisp across layout shifts & breakpoints
    const handleResize = () => {
      const w = Math.max(1, mountEl.clientWidth);
      const h = Math.max(1, mountEl.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(handleResize)
        : null;
    resizeObserver?.observe(mountEl);

    // Visibility & offscreen pausing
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
    let disposed = false;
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

    const updateScene = (dt: number) => {
      elapsed += dt;

      // Decay message-send energy burst smoothly
      burstImpulseRef.current = THREE.MathUtils.damp(
        burstImpulseRef.current,
        0,
        2.4,
        dt
      );
      const burst = burstImpulseRef.current;

      // Damped cursor parallax
      pointerCurrent.x = THREE.MathUtils.damp(
        pointerCurrent.x,
        pointerTarget.x,
        5.5,
        dt
      );
      pointerCurrent.y = THREE.MathUtils.damp(
        pointerCurrent.y,
        pointerTarget.y,
        5.5,
        dt
      );

      camera.position.x = pointerCurrent.x * 0.65;
      camera.position.y = 0.2 - pointerCurrent.y * 0.42;
      camera.lookAt(0, 0, -0.6);

      // Animate composite Anime Spirit Prisms
      for (let i = 0; i < prisms.length; i++) {
        const p = prisms[i];
        const t = elapsed * p.speedMul + p.phase;
        const burstBoost = 1 + burst * 2.1;

        p.root.position.x = p.basePos.x + Math.sin(t * 0.55) * 0.22;
        p.root.position.y = p.basePos.y + Math.cos(t * 0.72) * 0.28;
        p.root.position.z = p.basePos.z + Math.sin(t * 0.4) * 0.2;

        p.core.rotation.y += dt * 0.75 * burstBoost;
        p.core.rotation.x += dt * 0.45 * burstBoost;
        p.cage.rotation.y -= dt * 0.5 * burstBoost;
        p.cage.rotation.z += dt * 0.28;

        p.innerRing.rotation.z += dt * 0.9 * burstBoost;
        p.innerRing.rotation.y += dt * 0.4;
        p.outerRing.rotation.x -= dt * 0.55 * burstBoost;
        p.outerRing.rotation.z -= dt * 0.35;

        p.satellites.rotation.y += dt * 1.15 * burstBoost;
        p.satellites.rotation.x = Math.sin(t * 0.6) * 0.35;

        const ringExpand = 1 + burst * 0.16;
        p.outerRing.scale.setScalar(ringExpand);
        p.satellites.scale.setScalar(ringExpand);
      }

      // Gently breathe kinetic energy ribbons
      for (let i = 0; i < ribbons.length; i++) {
        const r = ribbons[i];
        const t = elapsed + r.phase;
        r.mesh.position.y = r.basePos.y + Math.sin(t * 0.65) * 0.22;
        r.mesh.rotation.x = Math.sin(t * 0.35) * 0.08 + pointerCurrent.y * 0.06;
        r.mesh.rotation.y = Math.cos(t * 0.28) * 0.06 + pointerCurrent.x * 0.08;
      }

      // Animate rising instanced stardust petals
      const petalSpanY = 6.8;
      const halfSpanY = petalSpanY * 0.5;
      for (let i = 0; i < PETAL_COUNT; i++) {
        const pt = petals[i];
        const travel = (elapsed * pt.speedY * (1 + burst * 1.8) + pt.phase) % petalSpanY;
        const y = ((pt.baseY + halfSpanY + travel) % petalSpanY) - halfSpanY;
        const x = pt.baseX + Math.sin(elapsed * 0.85 + pt.phase) * pt.driftAmp;
        const z = pt.baseZ + Math.cos(elapsed * 0.7 + pt.phase) * 0.24;

        _dummy.position.set(x, y, z);
        _dummy.rotation.set(
          elapsed * pt.spinSpeed + pt.phase,
          elapsed * pt.spinSpeed * 0.7,
          pt.phase
        );
        _dummy.scale.setScalar(pt.scale * (1 + burst * 0.32));
        _dummy.updateMatrix();
        petalMesh.setMatrixAt(i, _dummy.matrix);
      }
      petalMesh.instanceMatrix.needsUpdate = true;

      // Subtle dynamic color pulse on side lights
      sakuraLight.intensity = 14 + Math.sin(elapsed * 1.8) * 2.5 + burst * 8;
      auroraLight.intensity = 14 + Math.cos(elapsed * 1.5) * 2.5 + burst * 8;
    };

    // Draw initial crisp frame immediately
    updateScene(0.016);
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
        updateScene(rawDt);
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

      pointerOwner.removeEventListener('pointermove', handlePointerMove);
      pointerOwner.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored
      );
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();

      disposables.geometries.forEach((g) => g.dispose());
      disposables.materials.forEach((m) => m.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    };
  }, [containerRef]);

  if (webglFailed) {
    return null;
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[1]"
    />
  );
}
