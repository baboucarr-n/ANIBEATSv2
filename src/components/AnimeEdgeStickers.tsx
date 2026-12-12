import { useEffect, useMemo, useRef, useState } from 'react';

interface AnimeEdgeStickersProps {
  sheetUrl?: string;
  paused?: boolean;
}

interface ExtractedSticker {
  id: number;
  src: string;
}

type EdgeSide = 'left' | 'right' | 'bottom';
type PeekPhase = 'hidden' | 'shyPeek' | 'watching';

interface EdgeSlotConfig {
  id: string;
  side: EdgeSide;
  posStyle: {
    top?: string;
    bottom?: string;
    left?: string;
    right?: string;
  };
  baseTiltDeg: number;
  sizeClass: string;
  bobDurationSec: number;
  bobDelaySec: number;
  initialPhase: PeekPhase;
}

const EDGE_SLOTS: EdgeSlotConfig[] = [
  // Left viewport edge watchers
  {
    id: 'l-upper',
    side: 'left',
    posStyle: { top: '20%', left: '-6px' },
    baseTiltDeg: 14,
    sizeClass: 'w-14 h-14 sm:w-[68px] sm:h-[68px] lg:w-[82px] lg:h-[82px]',
    bobDurationSec: 3.4,
    bobDelaySec: 0,
    initialPhase: 'watching',
  },
  {
    id: 'l-mid',
    side: 'left',
    posStyle: { top: '48%', left: '-6px' },
    baseTiltDeg: 11,
    sizeClass: 'w-14 h-14 sm:w-16 sm:h-16 lg:w-[78px] lg:h-[78px]',
    bobDurationSec: 3.8,
    bobDelaySec: 0.7,
    initialPhase: 'hidden',
  },
  {
    id: 'l-lower',
    side: 'left',
    posStyle: { top: '76%', left: '-6px' },
    baseTiltDeg: 16,
    sizeClass: 'w-14 h-14 sm:w-[68px] sm:h-[68px] lg:w-[82px] lg:h-[82px]',
    bobDurationSec: 3.2,
    bobDelaySec: 1.3,
    initialPhase: 'shyPeek',
  },

  // Right viewport edge watchers
  {
    id: 'r-upper',
    side: 'right',
    posStyle: { top: '17%', right: '-6px' },
    baseTiltDeg: -14,
    sizeClass: 'w-14 h-14 sm:w-[68px] sm:h-[68px] lg:w-[82px] lg:h-[82px]',
    bobDurationSec: 3.6,
    bobDelaySec: 0.4,
    initialPhase: 'hidden',
  },
  {
    id: 'r-mid',
    side: 'right',
    posStyle: { top: '45%', right: '-6px' },
    baseTiltDeg: -12,
    sizeClass: 'w-14 h-14 sm:w-[70px] sm:h-[70px] lg:w-[84px] lg:h-[84px]',
    bobDurationSec: 3.5,
    bobDelaySec: 1.1,
    initialPhase: 'watching',
  },
  {
    id: 'r-lower',
    side: 'right',
    posStyle: { top: '73%', right: '-6px' },
    baseTiltDeg: -16,
    sizeClass: 'w-14 h-14 sm:w-16 sm:h-16 lg:w-[78px] lg:h-[78px]',
    bobDurationSec: 3.9,
    bobDelaySec: 0.9,
    initialPhase: 'hidden',
  },

  // Bottom corner watchers peeking up
  {
    id: 'b-left',
    side: 'bottom',
    posStyle: { bottom: '-6px', left: '4%' },
    baseTiltDeg: 7,
    sizeClass: 'w-14 h-14 sm:w-16 sm:h-16 lg:w-[76px] lg:h-[76px]',
    bobDurationSec: 3.7,
    bobDelaySec: 0.5,
    initialPhase: 'hidden',
  },
  {
    id: 'b-right',
    side: 'bottom',
    posStyle: { bottom: '-6px', right: '4%' },
    baseTiltDeg: -8,
    sizeClass: 'w-14 h-14 sm:w-16 sm:h-16 lg:w-[76px] lg:h-[76px]',
    bobDurationSec: 3.5,
    bobDelaySec: 1.6,
    initialPhase: 'hidden',
  },
];

function findMinimumInkGutters(
  counts: Uint32Array,
  totalSize: number,
  segments: number
): number[] {
  const cuts: number[] = [0];
  const cellSize = totalSize / segments;

  for (let i = 1; i < segments; i++) {
    const center = Math.round(i * cellSize);
    const radius = Math.max(8, Math.round(cellSize * 0.22));
    const start = Math.max(1, center - radius);
    const end = Math.min(totalSize - 2, center + radius);

    let bestPos = center;
    let bestVal = counts[center];
    for (let p = start; p <= end; p++) {
      if (counts[p] < bestVal) {
        bestVal = counts[p];
        bestPos = p;
      }
    }
    cuts.push(bestPos);
  }

  cuts.push(totalSize);
  return cuts;
}

function extractDieCutStickers(img: HTMLImageElement): ExtractedSticker[] {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) return [];

  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(120, Math.round(srcW * scale));
  const h = Math.max(120, Math.round(srcH * scale));

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = w;
  sheetCanvas.height = h;
  const sCtx = sheetCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) return [];

  sCtx.fillStyle = '#FFFFFF';
  sCtx.fillRect(0, 0, w, h);
  sCtx.drawImage(img, 0, 0, w, h);

  const sheetData = sCtx.getImageData(0, 0, w, h).data;
  const rowInk = new Uint32Array(h);
  const colInk = new Uint32Array(w);

  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const idx = rowOff + x * 4;
      if (
        sheetData[idx] < 245 ||
        sheetData[idx + 1] < 245 ||
        sheetData[idx + 2] < 245
      ) {
        rowInk[y]++;
        colInk[x]++;
      }
    }
  }

  const COLS = 8;
  const ROWS = 7;
  const xCuts = findMinimumInkGutters(colInk, w, COLS);
  const yCuts = findMinimumInkGutters(rowInk, h, ROWS);

  const cellCanvas = document.createElement('canvas');
  const cellCtx = cellCanvas.getContext('2d', { willReadFrequently: true });
  if (!cellCtx) return [];

  const stickers: ExtractedSticker[] = [];
  let idCounter = 0;

  for (let r = 0; r < ROWS; r++) {
    const cy0 = yCuts[r];
    const cy1 = yCuts[r + 1];

    for (let c = 0; c < COLS; c++) {
      const cx0 = xCuts[c];
      const cx1 = xCuts[c + 1];

      let minX = cx1;
      let maxX = cx0;
      let minY = cy1;
      let maxY = cy0;

      for (let y = cy0; y < cy1; y++) {
        const rowOff = y * w * 4;
        for (let x = cx0; x < cx1; x++) {
          const idx = rowOff + x * 4;
          if (
            sheetData[idx] < 245 ||
            sheetData[idx + 1] < 245 ||
            sheetData[idx + 2] < 245
          ) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX <= minX || maxY <= minY) continue;

      const pad = 7;
      const sx = Math.max(cx0, minX - pad);
      const sy = Math.max(cy0, minY - pad);
      const ex = Math.min(cx1, maxX + pad + 1);
      const ey = Math.min(cy1, maxY + pad + 1);
      const cw = ex - sx;
      const ch = ey - sy;
      if (cw < 16 || ch < 16) continue;

      cellCanvas.width = cw;
      cellCanvas.height = ch;
      cellCtx.clearRect(0, 0, cw, ch);
      cellCtx.drawImage(sheetCanvas, sx, sy, cw, ch, 0, 0, cw, ch);

      const cellImg = cellCtx.getImageData(0, 0, cw, ch);
      const d = cellImg.data;
      const visited = new Uint8Array(cw * ch);
      const queue = new Int32Array(cw * ch);
      let head = 0;
      let tail = 0;

      const pushIfWhiteBg = (x: number, y: number) => {
        const p = y * cw + x;
        if (visited[p]) return;
        const off = p * 4;
        if (d[off] > 246 && d[off + 1] > 246 && d[off + 2] > 246) {
          visited[p] = 1;
          queue[tail++] = p;
        }
      };

      for (let x = 0; x < cw; x++) {
        pushIfWhiteBg(x, 0);
        pushIfWhiteBg(x, ch - 1);
      }
      for (let y = 0; y < ch; y++) {
        pushIfWhiteBg(0, y);
        pushIfWhiteBg(cw - 1, y);
      }

      while (head < tail) {
        const p = queue[head++];
        d[p * 4 + 3] = 0;

        const px = p % cw;
        const py = (p - px) / cw;

        if (px > 0) pushIfWhiteBg(px - 1, py);
        if (px < cw - 1) pushIfWhiteBg(px + 1, py);
        if (py > 0) pushIfWhiteBg(px, py - 1);
        if (py < ch - 1) pushIfWhiteBg(px, py + 1);
      }

      for (let p = 0; p < cw * ch; p++) {
        if (visited[p]) continue;
        const off = p * 4;
        const lum = (d[off] + d[off + 1] + d[off + 2]) / 3;
        if (lum > 242) {
          const px = p % cw;
          const py = (p - px) / cw;
          const touchesCleared =
            (px > 0 && visited[p - 1]) ||
            (px < cw - 1 && visited[p + 1]) ||
            (py > 0 && visited[p - cw]) ||
            (py < ch - 1 && visited[p + cw]);
          if (touchesCleared) {
            d[off + 3] = Math.max(
              0,
              Math.min(255, Math.round(((248 - lum) / 6) * 255))
            );
          }
        }
      }

      cellCtx.putImageData(cellImg, 0, 0);
      stickers.push({
        id: idCounter++,
        src: cellCanvas.toDataURL('image/png'),
      });
    }
  }

  return stickers;
}

interface SlotState {
  phase: PeekPhase;
  stickerIdx: number;
  nextChangeAt: number;
}

function pickUnusedStickerIdx(
  slots: SlotState[],
  totalStickers: number
): number {
  if (totalStickers <= 0) return 0;
  const used = new Set(slots.map((s) => s.stickerIdx));
  const pool: number[] = [];
  for (let i = 0; i < totalStickers; i++) {
    if (!used.has(i)) pool.push(i);
  }
  if (pool.length === 0) {
    return Math.floor(Math.random() * totalStickers);
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function AnimeEdgeStickers({
  sheetUrl = '/assets/aistudio/image_a82a5f6a.png',
  paused = false,
}: AnimeEdgeStickersProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const [stickers, setStickers] = useState<ExtractedSticker[]>([]);
  const [isVisible, setIsVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const [slotStates, setSlotStates] = useState<SlotState[]>(() => {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    return EDGE_SLOTS.map((slot, idx) => ({
      phase: slot.initialPhase,
      stickerIdx: (idx * 5 + 2) % 56,
      nextChangeAt: now + 700 + idx * 420,
    }));
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const extracted = extractDieCutStickers(img);
      if (extracted.length > 0) {
        const now = performance.now();
        setStickers(extracted);
        setSlotStates((prev) =>
          prev.map((s, idx) => ({
            ...s,
            stickerIdx: (idx * 7 + 3) % extracted.length,
            nextChangeAt: now + 600 + idx * 380,
          }))
        );
      }
    };
    img.src = sheetUrl;
    return () => {
      cancelled = true;
    };
  }, [sheetUrl]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        setIsVisible(entries.some((e) => e.isIntersecting));
      },
      { threshold: 0.01 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Subtle cursor height tilt so stickers feel like they lean & watch you browse
  useEffect(() => {
    if (paused || reducedMotion || !isVisible) return;
    const stickyEl = stickyRef.current;
    if (!stickyEl) return;

    const onPointerMove = (e: PointerEvent) => {
      const vh = window.innerHeight || 900;
      const ny = (e.clientY / vh) * 2 - 1;
      stickyEl.style.setProperty('--peek-look', ny.toFixed(3));
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [paused, reducedMotion, isVisible]);

  // Independent per-slot peek-a-boo state machine: hidden -> shy half-peek -> watching -> disappear
  useEffect(() => {
    if (paused || reducedMotion || !isVisible || stickers.length === 0) return;

    const tickScheduler = () => {
      const now = performance.now();
      setSlotStates((prev) => {
        let changed = false;
        let visibleCount = prev.filter((s) => s.phase !== 'hidden').length;
        const next = [...prev];

        for (let i = 0; i < next.length; i++) {
          const slot = next[i];
          if (now < slot.nextChangeAt) continue;

          if (slot.phase === 'hidden') {
            if (visibleCount < 4) {
              visibleCount++;
              next[i] = {
                phase: 'shyPeek',
                stickerIdx: pickUnusedStickerIdx(next, stickers.length),
                nextChangeAt: now + 520 + Math.random() * 420,
              };
              changed = true;
            } else {
              next[i] = {
                ...slot,
                nextChangeAt: now + 900 + Math.random() * 900,
              };
              changed = true;
            }
          } else if (slot.phase === 'shyPeek') {
            // Occasionally duck right back like a sneaky shy peek, usually commit to watching
            const shyAbort = visibleCount > 3 && Math.random() < 0.22;
            if (shyAbort) {
              visibleCount--;
              next[i] = {
                ...slot,
                phase: 'hidden',
                nextChangeAt: now + 1500 + Math.random() * 1800,
              };
            } else {
              next[i] = {
                ...slot,
                phase: 'watching',
                nextChangeAt: now + 2100 + Math.random() * 1900,
              };
            }
            changed = true;
          } else {
            // Watching -> duck away and disappear! Ensure at least 1 remains briefly before swapping
            visibleCount--;
            next[i] = {
              ...slot,
              phase: 'hidden',
              nextChangeAt: now + 1600 + Math.random() * 2400,
            };
            changed = true;
          }
        }

        return changed ? next : prev;
      });
    };

    const intervalId = window.setInterval(tickScheduler, 320);

    // Scrolling triggers curious watchers to peek out right away
    let lastScrollTrigger = 0;
    const onScroll = () => {
      const now = performance.now();
      if (now - lastScrollTrigger < 1200) return;
      lastScrollTrigger = now;

      setSlotStates((prev) => {
        const visibleCount = prev.filter((s) => s.phase !== 'hidden').length;
        if (visibleCount >= 4) return prev;
        const hiddenIndices: number[] = [];
        prev.forEach((s, idx) => {
          if (s.phase === 'hidden') hiddenIndices.push(idx);
        });
        if (hiddenIndices.length === 0) return prev;

        const chosen =
          hiddenIndices[Math.floor(Math.random() * hiddenIndices.length)];
        const next = [...prev];
        next[chosen] = {
          phase: 'shyPeek',
          stickerIdx: pickUnusedStickerIdx(next, stickers.length),
          nextChangeAt: now + 450 + Math.random() * 350,
        };
        return next;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('scroll', onScroll);
    };
  }, [paused, reducedMotion, isVisible, stickers]);

  const renderedSlots = useMemo(() => {
    if (stickers.length === 0) return null;

    return EDGE_SLOTS.map((slot, idx) => {
      const state = slotStates[idx];
      const sticker = stickers[state.stickerIdx % stickers.length];
      if (!sticker) return null;

      const effectivePhase: PeekPhase = reducedMotion
        ? slot.initialPhase === 'watching'
          ? 'watching'
          : 'hidden'
        : state.phase;

      let transformValue = '';
      let opacityValue = 0;

      if (slot.side === 'left') {
        if (effectivePhase === 'hidden') {
          transformValue = `translate3d(-118%, 0, 0) rotate(${slot.baseTiltDeg - 18}deg) scale(0.84)`;
          opacityValue = 0;
        } else if (effectivePhase === 'shyPeek') {
          transformValue = `translate3d(-52%, 0, 0) rotate(${slot.baseTiltDeg - 4}deg) scale(0.95)`;
          opacityValue = 0.94;
        } else {
          transformValue = `translate3d(-16%, 0, 0) rotate(calc(${slot.baseTiltDeg}deg + var(--peek-look, 0) * 5deg)) scale(1)`;
          opacityValue = 0.98;
        }
      } else if (slot.side === 'right') {
        if (effectivePhase === 'hidden') {
          transformValue = `translate3d(118%, 0, 0) rotate(${slot.baseTiltDeg + 18}deg) scale(0.84)`;
          opacityValue = 0;
        } else if (effectivePhase === 'shyPeek') {
          transformValue = `translate3d(52%, 0, 0) rotate(${slot.baseTiltDeg + 4}deg) scale(0.95)`;
          opacityValue = 0.94;
        } else {
          transformValue = `translate3d(16%, 0, 0) rotate(calc(${slot.baseTiltDeg}deg - var(--peek-look, 0) * 5deg)) scale(1)`;
          opacityValue = 0.98;
        }
      } else {
        if (effectivePhase === 'hidden') {
          transformValue = `translate3d(0, 118%, 0) rotate(${slot.baseTiltDeg}deg) scale(0.84)`;
          opacityValue = 0;
        } else if (effectivePhase === 'shyPeek') {
          transformValue = `translate3d(0, 50%, 0) rotate(${slot.baseTiltDeg}deg) scale(0.95)`;
          opacityValue = 0.94;
        } else {
          transformValue = `translate3d(0, 14%, 0) rotate(${slot.baseTiltDeg}deg) scale(1)`;
          opacityValue = 0.98;
        }
      }

      const isWatching = effectivePhase === 'watching';

      return (
        <div
          key={slot.id}
          style={{
            ...slot.posStyle,
            transform: transformValue,
            opacity: opacityValue,
            transitionTimingFunction:
              effectivePhase === 'hidden'
                ? 'cubic-bezier(0.4, 0, 1, 1)'
                : 'cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className={`absolute ${slot.sizeClass} transition-[transform,opacity] duration-500 will-change-transform`}
        >
          <div
            className="w-full h-full anime-sticker-bob"
            style={{
              animationDuration: `${slot.bobDurationSec}s`,
              animationDelay: `${slot.bobDelaySec}s`,
              animationPlayState:
                paused || reducedMotion || !isWatching ? 'paused' : 'running',
            }}
          >
            <img
              src={sticker.src}
              alt=""
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-contain select-none drop-shadow-[0_4px_10px_rgba(18,20,23,0.2)]"
            />
          </div>
        </div>
      );
    });
  }, [stickers, slotStates, paused, reducedMotion]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[5]"
    >
      <div
        ref={stickyRef}
        className="sticky top-0 h-screen w-full overflow-hidden"
      >
        {renderedSlots}
      </div>
    </div>
  );
}
