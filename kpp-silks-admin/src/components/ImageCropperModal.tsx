'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

type CropMode = 'free' | 'perspective' | '3:4' | '1:1' | '4:3' | 'circle';

interface Point {
  x: number;
  y: number;
}

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ImageCropperModalProps {
  file: File | null;
  defaultRatio?: CropMode;
  onCancel: () => void;
  onComplete: (croppedFile: File) => void;
}

const CANVAS_W = 820;
const CANVAS_H = 560;
const MIN_BOX = 44;

type DragTarget =
  | { kind: 'corner'; idx: number } // 0:TL, 1:TR, 2:BR, 3:BL
  | { kind: 'edge'; edge: 't' | 'r' | 'b' | 'l' }
  | { kind: 'move-box'; startMouse: Point; startBox: CropRect; startQuad: [Point, Point, Point, Point] }
  | { kind: 'pan-image'; startMouse: Point; startPan: Point }
  | null;

function dist(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

function getRatioValue(mode: CropMode): number | null {
  if (mode === '3:4') return 3 / 4;
  if (mode === '1:1' || mode === 'circle') return 1;
  if (mode === '4:3') return 4 / 3;
  return null;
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
  defaultRatio = 'free',
  onCancel,
  onComplete
}: ImageCropperModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [mode, setMode] = useState<CropMode>(defaultRatio);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0); // 90-degree steps
  const [tilt, setTilt] = useState(0); // fine straighten -45..45
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [cropBox, setCropBox] = useState<CropRect>({ x: 110, y: 40, w: 600, h: 480 });
  const [quad, setQuad] = useState<[Point, Point, Point, Point]>([
    { x: 110, y: 40 },
    { x: 710, y: 40 },
    { x: 710, y: 520 },
    { x: 110, y: 520 }
  ]);
  const [imgLoadedTick, setImgLoadedTick] = useState(0);
  const [cursor, setCursor] = useState('crosshair');
  const [applying, setApplying] = useState(false);

  const dragRef = useRef<DragTarget>(null);

  const getInitialBoxForImage = useCallback((img: HTMLImageElement, nextMode: CropMode, rotDeg = 0): CropRect => {
    const rawW = img.naturalWidth || img.width;
    const rawH = img.naturalHeight || img.height;
    const swapped = rotDeg % 180 !== 0;
    const iw = swapped ? rawH : rawW;
    const ih = swapped ? rawW : rawH;
    const baseScale = Math.min((CANVAS_W - 48) / iw, (CANVAS_H - 48) / ih);
    const drawW = iw * baseScale;
    const drawH = ih * baseScale;
    const left = (CANVAS_W - drawW) / 2;
    const top = (CANVAS_H - drawH) / 2;

    const targetRatio = getRatioValue(nextMode);
    if (!targetRatio) {
      return { x: left, y: top, w: drawW, h: drawH };
    }
    let bw = drawW;
    let bh = bw / targetRatio;
    if (bh > drawH) {
      bh = drawH;
      bw = bh * targetRatio;
    }
    return {
      x: (CANVAS_W - bw) / 2,
      y: (CANVAS_H - bh) / 2,
      w: bw,
      h: bh
    };
  }, []);

  const syncQuadToBox = useCallback((b: CropRect): [Point, Point, Point, Point] => [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h }
  ], []);

  const resetAll = useCallback(() => {
    setZoom(1);
    setRotation(0);
    setTilt(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setPan({ x: 0, y: 0 });
    setMode(defaultRatio);
    if (imgRef.current) {
      const box = getInitialBoxForImage(imgRef.current, defaultRatio, 0);
      setCropBox(box);
      setQuad(syncQuadToBox(box));
    }
  }, [defaultRatio, getInitialBoxForImage, syncQuadToBox]);

  useEffect(() => {
    if (!file) {
      imgRef.current = null;
      return;
    }
    setMode(defaultRatio);
    setZoom(1);
    setRotation(0);
    setTilt(0);
    setFlipH(false);
    setFlipV(false);
    setBrightness(100);
    setContrast(100);
    setPan({ x: 0, y: 0 });

    const objectUrl = URL.createObjectURL(file);
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      const box = getInitialBoxForImage(img, defaultRatio, 0);
      setCropBox(box);
      setQuad(syncQuadToBox(box));
      setImgLoadedTick((t) => t + 1);
    };
    img.src = objectUrl;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file, defaultRatio, getInitialBoxForImage, syncQuadToBox]);

  const drawTransformedImage = useCallback(
    (ctx: CanvasRenderingContext2D, targetW: number, targetH: number, scaleFactor = 1) => {
      const img = imgRef.current;
      if (!img) return;
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const baseScale = Math.min((CANVAS_W - 48) / iw, (CANVAS_H - 48) / ih);

      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      ctx.translate((CANVAS_W / 2 + pan.x) * scaleFactor, (CANVAS_H / 2 + pan.y) * scaleFactor);
      ctx.rotate(((rotation + tilt) * Math.PI) / 180);
      ctx.scale((flipH ? -1 : 1) * zoom * scaleFactor, (flipV ? -1 : 1) * zoom * scaleFactor);
      ctx.drawImage(img, (-iw * baseScale) / 2, (-ih * baseScale) / 2, iw * baseScale, ih * baseScale);
      ctx.restore();
    },
    [brightness, contrast, flipH, flipV, pan, rotation, tilt, zoom]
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

    // Subtle checker-like dark studio backdrop
    drawTransformedImage(ctx, CANVAS_W, CANVAS_H, 1);

    const pts: [Point, Point, Point, Point] = mode === 'perspective' ? quad : syncQuadToBox(cropBox);

    // Darken outside region
    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 6, 0.68)';
    ctx.beginPath();
    ctx.rect(0, 0, CANVAS_W, CANVAS_H);
    if (mode === 'circle') {
      const r = Math.min(cropBox.w, cropBox.h) / 2;
      ctx.arc(cropBox.x + cropBox.w / 2, cropBox.y + cropBox.h / 2, r, 0, Math.PI * 2, true);
    } else {
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.closePath();
    }
    ctx.fill('evenodd');

    // Crop outline
    ctx.strokeStyle = '#e4c287';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (mode === 'circle') {
      const r = Math.min(cropBox.w, cropBox.h) / 2;
      ctx.arc(cropBox.x + cropBox.w / 2, cropBox.y + cropBox.h / 2, r, 0, Math.PI * 2);
    } else {
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.closePath();
    }
    ctx.stroke();

    // Rule-of-thirds grid inside selection (interpolated along quad edges)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    for (const t of [1 / 3, 2 / 3]) {
      const topPt = lerp(pts[0], pts[1], t);
      const botPt = lerp(pts[3], pts[2], t);
      ctx.beginPath();
      ctx.moveTo(topPt.x, topPt.y);
      ctx.lineTo(botPt.x, botPt.y);
      ctx.stroke();

      const leftPt = lerp(pts[0], pts[3], t);
      const rightPt = lerp(pts[1], pts[2], t);
      ctx.beginPath();
      ctx.moveTo(leftPt.x, leftPt.y);
      ctx.lineTo(rightPt.x, rightPt.y);
      ctx.stroke();
    }

    // 4 Corner handles (large bright L-brackets + circles for easy grabbing)
    const corners = pts;
    corners.forEach((p, idx) => {
      ctx.fillStyle = '#e4c287';
      ctx.strokeStyle = '#241411';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Corner bracket accent
      const nx = corners[(idx + 1) % 4];
      const px = corners[(idx + 3) % 4];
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

    // Edge midpoint pill handles in rectangular modes
    if (mode !== 'perspective') {
      const edges: Array<[Point, number, number]> = [
        [{ x: cropBox.x + cropBox.w / 2, y: cropBox.y }, 18, 4],
        [{ x: cropBox.x + cropBox.w, y: cropBox.y + cropBox.h / 2 }, 4, 18],
        [{ x: cropBox.x + cropBox.w / 2, y: cropBox.y + cropBox.h }, 18, 4],
        [{ x: cropBox.x, y: cropBox.y + cropBox.h / 2 }, 4, 18]
      ];
      edges.forEach(([pt, rw, rh]) => {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#241411';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.rect(pt.x - rw / 2, pt.y - rh / 2, rw, rh);
        ctx.fill();
        ctx.stroke();
      });
    }

    ctx.restore();
  }, [cropBox, drawTransformedImage, mode, quad, syncQuadToBox, imgLoadedTick]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  const switchMode = (nextMode: CropMode) => {
    setMode(nextMode);
    if (nextMode === 'perspective') {
      setQuad(syncQuadToBox(cropBox));
      return;
    }
    const targetRatio = getRatioValue(nextMode);
    if (targetRatio) {
      const cx = cropBox.x + cropBox.w / 2;
      const cy = cropBox.y + cropBox.h / 2;
      let nw = cropBox.w;
      let nh = nw / targetRatio;
      if (nh > CANVAS_H - 20) {
        nh = CANVAS_H - 20;
        nw = nh * targetRatio;
      }
      if (nw > CANVAS_W - 20) {
        nw = CANVAS_W - 20;
        nh = nw / targetRatio;
      }
      const nextBox: CropRect = {
        x: clamp(cx - nw / 2, 4, CANVAS_W - nw - 4),
        y: clamp(cy - nh / 2, 4, CANVAS_H - nh - 4),
        w: nw,
        h: nh
      };
      setCropBox(nextBox);
      setQuad(syncQuadToBox(nextBox));
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height
    };
  };

  const hitTest = (pt: Point): { target: DragTarget; cursorStyle: string } => {
    const pts = mode === 'perspective' ? quad : syncQuadToBox(cropBox);

    // 1. Check 4 corners first (generous 18px hit radius)
    for (let i = 0; i < 4; i++) {
      if (dist(pt, pts[i]) <= 18) {
        const cur = mode === 'perspective' ? 'move' : i === 0 || i === 2 ? 'nwse-resize' : 'nesw-resize';
        return { target: { kind: 'corner', idx: i }, cursorStyle: cur };
      }
    }

    // 2. Check 4 edge bars (non-perspective modes)
    if (mode !== 'perspective') {
      const { x, y, w, h } = cropBox;
      if (Math.abs(pt.y - y) <= 12 && pt.x >= x && pt.x <= x + w) return { target: { kind: 'edge', edge: 't' }, cursorStyle: 'ns-resize' };
      if (Math.abs(pt.y - (y + h)) <= 12 && pt.x >= x && pt.x <= x + w) return { target: { kind: 'edge', edge: 'b' }, cursorStyle: 'ns-resize' };
      if (Math.abs(pt.x - x) <= 12 && pt.y >= y && pt.y <= y + h) return { target: { kind: 'edge', edge: 'l' }, cursorStyle: 'ew-resize' };
      if (Math.abs(pt.x - (x + w)) <= 12 && pt.y >= y && pt.y <= y + h) return { target: { kind: 'edge', edge: 'r' }, cursorStyle: 'ew-resize' };
    }

    // 3. Inside selection -> move box / quad
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    if (pt.x >= Math.min(...xs) && pt.x <= Math.max(...xs) && pt.y >= Math.min(...ys) && pt.y <= Math.max(...ys)) {
      return {
        target: { kind: 'move-box', startMouse: pt, startBox: { ...cropBox }, startQuad: [{ ...quad[0] }, { ...quad[1] }, { ...quad[2] }, { ...quad[3] }] },
        cursorStyle: 'move'
      };
    }

    // 4. Outside selection -> pan underlying photo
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

    if (active.kind === 'move-box') {
      const dx = pt.x - active.startMouse.x;
      const dy = pt.y - active.startMouse.y;
      if (mode === 'perspective') {
        const next: [Point, Point, Point, Point] = [
          { x: clamp(active.startQuad[0].x + dx, 4, CANVAS_W - 4), y: clamp(active.startQuad[0].y + dy, 4, CANVAS_H - 4) },
          { x: clamp(active.startQuad[1].x + dx, 4, CANVAS_W - 4), y: clamp(active.startQuad[1].y + dy, 4, CANVAS_H - 4) },
          { x: clamp(active.startQuad[2].x + dx, 4, CANVAS_W - 4), y: clamp(active.startQuad[2].y + dy, 4, CANVAS_H - 4) },
          { x: clamp(active.startQuad[3].x + dx, 4, CANVAS_W - 4), y: clamp(active.startQuad[3].y + dy, 4, CANVAS_H - 4) }
        ];
        setQuad(next);
      } else {
        const nx = clamp(active.startBox.x + dx, 4, CANVAS_W - active.startBox.w - 4);
        const ny = clamp(active.startBox.y + dy, 4, CANVAS_H - active.startBox.h - 4);
        const nextBox = { ...active.startBox, x: nx, y: ny };
        setCropBox(nextBox);
        setQuad(syncQuadToBox(nextBox));
      }
      return;
    }

    if (active.kind === 'corner' && mode === 'perspective') {
      setQuad((prev) => {
        const next: [Point, Point, Point, Point] = [{ ...prev[0] }, { ...prev[1] }, { ...prev[2] }, { ...prev[3] }];
        next[active.idx] = { x: clamp(pt.x, 4, CANVAS_W - 4), y: clamp(pt.y, 4, CANVAS_H - 4) };
        return next;
      });
      return;
    }

    // Rectangular corner or edge drag
    const ratioVal = getRatioValue(mode);
    setCropBox((prev) => {
      let left = prev.x;
      let top = prev.y;
      let right = prev.x + prev.w;
      let bottom = prev.y + prev.h;
      const cx = clamp(pt.x, 4, CANVAS_W - 4);
      const cy = clamp(pt.y, 4, CANVAS_H - 4);

      if (active.kind === 'corner') {
        if (active.idx === 0) {
          left = Math.min(cx, right - MIN_BOX);
          top = Math.min(cy, bottom - MIN_BOX);
          if (ratioVal) {
            const w = right - left;
            const h = w / ratioVal;
            top = Math.max(4, bottom - h);
            left = right - (bottom - top) * ratioVal;
          }
        } else if (active.idx === 1) {
          right = Math.max(cx, left + MIN_BOX);
          top = Math.min(cy, bottom - MIN_BOX);
          if (ratioVal) {
            const w = right - left;
            const h = w / ratioVal;
            top = Math.max(4, bottom - h);
            right = left + (bottom - top) * ratioVal;
          }
        } else if (active.idx === 2) {
          right = Math.max(cx, left + MIN_BOX);
          bottom = Math.max(cy, top + MIN_BOX);
          if (ratioVal) {
            const w = right - left;
            const h = w / ratioVal;
            bottom = Math.min(CANVAS_H - 4, top + h);
            right = left + (bottom - top) * ratioVal;
          }
        } else if (active.idx === 3) {
          left = Math.min(cx, right - MIN_BOX);
          bottom = Math.max(cy, top + MIN_BOX);
          if (ratioVal) {
            const w = right - left;
            const h = w / ratioVal;
            bottom = Math.min(CANVAS_H - 4, top + h);
            left = right - (bottom - top) * ratioVal;
          }
        }
      } else if (active.kind === 'edge') {
        if (active.edge === 'l') left = Math.min(cx, right - MIN_BOX);
        if (active.edge === 'r') right = Math.max(cx, left + MIN_BOX);
        if (active.edge === 't') top = Math.min(cy, bottom - MIN_BOX);
        if (active.edge === 'b') bottom = Math.max(cy, top + MIN_BOX);
        if (ratioVal) {
          if (active.edge === 'l' || active.edge === 'r') {
            const h = (right - left) / ratioVal;
            const mid = (top + bottom) / 2;
            top = clamp(mid - h / 2, 4, CANVAS_H - h - 4);
            bottom = top + h;
          } else {
            const w = (bottom - top) * ratioVal;
            const mid = (left + right) / 2;
            left = clamp(mid - w / 2, 4, CANVAS_W - w - 4);
            right = left + w;
          }
        }
      }

      const nextBox = { x: left, y: top, w: Math.max(MIN_BOX, right - left), h: Math.max(MIN_BOX, bottom - top) };
      setQuad(syncQuadToBox(nextBox));
      return nextBox;
    });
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
      if (mode === 'perspective') {
        // High-res offscreen render of the transformed source canvas
        const srcScale = 2;
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = CANVAS_W * srcScale;
        srcCanvas.height = CANVAS_H * srcScale;
        const srcCtx = srcCanvas.getContext('2d');
        if (!srcCtx) return;
        srcCtx.fillStyle = '#ffffff';
        srcCtx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
        drawTransformedImage(srcCtx, srcCanvas.width, srcCanvas.height, srcScale);

        const topW = dist(quad[0], quad[1]);
        const botW = dist(quad[3], quad[2]);
        const leftH = dist(quad[0], quad[3]);
        const rightH = dist(quad[1], quad[2]);
        const avgW = Math.max(40, (topW + botW) / 2);
        const avgH = Math.max(40, (leftH + rightH) / 2);
        const maxEdge = 1500;
        const outScale = maxEdge / Math.max(avgW, avgH);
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
        return;
      }

      // Rectangular / Free / Ratio / Circle HD crop
      const maxEdge = 1600;
      const scaleFactor = maxEdge / Math.max(cropBox.w, cropBox.h);
      const outW = Math.round(cropBox.w * scaleFactor);
      const outH = Math.round(cropBox.h * scaleFactor);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) {
        setApplying(false);
        return;
      }

      outCtx.fillStyle = '#ffffff';
      outCtx.fillRect(0, 0, outW, outH);
      outCtx.save();
      if (mode === 'circle') {
        const r = Math.min(outW, outH) / 2;
        outCtx.beginPath();
        outCtx.arc(outW / 2, outH / 2, r, 0, Math.PI * 2);
        outCtx.clip();
      }
      outCtx.translate(-cropBox.x * scaleFactor, -cropBox.y * scaleFactor);
      drawTransformedImage(outCtx, outW, outH, scaleFactor);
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
          width: 'min(920px, 96vw)',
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
            padding: '12px 18px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#140f0e',
            borderBottom: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          <div>
            <strong style={{ fontSize: 15 }}>Adjust &amp; Crop Photo</strong>
            <span style={{ marginLeft: 10, fontSize: 11.5, color: '#baaca0' }}>
              Drag any corner or edge to frame your saree · Drag outside to pan · Scroll to zoom
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            style={{ background: 'none', border: 0, color: '#cfb9a5', fontSize: 24, lineHeight: 1, cursor: 'pointer' }}
          >
            &times;
          </button>
        </div>

        {/* Large Canvas View */}
        <div style={{ padding: '14px 18px', overflowY: 'auto', display: 'grid', gap: 12 }}>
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
                maxHeight: '56vh',
                height: 'auto',
                aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
                borderRadius: 6,
                cursor,
                touchAction: 'none'
              }}
            />
          </div>

          {/* Sliders Row: Zoom, Fine Straighten, Brightness, Contrast */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <span style={{ minWidth: 56 }}>Zoom</span>
              <input type="range" min="0.3" max="4" step="0.05" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} style={{ flex: 1 }} />
              <span style={{ minWidth: 34, textAlign: 'right', color: '#e4c287' }}>{zoom.toFixed(1)}x</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <span style={{ minWidth: 56 }}>Straighten</span>
              <input type="range" min="-45" max="45" step="1" value={tilt} onChange={(e) => setTilt(Number(e.target.value))} style={{ flex: 1 }} />
              <span style={{ minWidth: 34, textAlign: 'right', color: '#e4c287' }}>{tilt}&deg;</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <span style={{ minWidth: 56 }}>Bright</span>
              <input type="range" min="60" max="150" step="2" value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} style={{ flex: 1 }} />
              <span style={{ minWidth: 34, textAlign: 'right', color: '#e4c287' }}>{brightness}%</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <span style={{ minWidth: 56 }}>Contrast</span>
              <input type="range" min="60" max="150" step="2" value={contrast} onChange={(e) => setContrast(Number(e.target.value))} style={{ flex: 1 }} />
              <span style={{ minWidth: 34, textAlign: 'right', color: '#e4c287' }}>{contrast}%</span>
            </label>
          </div>

          {/* Tool Strip: Crop Modes + Flip + Rotate + Perspective + Reset */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(
                [
                  ['free', 'Free 4-Corner'],
                  ['perspective', 'Perspective Warp'],
                  ['3:4', '3:4 Saree'],
                  ['1:1', '1:1 Square'],
                  ['4:3', '4:3'],
                  ['circle', 'Circle']
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => switchMode(key)}
                  style={{
                    padding: '6px 11px',
                    fontSize: 12,
                    fontWeight: mode === key ? 700 : 500,
                    borderRadius: 6,
                    border: mode === key ? '1px solid #e4c287' : '1px solid #4a342a',
                    background: mode === key ? '#541e29' : '#2b1f1d',
                    color: '#fff',
                    cursor: 'pointer'
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button
                type="button"
                onClick={() => setFlipH((v) => !v)}
                style={{
                  padding: '6px 10px',
                  fontSize: 12,
                  borderRadius: 6,
                  border: flipH ? '1px solid #e4c287' : '1px solid #4a342a',
                  background: flipH ? '#541e29' : '#2b1f1d',
                  color: '#fff',
                  cursor: 'pointer'
                }}
              >
                Flip H
              </button>
              <button
                type="button"
                onClick={() => setFlipV((v) => !v)}
                style={{
                  padding: '6px 10px',
                  fontSize: 12,
                  borderRadius: 6,
                  border: flipV ? '1px solid #e4c287' : '1px solid #4a342a',
                  background: flipV ? '#541e29' : '#2b1f1d',
                  color: '#fff',
                  cursor: 'pointer'
                }}
              >
                Flip V
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 270) % 360)}
                style={{
                  padding: '6px 10px',
                  fontSize: 12,
                  borderRadius: 6,
                  border: '1px solid #4a342a',
                  background: '#2b1f1d',
                  color: '#fff',
                  cursor: 'pointer'
                }}
              >
                Rotate -90&deg;
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                style={{
                  padding: '6px 10px',
                  fontSize: 12,
                  borderRadius: 6,
                  border: '1px solid #4a342a',
                  background: '#2b1f1d',
                  color: '#fff',
                  cursor: 'pointer'
                }}
              >
                Rotate +90&deg;
              </button>
              <button
                type="button"
                onClick={resetAll}
                style={{
                  padding: '6px 10px',
                  fontSize: 12,
                  borderRadius: 6,
                  border: '1px solid #4a342a',
                  background: '#2b1f1d',
                  color: '#f5ede4',
                  cursor: 'pointer'
                }}
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '12px 18px',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            background: '#140f0e',
            borderTop: '1px solid rgba(255,255,255,0.08)'
          }}
        >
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
              fontSize: 12.5
            }}
          >
            Use Original
          </button>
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
              fontSize: 12.5
            }}
          >
            {applying ? 'Applying Crop...' : 'Apply & Save Photo'}
          </button>
        </div>
      </div>
    </div>
  );
}
