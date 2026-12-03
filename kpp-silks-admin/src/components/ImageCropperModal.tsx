'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';

interface ImageCropperModalProps {
  file: File | null;
  defaultRatio?: '3:4' | '1:1' | 'circle';
  onCancel: () => void;
  onComplete: (croppedFile: File) => void;
}

export function ImageCropperModal({
  file,
  defaultRatio = '3:4',
  onCancel,
  onComplete
}: ImageCropperModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [ratio, setRatio] = useState<'3:4' | '1:1' | 'circle'>(defaultRatio);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [imgLoadedTick, setImgLoadedTick] = useState(0);
  const dragStartRef = useRef({ x: 0, y: 0 });

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f0a09';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2 + pan.x, h / 2 + pan.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(zoom, zoom);

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const baseScale = Math.min(w / iw, h / ih) * 0.92;
    ctx.drawImage(img, (-iw * baseScale) / 2, (-ih * baseScale) / 2, iw * baseScale, ih * baseScale);
    ctx.restore();

    const cropBoxW = ratio === '1:1' || ratio === 'circle' ? 280 : 255;
    const cropBoxH = ratio === '1:1' || ratio === 'circle' ? 280 : 340;
    const cropBoxX = (w - cropBoxW) / 2;
    const cropBoxY = (h - cropBoxH) / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 8, 8, 0.72)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    if (ratio === 'circle') {
      ctx.arc(w / 2, h / 2, cropBoxW / 2, 0, Math.PI * 2, true);
    } else {
      ctx.rect(cropBoxX + cropBoxW, cropBoxY, -cropBoxW, cropBoxH);
    }
    ctx.fill();

    ctx.strokeStyle = '#c9a56d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ratio === 'circle') {
      ctx.arc(w / 2, h / 2, cropBoxW / 2, 0, Math.PI * 2);
    } else {
      ctx.rect(cropBoxX, cropBoxY, cropBoxW, cropBoxH);
    }
    ctx.stroke();
    ctx.restore();
  }, [pan, ratio, rotation, zoom, imgLoadedTick]);

  // Only reset controls and decode the image when `file` or `defaultRatio` changes (never on drawCanvas changes!)
  useEffect(() => {
    if (!file) {
      imgRef.current = null;
      return;
    }
    setRatio(defaultRatio);
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });

    const objectUrl = URL.createObjectURL(file);
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setImgLoadedTick((t) => t + 1);
    };
    img.src = objectUrl;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file, defaultRatio]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  if (!file) return null;

  const handleApply = () => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;

    const outW = ratio === '1:1' || ratio === 'circle' ? 1200 : 1200;
    const outH = ratio === '1:1' || ratio === 'circle' ? 1200 : 1600;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cropBoxW = ratio === '1:1' || ratio === 'circle' ? 280 : 255;
    const cropBoxH = ratio === '1:1' || ratio === 'circle' ? 280 : 340;
    const cropBoxX = (w - cropBoxW) / 2;
    const cropBoxY = (h - cropBoxH) / 2;
    const scaleFactor = outW / cropBoxW;

    outCtx.fillStyle = '#ffffff';
    outCtx.fillRect(0, 0, outW, outH);
    outCtx.save();
    if (ratio === 'circle') {
      outCtx.beginPath();
      outCtx.arc(outW / 2, outH / 2, outW / 2, 0, Math.PI * 2);
      outCtx.clip();
    }
    outCtx.translate(-cropBoxX * scaleFactor, -cropBoxY * scaleFactor);
    outCtx.translate((w / 2 + pan.x) * scaleFactor, (h / 2 + pan.y) * scaleFactor);
    outCtx.rotate((rotation * Math.PI) / 180);
    outCtx.scale(zoom * scaleFactor, zoom * scaleFactor);

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const baseScale = Math.min(w / iw, h / ih) * 0.92;
    outCtx.drawImage(img, (-iw * baseScale) / 2, (-ih * baseScale) / 2, iw * baseScale, ih * baseScale);
    outCtx.restore();

    outCanvas.toBlob(
      (blob) => {
        if (!blob) return onComplete(file);
        const cropped = new File([blob], `crop-${file.name.replace(/\.[^.]+$/, '')}.jpg`, {
          type: 'image/jpeg'
        });
        onComplete(cropped);
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Adjust and crop photo"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(10, 8, 8, 0.88)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
    >
      <div
        style={{
          background: '#1e1716',
          border: '1px solid #4a342a',
          borderRadius: 12,
          maxWidth: 420,
          width: '100%',
          color: '#f5ede4',
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#171110',
            borderBottom: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          <strong style={{ fontSize: 14 }}>Adjust &amp; Crop Photo</strong>
          <button
            type="button"
            onClick={onCancel}
            style={{ background: 'none', border: 0, color: '#cfb9a5', fontSize: 22, cursor: 'pointer' }}
          >
            &times;
          </button>
        </div>

        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <canvas
            ref={canvasRef}
            width={320}
            height={400}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
              dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
            }}
            onPointerMove={(e) => {
              if (!dragging) return;
              setPan({ x: e.clientX - dragStartRef.current.x, y: e.clientY - dragStartRef.current.y });
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDragging(false);
            }}
            onPointerCancel={() => setDragging(false)}
            onWheel={(e) => {
              e.preventDefault();
              setZoom((z) => Math.min(4, Math.max(0.3, Number((z - e.deltaY * 0.001).toFixed(2)))));
            }}
            style={{ borderRadius: 8, cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' }}
          />

          <div style={{ width: '100%', display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12 }}>Zoom</span>
              <input
                type="range"
                min="0.3"
                max="4"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                style={{ flex: 1 }}
              />
              <span style={{ fontSize: 12, color: '#c9a56d' }}>{zoom.toFixed(1)}x</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['3:4', '1:1', 'circle'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRatio(r)}
                    style={{
                      padding: '4px 9px',
                      fontSize: 11,
                      borderRadius: 4,
                      border: '1px solid #4a342a',
                      background: ratio === r ? '#541e29' : '#2b1f1d',
                      color: '#fff',
                      cursor: 'pointer'
                    }}
                  >
                    {r === '3:4' ? '3:4 Saree' : r === '1:1' ? '1:1 Square' : 'Circle'}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                    setPan({ x: 0, y: 0 });
                    setRatio(defaultRatio);
                  }}
                  style={{
                    padding: '4px 9px',
                    fontSize: 11,
                    borderRadius: 4,
                    border: '1px solid #4a342a',
                    background: '#2b1f1d',
                    color: '#fff',
                    cursor: 'pointer'
                  }}
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  style={{
                    padding: '4px 9px',
                    fontSize: 11,
                    borderRadius: 4,
                    border: '1px solid #4a342a',
                    background: '#2b1f1d',
                    color: '#fff',
                    cursor: 'pointer'
                  }}
                >
                  Rotate 90&deg;
                </button>
              </div>
            </div>
          </div>
        </div>

        <div
          style={{
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            background: '#171110',
            borderTop: '1px solid rgba(255,255,255,0.08)'
          }}
        >
          <button
            type="button"
            onClick={() => onComplete(file)}
            style={{
              padding: '8px 12px',
              background: '#444',
              color: '#fff',
              border: 0,
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 12
            }}
          >
            Use Original
          </button>
          <button
            type="button"
            onClick={handleApply}
            style={{
              padding: '8px 16px',
              background: '#c9a56d',
              color: '#2b1916',
              fontWeight: 700,
              border: 0,
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 12
            }}
          >
            Apply &amp; Save Photo
          </button>
        </div>
      </div>
    </div>
  );
}
