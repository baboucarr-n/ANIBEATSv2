import { useEffect, useRef, useState } from 'react';

interface CommunityRankingsMotionBgProps {
  imageUrl?: string;
  paused?: boolean;
}

interface DecomposedScene {
  width: number;
  height: number;
  bgCanvas: HTMLCanvasElement;
  boyCanvas: HTMLCanvasElement;
  cloudPatchCanvas: HTMLCanvasElement;
  boyCenterX: number;
  boyCenterY: number;
}

function isSkyOrCloudPixel(r: number, g: number, b: number): boolean {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const isTealSky = lum >= 0.42 && r <= 170 && b >= r - 12 && r - b < 18;
  const isCreamCloud = lum >= 0.72 && r - b < 118;
  return isTealSky || isCreamCloud;
}

function decomposeArtwork(img: HTMLImageElement): DecomposedScene | null {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) return null;

  const w = Math.min(1360, srcW);
  const h = Math.max(120, Math.round((srcH / srcW) * w));

  const origCanvas = document.createElement('canvas');
  origCanvas.width = w;
  origCanvas.height = h;
  const oCtx = origCanvas.getContext('2d', { willReadFrequently: true });
  if (!oCtx) return null;

  // Keep original painted colors vivid and sharp with zero milky wash
  oCtx.filter = 'saturate(1.1) contrast(1.04)';
  oCtx.drawImage(img, 0, 0, w, h);
  oCtx.filter = 'none';

  const origImg = oCtx.getImageData(0, 0, w, h);
  const src = origImg.data;

  const bx0 = Math.floor(w * 0.39);
  const bx1 = Math.min(w - 1, Math.ceil(w * 0.985));
  const by0 = Math.floor(h * 0.02);
  const by1 = Math.min(h - 1, Math.ceil(h * 0.965));
  const bw = bx1 - bx0 + 1;
  const bh = by1 - by0 + 1;

  const outside = new Uint8Array(bw * bh);
  const queue = new Int32Array(bw * bh);
  let head = 0;
  let tail = 0;

  const tryPush = (lx: number, ly: number) => {
    const idx = ly * bw + lx;
    if (outside[idx]) return;
    const gx = bx0 + lx;
    const gy = by0 + ly;
    const p = (gy * w + gx) * 4;
    if (isSkyOrCloudPixel(src[p], src[p + 1], src[p + 2])) {
      outside[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let lx = 0; lx < bw; lx++) {
    tryPush(lx, 0);
    tryPush(lx, bh - 1);
  }
  for (let ly = 0; ly < bh; ly++) {
    tryPush(0, ly);
    tryPush(bw - 1, ly);
  }

  while (head < tail) {
    const cur = queue[head++];
    const lx = cur % bw;
    const ly = (cur - lx) / bw;
    if (lx > 0) tryPush(lx - 1, ly);
    if (lx < bw - 1) tryPush(lx + 1, ly);
    if (ly > 0) tryPush(lx, ly - 1);
    if (ly < bh - 1) tryPush(lx, ly + 1);
  }

  const boyCanvas = document.createElement('canvas');
  boyCanvas.width = w;
  boyCanvas.height = h;
  const boyCtx = boyCanvas.getContext('2d');
  if (!boyCtx) return null;

  const boyImg = boyCtx.createImageData(w, h);
  const bData = boyImg.data;
  const boyMaskFull = new Uint8Array(w * h);

  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (let ly = 0; ly < bh; ly++) {
    const gy = by0 + ly;
    for (let lx = 0; lx < bw; lx++) {
      const idx = ly * bw + lx;
      if (outside[idx]) continue;

      const gx = bx0 + lx;
      const gIdx = gy * w + gx;
      const p = gIdx * 4;
      boyMaskFull[gIdx] = 1;

      const touchesOutside =
        (lx > 0 && outside[idx - 1]) ||
        (lx < bw - 1 && outside[idx + 1]) ||
        (ly > 0 && outside[idx - bw]) ||
        (ly < bh - 1 && outside[idx + bw]);

      bData[p] = src[p];
      bData[p + 1] = src[p + 1];
      bData[p + 2] = src[p + 2];
      bData[p + 3] = touchesOutside ? 190 : 255;

      sumX += gx;
      sumY += gy;
      count++;
    }
  }
  boyCtx.putImageData(boyImg, 0, 0);

  // Cleanly inpainted sky & cloud background canvas behind the boy
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = w;
  bgCanvas.height = h;
  const bgCtx = bgCanvas.getContext('2d');
  if (!bgCtx) return null;

  const bgImg = bgCtx.createImageData(w, h);
  const bgData = bgImg.data;
  bgData.set(src);

  for (let gy = by0; gy <= by1; gy++) {
    let minGx = -1;
    let maxGx = -1;
    for (let gx = bx0; gx <= bx1; gx++) {
      if (boyMaskFull[gy * w + gx]) {
        if (minGx === -1) minGx = gx;
        maxGx = gx;
      }
    }
    if (minGx === -1) continue;

    let spanStart = -1;
    for (let gx = minGx; gx <= maxGx + 1; gx++) {
      const inside = gx <= maxGx && boyMaskFull[gy * w + gx] === 1;
      if (inside && spanStart === -1) {
        spanStart = gx;
      } else if (!inside && spanStart !== -1) {
        const spanEnd = gx - 1;
        const leftSampleX = Math.max(0, spanStart - 6);
        const rightSampleX = Math.min(w - 1, spanEnd + 6);
        const lp = (gy * w + leftSampleX) * 4;
        const rp = (gy * w + rightSampleX) * 4;
        const spanLen = Math.max(1, spanEnd - spanStart + 1);

        for (let fx = Math.max(0, spanStart - 2); fx <= Math.min(w - 1, spanEnd + 2); fx++) {
          const t = Math.max(0, Math.min(1, (fx - spanStart) / spanLen));
          const fp = (gy * w + fx) * 4;
          bgData[fp] = Math.round(src[lp] * (1 - t) + src[rp] * t);
          bgData[fp + 1] = Math.round(src[lp + 1] * (1 - t) + src[rp + 1] * t);
          bgData[fp + 2] = Math.round(src[lp + 2] * (1 - t) + src[rp + 2] * t);
          bgData[fp + 3] = 255;
        }
        spanStart = -1;
      }
    }
  }
  bgCtx.putImageData(bgImg, 0, 0);

  // Extract genuine painted cloud cluster from lower-left cloud ridge (no milky synthetic wash)
  const cx0 = Math.floor(w * 0.04);
  const cy0 = Math.floor(h * 0.62);
  const cw = Math.max(80, Math.floor(w * 0.38));
  const ch = Math.max(60, Math.floor(h * 0.34));

  const cloudPatchCanvas = document.createElement('canvas');
  cloudPatchCanvas.width = cw;
  cloudPatchCanvas.height = ch;
  const cpCtx = cloudPatchCanvas.getContext('2d');
  if (cpCtx) {
    const patchData = cpCtx.createImageData(cw, ch);
    const pd = patchData.data;
    for (let y = 0; y < ch; y++) {
      const gy = cy0 + y;
      // Soft edge fade horizontally & top-to-bottom so cloud tile seams never show
      const edgeX = Math.sin((y / ch) * Math.PI);
      for (let x = 0; x < cw; x++) {
        const gx = cx0 + x;
        const p = (gy * w + gx) * 4;
        const r = src[p];
        const g = src[p + 1];
        const b = src[p + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

        // Only lift bright painted golden clouds, keep teal sky alpha = 0
        const cloudWeight = Math.max(0, Math.min(1, (lum - 0.68) / 0.14));
        const hFade = Math.sin((x / cw) * Math.PI);
        const alpha = Math.round(cloudWeight * hFade * edgeX * 230);

        const dp = (y * cw + x) * 4;
        pd[dp] = r;
        pd[dp + 1] = g;
        pd[dp + 2] = b;
        pd[dp + 3] = alpha;
      }
    }
    cpCtx.putImageData(patchData, 0, 0);
  }

  return {
    width: w,
    height: h,
    bgCanvas,
    boyCanvas,
    cloudPatchCanvas,
    boyCenterX: count > 0 ? sumX / count : w * 0.69,
    boyCenterY: count > 0 ? sumY / count : h * 0.48,
  };
}

interface SkyMote {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

function createSkyMotes(count: number): SkyMote[] {
  let seed = 3191;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  return Array.from({ length: count }, () => ({
    x: rand(),
    y: rand(),
    len: 12 + rand() * 24,
    speed: 0.024 + rand() * 0.04,
    alpha: 0.16 + rand() * 0.24,
  }));
}

export function CommunityRankingsMotionBg({
  imageUrl = '/assets/aistudio/image_84dd5e0e.png',
  paused = false,
}: CommunityRankingsMotionBgProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(paused);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const containerEl = containerRef.current;
    const canvasEl = canvasRef.current;
    if (!containerEl || !canvasEl) return;

    const ctx = canvasEl.getContext('2d');
    if (!ctx) {
      setFallbackMode(true);
      return;
    }

    const mqReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let sceneData: DecomposedScene | null = null;
    const motes = createSkyMotes(18);

    let viewW = Math.max(1, containerEl.clientWidth);
    let viewH = Math.max(1, containerEl.clientHeight);
    const updateSize = () => {
      viewW = Math.max(1, containerEl.clientWidth);
      viewH = Math.max(1, containerEl.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasEl.width = Math.round(viewW * dpr);
      canvasEl.height = Math.round(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            updateSize();
            renderFrame(elapsed);
          })
        : null;
    resizeObserver?.observe(containerEl);

    let isInViewport = true;
    let isTabVisible =
      typeof document === 'undefined' || document.visibilityState === 'visible';
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries.some((e) => e.isIntersecting);
            },
            { threshold: 0.02 }
          )
        : null;
    io?.observe(containerEl);

    const onVisibilityChange = () => {
      isTabVisible = document.visibilityState === 'visible';
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    let disposed = false;
    let elapsed = 0;

    const renderFrame = (t: number) => {
      if (!sceneData) return;

      const {
        width: iw,
        height: ih,
        bgCanvas,
        boyCanvas,
        cloudPatchCanvas,
        boyCenterX,
        boyCenterY,
      } = sceneData;

      // Full-width cover scale keeping Kid Goku cleanly framed on the right open sky
      const baseScale = Math.max(viewW / iw, viewH / ih) * 1.04;
      const drawW = iw * baseScale;
      const drawH = ih * baseScale;
      const baseX = viewW - drawW * 0.985;
      const baseY = (viewH - drawH) * 0.24;

      ctx.clearRect(0, 0, viewW, viewH);

      // 1. Crisp sky + original painted clouds (zero white/milky wash)
      const bgDriftX = Math.sin(t * 0.16) * 8;
      const bgDriftY = Math.cos(t * 0.13) * 4;
      ctx.drawImage(bgCanvas, baseX + bgDriftX, baseY + bgDriftY, drawW, drawH);

      // 2. Crisp painted cloud puffs drifting slowly behind boy near cloud ridge
      const patchW = cloudPatchCanvas.width * baseScale * 1.15;
      const patchH = cloudPatchCanvas.height * baseScale * 1.15;
      const strideFar = patchW * 0.82;
      const farOffset = ((t * 16) % strideFar) - strideFar;
      ctx.save();
      ctx.globalAlpha = 0.72;
      for (let x = farOffset; x < viewW + strideFar; x += strideFar) {
        ctx.drawImage(cloudPatchCanvas, x, viewH - patchH * 1.05, patchW, patchH);
      }
      ctx.restore();

      // 3. Kid Goku floating & flying slowly in open sky
      const flyX = Math.sin(t * 0.5) * 14 + Math.cos(t * 0.26) * 5;
      const flyY = Math.sin(t * 0.88) * 14 + Math.sin(t * 0.39) * 5;
      const flyTilt = Math.sin(t * 0.66) * 0.026;
      const flyScale = 1 + Math.sin(t * 0.74) * 0.012;

      const cx = baseX + boyCenterX * baseScale + flyX;
      const cy = baseY + boyCenterY * baseScale + flyY;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(flyTilt);
      ctx.scale(flyScale, flyScale);
      ctx.drawImage(
        boyCanvas,
        -boyCenterX * baseScale,
        -boyCenterY * baseScale,
        drawW,
        drawH
      );
      ctx.restore();

      // 4. Lower foreground painted cloud billows drifting slightly faster at bottom edge
      const strideNear = patchW * 0.92;
      const nearOffset = ((t * 28) % strideNear) - strideNear;
      ctx.save();
      ctx.globalAlpha = 0.78;
      for (let x = nearOffset; x < viewW + strideNear; x += strideNear) {
        ctx.drawImage(
          cloudPatchCanvas,
          x,
          viewH - patchH * 0.68,
          patchW * 1.08,
          patchH * 1.08
        );
      }
      ctx.restore();

      // 5. Subtle golden aerial wind streaks sliding diagonally across the sky
      ctx.save();
      ctx.lineCap = 'round';
      for (const m of motes) {
        const mx = ((m.x + t * m.speed) % 1.15 - 0.075) * viewW;
        const my = ((m.y - t * m.speed * 0.22 + 10) % 1.1 - 0.05) * viewH;
        ctx.strokeStyle = `rgba(255, 244, 206, ${m.alpha.toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + m.len, my - m.len * 0.22);
        ctx.stroke();
      }
      ctx.restore();
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (disposed) return;
      const decomposed = decomposeArtwork(img);
      if (!decomposed) {
        setFallbackMode(true);
        return;
      }
      sceneData = decomposed;
      renderFrame(elapsed);
    };
    img.onerror = () => {
      if (!disposed) setFallbackMode(true);
    };
    img.src = imageUrl;

    let rafId = 0;
    let prev = performance.now();

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;

      if (!mqReduced && !pausedRef.current && isInViewport && isTabVisible && sceneData) {
        elapsed += dt;
        renderFrame(elapsed);
      }
      rafId = requestAnimationFrame(tick);
    };

    if (!mqReduced) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [imageUrl]);

  if (fallbackMode) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        <img
          src={imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-right select-none"
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
