import React, { useRef, useState } from 'react';
import { X, Eraser, Check } from 'lucide-react';

interface InlineSketchModalProps {
  onInsert: (dataUrl: string) => void;
  onClose: () => void;
}

const COLORS = ['#6366f1', '#ef4444', '#10b981', '#f59e0b', '#f8fafc', '#111827'];

export const InlineSketchModal: React.FC<InlineSketchModalProps> = ({ onInsert, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [color, setColor] = useState('#6366f1');
  const [width, setWidth] = useState(3);
  const [darkBg, setDarkBg] = useState(true);

  const getPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPt(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPt(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const clear = () => {
    const c = canvasRef.current;
    if (!c) return;
    c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
  };

  const handleConfirm = () => {
    const c = canvasRef.current;
    if (!c) return;
    const out = document.createElement('canvas');
    out.width = c.width;
    out.height = c.height;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = darkBg ? '#0f172a' : '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, 0, 0);
    onInsert(out.toDataURL('image/png'));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border p-4 space-y-3 animate-scale-in"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold">✏️ Mini Çizim / İmza Bloğu</div>
          <div className="flex items-center gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="h-4 w-4 rounded-full border cursor-pointer"
                style={{ backgroundColor: c, borderColor: color === c ? 'var(--accent)' : 'var(--border)' }}
              />
            ))}
            <input
              type="range"
              min={1}
              max={10}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="w-16 accent-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => setDarkBg((v) => !v)}
              className="rounded-lg border px-2 py-0.5 text-[11px] cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
            >
              {darkBg ? 'Koyu' : 'Açık'}
            </button>
            <button type="button" onClick={clear} className="p-1 rounded hover:bg-[var(--bg-hover)] cursor-pointer">
              <Eraser size={14} />
            </button>
            <button type="button" onClick={onClose} className="p-1 rounded hover:bg-[var(--bg-hover)] cursor-pointer">
              <X size={15} />
            </button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={760}
          height={340}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={() => (drawingRef.current = false)}
          onPointerLeave={() => (drawingRef.current = false)}
          className="w-full rounded-xl border cursor-crosshair touch-none"
          style={{
            backgroundColor: darkBg ? '#0f172a' : '#ffffff',
            borderColor: 'var(--border)',
          }}
        />

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-1.5 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Check size={14} /> Nota Ekle
          </button>
        </div>
      </div>
    </div>
  );
};
