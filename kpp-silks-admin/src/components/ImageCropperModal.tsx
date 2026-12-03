'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

interface Point {
  x: number;
  y: number;
}

interface ImageCropperModalProps {
  file: File | null;
  defaultRatio?: string;
  onCancel: () => void;
  onComplete: (croppedFile: File) => void;
}

const CANVAS_W = 460;
const CANVAS_H = 580;

type DragTarget =
  | { kind: 'corner'; idx: number } // 0:TL, 1:TR, 2:BR, 3:BL
  | { kind: 'edge'; idxA: number; idxB: number; startMouse: Point; startA: Point; startB: Point }
  | { kind: 'move-quad'; startMouse: Point; startQuad: [Point, Point, Point, Point] }
  | { kind: 'pan-image'; startMouse: Point; startPan: Point }
  | null;

function dist(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

function pointToSegmentDist(p: Point, a: Point, b: Point) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return dist(p, a);
  const t = clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / lenSq, 0, 1);
  return dist(p, { x: a.x + t * vx, y: a.y + t * vy });
}

function pointInQuad(pt: Point, pts: [Point, Point, Point, Point]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const intersect = (yi > pt.y) !== (yj > pt.y) && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Closed-form planar homography from unit square [0,1]^2 -> quad [p0, p1, p2, p3]
 */
function solveUnitSquareHomography(p0: Point, p1: Point, p2: Point, p3: Point) {
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sy = p0.y - p1.y + p2.y - p3.y;

  if (Math.abs(sx) < 1e-6 && Math.abs(sy) < 1e-6) {
    return {
      a: p1.x - p0.x,
      b: p2.x - p1.x,
      c: p0.x,
      d: p1.y - p0.y,
      e: p2.y - p1.y,
      f: p0.y,
      g: 0,
      h: 0
    };
  }

  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-6) return null;

  const g = (sx * dy2 - sy * dx2) / det;
  const h = (dx1 * sy - dy1 * sx) / det;
  return {
    a: p1.x - p0.x + g * p1.x,
    b: p3.x - p0.x + h * p3.x,
    c: p0.x,
    d: p1.y - p0.y + g * p1.y,
    e: p3.y - p0.y + h * p3.y,
    f: p0.y,
    g,
    h
  };
}

export function ImageCropperModal({
  file,
  onCancel,
  onComplete
}: ImageCropperModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [tilt, setTilt] = useState(0);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [quad, setQuad] = useState<[Point, Point, Point, Point]>([
    { x: 40, y: 40 },
    { x: CANVAS_W - 40, y: 40 },
    { x: CANVAS_W - 40, y: CANVAS_H - 40 },
    { x: 40, y: CANVAS_H - 40 }
  ]);
  const [imgLoadedTick, setImgLoadedTick] = useState(0);
  const [cursor, setCursor] = useState('crosshair');
  const [applying, setApplying] = useState(false);

  const dragRef = useRef<DragTarget>(null);

  const getInitialQuadForImage = useCallback((img: HTMLImageElement): [Point, Point, Point, Point] => {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const baseScale = Math.min((CANVAS_W - 36) / iw, (CANVAS_H - 36) / ih);
    const drawW = iw * baseScale;
    const drawH = ih * baseScale;
    const left = (CANVAS_W - drawW) / 2;
    const top = (CANVAS_H - drawH) / 2;
    return [
      { x: left, y: top },
      { x: left + drawW, y: top },
      { x: left + drawW, y: top + drawH },
      { x: left, y: top + drawH }
    ];
  }, []);

  const resetAll = useCallback(() => {
    setZoom(1);
    setTilt(0);
    setBrightness(100);
    setContrast(100);
    setPan({ x: 0, y: 0 });
    if (imgRef.current) {
      setQuad(getInitialQuadForImage(imgRef.current));
    }
  }, [getInitialQuadForImage]);

  useEffect(() => {
    if (!file) {
      imgRef.current = null;
      return;
    }
    setZoom(1);
    setTilt(0);
    setBrightness(100);
    setContrast(100);
    setPan({ x: 0, y: 0 });

    const objectUrl = URL.createObjectURL(file);
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setQuad(getInitialQuadForImage(img));
      setImgLoadedTick((t) => t + 1);
    };
    img.src = objectUrl;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file, getInitialQuadForImage]);

  const drawTransformedImage = useCallback(
    (ctx: CanvasRenderingContext2D, scaleFactor = 1) => {
      const img = imgRef.current;
      if (!img) return;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const baseScale = Math.min((CANVAS_W - 36) / iw, (CANVAS_H - 36) / ih);

      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      ctx.translate((CANVAS_W / 2 + pan.x) * scaleFactor, (CANVAS_H / 2 + pan.y) * scaleFactor);
      ctx.rotate((tilt * Math.PI) / 180);
      ctx.scale(zoom * scaleFactor, zoom * scaleFactor);
      ctx.drawImage(img, (-iw * baseScale) / 2, (-ih * baseScale) / 2, iw * baseScale, ih * baseScale);
      ctx.restore();
    },
    [brightness, contrast, pan, tilt, zoom]
  );

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#0d0a09';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    drawTransformedImage(ctx, 1);

    // Darken outside quad
    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 6, 0.68)';
    ctx.beginPath();
    ctx.rect(0, 0, CANVAS_W, CANVAS_H);
    ctx.moveTo(quad[0].x, quad[0].y);
    ctx.lineTo(quad[3].x, quad[3].y);
    ctx.lineTo(quad[2].x, quad[2].y);
    ctx.lineTo(quad[1].x, quad[1].y);
    ctx.closePath();
    ctx.fill('evenodd');

    // Crop outline
    ctx.strokeStyle = '#e4c287';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(quad[0].x, quad[0].y);
    ctx.lineTo(quad[1].x, quad[1].y);
    ctx.lineTo(quad[2].x, quad[2].y);
    ctx.lineTo(quad[3].x, quad[3].y);
    ctx.closePath();
    ctx.stroke();

    // 3x3 guide grid along quad edges
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    for (const t of [1 / 3, 2 / 3]) {
      const topPt = lerp(quad[0], quad[1], t);
      const botPt = lerp(quad[3], quad[2], t);
      ctx.beginPath();
      ctx.moveTo(topPt.x, topPt.y);
      ctx.lineTo(botPt.x, botPt.y);
      ctx.stroke();

      const leftPt = lerp(quad[0], quad[3], t);
      const rightPt = lerp(quad[1], quad[2], t);
      ctx.beginPath();
      ctx.moveTo(leftPt.x, leftPt.y);
      ctx.lineTo(rightPt.x, rightPt.y);
      ctx.stroke();
    }

    // 4 Corner handles (free-draggable)
    quad.forEach((p, idx) => {
      ctx.fillStyle = '#e4c287';
      ctx.strokeStyle = '#241411';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const nx = quad[(idx + 1) % 4];
      const px = quad[(idx + 3) % 4];
      const d1 = dist(p, nx) || 1;
      const d2 = dist(p, px) || 1;
      const len = Math.min(18, d1 * 0.25, d2 * 0.25);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + ((nx.x - p.x) / d1) * len, p.y + ((nx.y - p.y) / d1) * len);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(p.x + ((px.x - p.x) / d2) * len, p.y + ((px.y - p.y) / d2) * len);
      ctx.stroke();
    });

    // Edge midpoint handles
    for (let i = 0; i < 4; i++) {
      const a = quad[i];
      const b = quad[(i + 1) % 4];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const horizontal = Math.abs(a.x - b.x) >= Math.abs(a.y - b.y);
      const rw = horizontal ? 18 : 5;
      const rh = horizontal ? 5 : 18;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#241411';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(mx - rw / 2, my - rh / 2, rw, rh);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }, [drawTransformedImage, quad, imgLoadedTick]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height
    };
  };

  const hitTest = (pt: Point): { target: DragTarget; cursorStyle: string } => {
    // 1. 4 corners (free independent drag)
    for (let i = 0; i < 4; i++) {
      if (dist(pt, quad[i]) <= 18) {
        return { target: { kind: 'corner', idx: i }, cursorStyle: 'move' };
      }
    }

    // 2. 4 edges
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      if (pointToSegmentDist(pt, quad[i], quad[next]) <= 12) {
        const horiz = Math.abs(quad[i].x - quad[next].x) >= Math.abs(quad[i].y - quad[next].y);
        return {
          target: {
            kind: 'edge',
            idxA: i,
            idxB: next,
            startMouse: pt,
            startA: { ...quad[i] },
            startB: { ...quad[next] }
          },
          cursorStyle: horiz ? 'ns-resize' : 'ew-resize'
        };
      }
    }

    // 3. Inside quad -> move all 4 corners together
    if (pointInQuad(pt, quad)) {
      return {
        target: {
          kind: 'move-quad',
          startMouse: pt,
          startQuad: [{ ...quad[0] }, { ...quad[1] }, { ...quad[2] }, { ...quad[3] }]
        },
        cursorStyle: 'move'
      };
    }

    // 4. Outside quad -> pan underlying image
    return {
      target: { kind: 'pan-image', startMouse: pt, startPan: { ...pan } },
      cursorStyle: 'grab'
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    const hit = hitTest(pt);
    dragRef.current = hit.target;
    setCursor(hit.cursorStyle);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    const active = dragRef.current;

    if (!active) {
      setCursor(hitTest(pt).cursorStyle);
      return;
    }

    if (active.kind === 'pan-image') {
      setPan({
        x: active.startPan.x + (pt.x - active.startMouse.x),
        y: active.startPan.y + (pt.y - active.startMouse.y)
      });
      return;
    }

    if (active.kind === 'move-quad') {
      const dx = pt.x - active.startMouse.x;
      const dy = pt.y - active.startMouse.y;
      setQuad([
        { x: clamp(active.startQuad[0].x + dx, 4, CANVAS_W - 4), y: clamp(active.startQuad[0].y + dy, 4, CANVAS_H - 4) },
        { x: clamp(active.startQuad[1].x + dx, 4, CANVAS_W - 4), y: clamp(active.startQuad[1].y + dy, 4, CANVAS_H - 4) },
        { x: clamp(active.startQuad[2].x + dx, 4, CANVAS_W - 4), y: clamp(active.startQuad[2].y + dy, 4, CANVAS_H - 4) },
        { x: clamp(active.startQuad[3].x + dx, 4, CANVAS_W - 4), y: clamp(active.startQuad[3].y + dy, 4, CANVAS_H - 4) }
      ]);
      return;
    }

    if (active.kind === 'edge') {
      const dx = pt.x - active.startMouse.x;
      const dy = pt.y - active.startMouse.y;
      setQuad((prev) => {
        const next: [Point, Point, Point, Point] = [{ ...prev[0] }, { ...prev[1] }, { ...prev[2] }, { ...prev[3] }];
        next[active.idxA] = { x: clamp(active.startA.x + dx, 4, CANVAS_W - 4), y: clamp(active.startA.y + dy, 4, CANVAS_H - 4) };
        next[active.idxB] = { x: clamp(active.startB.x + dx, 4, CANVAS_W - 4), y: clamp(active.startB.y + dy, 4, CANVAS_H - 4) };
        return next;
      });
      return;
    }

    if (active.kind === 'corner') {
      setQuad((prev) => {
        const next: [Point, Point, Point, Point] = [{ ...prev[0] }, { ...prev[1] }, { ...prev[2] }, { ...prev[3] }];
        next[active.idx] = { x: clamp(pt.x, 4, CANVAS_W - 4), y: clamp(pt.y, 4, CANVAS_H - 4) };
        return next;
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  if (!file) return null;

  const handleApply = () => {
    const img = imgRef.current;
    if (!img) return;
    setApplying(true);

    try {
      const isAxisRect =
        Math.abs(quad[0].y - quad[1].y) < 1.5 &&
        Math.abs(quad[3].y - quad[2].y) < 1.5 &&
        Math.abs(quad[0].x - quad[3].x) < 1.5 &&
        Math.abs(quad[1].x - quad[2].x) < 1.5;

      if (isAxisRect) {
        const w = Math.max(40, quad[1].x - quad[0].x);
        const h = Math.max(40, quad[3].y - quad[0].y);
        const scaleFactor = 1600 / Math.max(w, h);
        const outW = Math.round(w * scaleFactor);
        const outH = Math.round(h * scaleFactor);

        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          setApplying(false);
          return onComplete(file);
        }
        outCtx.fillStyle = '#ffffff';
        outCtx.fillRect(0, 0, outW, outH);
        outCtx.save();
        outCtx.translate(-quad[0].x * scaleFactor, -quad[0].y * scaleFactor);
        drawTransformedImage(outCtx, scaleFactor);
        outCtx.restore();

        outCanvas.toBlob(
          (blob) => {
            setApplying(false);
            if (!blob) return onComplete(file);
            onComplete(new File([blob], `crop-${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.92
        );
        return;
      }

      // Free 4-Corner Homography & Bilinear Warp
      const srcScale = 2.5;
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = Math.round(CANVAS_W * srcScale);
      srcCanvas.height = Math.round(CANVAS_H * srcScale);
      const srcCtx = srcCanvas.getContext('2d');
      if (!srcCtx) {
        setApplying(false);
        return onComplete(file);
      }
      srcCtx.fillStyle = '#ffffff';
      srcCtx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
      drawTransformedImage(srcCtx, srcScale);

      const topW = dist(quad[0], quad[1]);
      const botW = dist(quad[3], quad[2]);
      const leftH = dist(quad[0], quad[3]);
      const rightH = dist(quad[1], quad[2]);
      const avgW = Math.max(40, (topW + botW) / 2);
      const avgH = Math.max(40, (leftH + rightH) / 2);
      const outScale = 1500 / Math.max(avgW, avgH);
      const outW = Math.round(avgW * outScale);
      const outH = Math.round(avgH * outScale);

      const hMat = solveUnitSquareHomography(
        { x: quad[0].x * srcScale, y: quad[0].y * srcScale },
        { x: quad[1].x * srcScale, y: quad[1].y * srcScale },
        { x: quad[2].x * srcScale, y: quad[2].y * srcScale },
        { x: quad[3].x * srcScale, y: quad[3].y * srcScale }
      );

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx || !hMat) {
        setApplying(false);
        return onComplete(file);
      }

      const srcData = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
      const dstData = outCtx.createImageData(outW, outH);
      const sArr = srcData.data;
      const dArr = dstData.data;
      const sw = srcCanvas.width;
      const sh = srcCanvas.height;

      for (let y = 0; y < outH; y++) {
        const v = y / Math.max(1, outH - 1);
        for (let x = 0; x < outW; x++) {
          const u = x / Math.max(1, outW - 1);
          const denom = hMat.g * u + hMat.h * v + 1;
          const sx = (hMat.a * u + hMat.b * v + hMat.c) / denom;
          const sy = (hMat.d * u + hMat.e * v + hMat.f) / denom;

          const di = (y * outW + x) * 4;
          const x0 = Math.floor(sx);
          const y0 = Math.floor(sy);
          if (x0 >= 0 && x0 < sw - 1 && y0 >= 0 && y0 < sh - 1) {
            const fx = sx - x0;
            const fy = sy - y0;
            const i00 = (y0 * sw + x0) * 4;
            const i10 = i00 + 4;
            const i01 = i00 + sw * 4;
            const i11 = i01 + 4;
            for (let c = 0; c < 3; c++) {
              const top = sArr[i00 + c] * (1 - fx) + sArr[i10 + c] * fx;
              const bot = sArr[i01 + c] * (1 - fx) + sArr[i11 + c] * fx;
              dArr[di + c] = Math.round(top * (1 - fy) + bot * fy);
            }
            dArr[di + 3] = 255;
          } else {
            dArr[di] = 255;
            dArr[di + 1] = 255;
            dArr[di + 2] = 255;
            dArr[di + 3] = 255;
          }
        }
      }
      outCtx.putImageData(dstData, 0, 0);
      outCanvas.toBlob(
        (blob) => {
          setApplying(false);
          if (!blob) return onComplete(file);
          onComplete(new File([blob], `crop-${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.92
      );
    } catch {
      setApplying(false);
      onComplete(file);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Adjust and crop photo"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 8, 8, 0.9)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12
      }}
    >
      <div
        style={{
          background: '#1b1514',
          border: '1px solid #4a342a',
          borderRadius: 12,
          width: 'min(520px, 94vw)',
          maxHeight: '95vh',
          display: 'flex',
          flexDirection: 'column',
          color: '#f5ede4',
          overflow: 'hidden',
          boxShadow: '0 24px 80px rgba(0,0,0,0.65)'
        }}
      >
        {/* Top Bar */}
        <div
          style={{
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            background: '#140f0e',
            borderBottom: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          <div style={{ display: 'grid', gap: 3 }}>
            <strong style={{ fontSize: 15, lineHeight: 1.2 }}>Adjust &amp; Crop Photo</strong>
            <span style={{ fontSize: 11.5, color: '#baaca0', lineHeight: 1.35 }}>
              Drag any corner or edge manually to crop. Drag outside to pan, scroll to zoom.
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            style={{ background: 'none', border: 0, color: '#cfb9a5', fontSize: 24, lineHeight: 1, cursor: 'pointer', flex: 'none' }}
          >
            &times;
          </button>
        </div>

        {/* Tall Canvas + 4 Sliders */}
        <div style={{ padding: '12px 16px', overflowY: 'auto', display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'center', background: '#0d0a09', borderRadius: 8, padding: 4 }}>
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={(e) => {
                e.preventDefault();
                setZoom((z) => clamp(Number((z - e.deltaY * 0.001).toFixed(2)), 0.3, 4));
              }}
              style={{
                width: '100%',
                maxWidth: CANVAS_W,
                maxHeight: '62vh',
                height: 'auto',
                aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
                borderRadius: 6,
                cursor,
                touchAction: 'none'
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, minWidth: 0 }}>
              <span style={{ width: 64, flex: 'none' }}>Zoom</span>
              <input type="range" min="0.3" max="4" step="0.05" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} style={{ flex: 1, minWidth: 0 }} />
              <span style={{ width: 38, textAlign: 'right', color: '#e4c287', flex: 'none' }}>{zoom.toFixed(1)}x</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, minWidth: 0 }}>
              <span style={{ width: 64, flex: 'none' }}>Straighten</span>
              <input type="range" min="-45" max="45" step="1" value={tilt} onChange={(e) => setTilt(Number(e.target.value))} style={{ flex: 1, minWidth: 0 }} />
              <span style={{ width: 38, textAlign: 'right', color: '#e4c287', flex: 'none' }}>{tilt}&deg;</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, minWidth: 0 }}>
              <span style={{ width: 64, flex: 'none' }}>Bright</span>
              <input type="range" min="60" max="150" step="2" value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} style={{ flex: 1, minWidth: 0 }} />
              <span style={{ width: 38, textAlign: 'right', color: '#e4c287', flex: 'none' }}>{brightness}%</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, minWidth: 0 }}>
              <span style={{ width: 64, flex: 'none' }}>Contrast</span>
              <input type="range" min="60" max="150" step="2" value={contrast} onChange={(e) => setContrast(Number(e.target.value))} style={{ flex: 1, minWidth: 0 }} />
              <span style={{ width: 38, textAlign: 'right', color: '#e4c287', flex: 'none' }}>{contrast}%</span>
            </label>
          </div>
        </div>

        {/* Footer Actions: Reset beside Use Original + Apply & Save Photo */}
        <div
          style={{
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            background: '#140f0e',
            borderTop: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={resetAll}
              style={{
                padding: '9px 14px',
                background: '#2b1f1d',
                color: '#f5ede4',
                border: '1px solid #4a342a',
                borderRadius: 6,
                cursor: 'pointer',
                fontSize: 12.5,
                whiteSpace: 'nowrap'
              }}
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => onComplete(file)}
              style={{
                padding: '9px 14px',
                background: '#3d3330',
                color: '#fff',
                border: 0,
                borderRadius: 6,
                cursor: 'pointer',
                fontSize: 12.5,
                whiteSpace: 'nowrap'
              }}
            >
              Use Original
            </button>
          </div>

          <button
            type="button"
            disabled={applying}
            onClick={handleApply}
            style={{
              padding: '9px 18px',
              background: '#e4c287',
              color: '#241411',
              fontWeight: 700,
              border: 0,
              borderRadius: 6,
              cursor: 'pointer',
              fontSize: 12.5,
              whiteSpace: 'nowrap'
            }}
          >
            {applying ? 'Applying Crop...' : 'Apply & Save Photo'}
          </button>
        </div>
      </div>
    </div>
  );
}
