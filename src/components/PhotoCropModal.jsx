import { useEffect, useRef, useState } from 'react';

const STAGE_SIZE = 240;
const OUTPUT_SIZE = 256;

export function PhotoCropModal({ file, onCancel, onSave }) {
  const [srcUrl, setSrcUrl] = useState('');
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);

  const imgRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setSrcUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const baseScale =
    natural.w && natural.h
      ? Math.max(STAGE_SIZE / natural.w, STAGE_SIZE / natural.h)
      : 1;
  const totalScale = baseScale * zoom;
  const drawW = natural.w * totalScale;
  const drawH = natural.h * totalScale;

  const clampOffset = (x, y, scale = totalScale) => {
    if (!natural.w || !natural.h) return { x: 0, y: 0 };
    const maxX = Math.max(0, (natural.w * scale - STAGE_SIZE) / 2);
    const maxY = Math.max(0, (natural.h * scale - STAGE_SIZE) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.origX + dx, dragRef.current.origY + dy));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleZoomChange = (nextZoom) => {
    const z = Number(nextZoom);
    setZoom(z);
    setOffset((prev) => clampOffset(prev.x, prev.y, baseScale * z));
  };

  const handleSave = () => {
    const img = imgRef.current;
    if (!img || !natural.w || !natural.h) return;
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');

      const ratio = OUTPUT_SIZE / STAGE_SIZE;
      const imgLeft = (STAGE_SIZE - drawW) / 2 + offset.x;
      const imgTop = (STAGE_SIZE - drawH) / 2 + offset.y;

      ctx.drawImage(
        img,
        imgLeft * ratio,
        imgTop * ratio,
        drawW * ratio,
        drawH * ratio,
      );

      let dataUrl = '';
      for (const q of [0.84, 0.7, 0.54, 0.4]) {
        dataUrl = canvas.toDataURL('image/jpeg', q);
        if (dataUrl.length <= 150000) break;
      }
      onSave(dataUrl);
    } finally {
      setBusy(false);
    }
  };

  if (!file) return null;

  return (
    <div className="crop-modal-backdrop" role="dialog" aria-modal="true" aria-label="Adjust profile picture">
      <div className="card crop-modal-card">
        <div className="crop-modal-head">
          <h3>Adjust photo</h3>
          <p className="small dim">Drag to move and use the slider to zoom.</p>
        </div>

        <div
          className="crop-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {srcUrl && (
            <img
              ref={imgRef}
              src={srcUrl}
              alt="Crop preview"
              draggable={false}
              onLoad={(e) => {
                const w = e.currentTarget.naturalWidth;
                const h = e.currentTarget.naturalHeight;
                setNatural({ w, h });
              }}
              style={{
                width: `${drawW}px`,
                height: `${drawH}px`,
                transform: `translate(${offset.x}px, ${offset.y}px)`,
              }}
            />
          )}
        </div>

        <label className="crop-zoom-row">
          <span className="small dim">Zoom</span>
          <input
            type="range"
            min="1"
            max="3"
            step="0.02"
            value={zoom}
            onChange={(e) => handleZoomChange(e.target.value)}
            aria-label="Zoom"
          />
        </label>

        <div className="crop-modal-actions">
          <button type="button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="primary" onClick={handleSave} disabled={busy || !natural.w}>
            {busy ? 'Saving…' : 'Save photo'}
          </button>
        </div>
      </div>
    </div>
  );
}
