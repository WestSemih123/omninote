import React, { useEffect, useRef, useState } from 'react';
import {
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Download,
  Save,
  RotateCcw,
  Pencil,
  Eraser,
  ScanText,
  Crop,
  Check,
} from 'lucide-react';
import { db } from '../../db/database';
import type { ImageEditData, Note } from '../../types';

const DEFAULT_EDIT: ImageEditData = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  caption: '',
};

function parseEdit(raw: string): ImageEditData {
  try {
    return { ...DEFAULT_EDIT, ...(JSON.parse(raw) as Partial<ImageEditData>) };
  } catch {
    return { ...DEFAULT_EDIT };
  }
}

interface ImageEditorProps {
  note: Note;
}

export const ImageEditor: React.FC<ImageEditorProps> = ({ note }) => {
  const [edit, setEdit] = useState<ImageEditData>(() => parseEdit(note.content));
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [drawMode, setDrawMode] = useState(false);
  const [brushColor, setBrushColor] = useState('#ef4444');
  const [brushSize, setBrushSize] = useState(4);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [cropRatio, setCropRatio] = useState<'free' | '1:1' | '16:9' | '4:3'>('free');
  const [cropBox, setCropBox] = useState({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });

  const imgRef = useRef<HTMLImageElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    setEdit(parseEdit(note.content));
  }, [note.id]);

  useEffect(() => {
    let url: string | null = null;
    (async () => {
      if (!note.fileId) return;
      const stored = await db.files.get(note.fileId);
      if (!stored) return;
      url = URL.createObjectURL(stored.blob);
      setObjectUrl(url);
    })();
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [note.fileId]);

  const updateEdit = async (patch: Partial<ImageEditData>) => {
    const next = { ...edit, ...patch };
    setEdit(next);
    await db.notes.update(note.id, {
      content: JSON.stringify(next),
      plainText: `${note.title} ${next.caption}`,
      updatedAt: Date.now(),
    });
  };

  const syncDrawCanvasSize = () => {
    const img = imgRef.current;
    const canvas = drawCanvasRef.current;
    if (!img || !canvas) return;
    if (canvas.width !== img.naturalWidth || canvas.height !== img.naturalHeight) {
      canvas.width = img.naturalWidth || 800;
      canvas.height = img.naturalHeight || 600;
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawMode) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    isDrawingRef.current = true;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize * Math.max(1, canvas.width / 600);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawMode || !isDrawingRef.current) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPointerUp = () => {
    isDrawingRef.current = false;
  };

  const clearDrawing = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const renderFinalBlob = async (): Promise<Blob | null> => {
    const img = imgRef.current;
    if (!img) return null;
    const rad = (edit.rotation * Math.PI) / 180;
    const swapped = edit.rotation % 180 !== 0;
    const w = swapped ? img.naturalHeight : img.naturalWidth;
    const h = swapped ? img.naturalWidth : img.naturalHeight;

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    if (!ctx) return null;

    ctx.filter = `brightness(${edit.brightness}%) contrast(${edit.contrast}%) saturate(${edit.saturate}%) grayscale(${edit.grayscale}%)`;
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rad);
    ctx.scale(edit.flipH ? -1 : 1, edit.flipV ? -1 : 1);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

    if (drawCanvasRef.current) {
      ctx.filter = 'none';
      ctx.drawImage(drawCanvasRef.current, -img.naturalWidth / 2, -img.naturalHeight / 2);
    }

    return new Promise((resolve) => out.toBlob((blob) => resolve(blob), 'image/png'));
  };

  const handleSaveChanges = async () => {
    if (!note.fileId) return;
    const blob = await renderFinalBlob();
    if (!blob) return;
    await db.files.update(note.fileId, {
      blob,
      mimeType: 'image/png',
      size: blob.size,
      updatedAt: Date.now(),
    });
    const nextUrl = URL.createObjectURL(blob);
    setObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    clearDrawing();
    await updateEdit({
      brightness: 100,
      contrast: 100,
      saturate: 100,
      grayscale: 0,
      rotation: 0,
      flipH: false,
      flipV: false,
    });
    setStatusMsg('Fotoğraf düzenlemeleri kaydedildi!');
    setTimeout(() => setStatusMsg(null), 2000);
  };

  const applyCropPreset = (ratio: 'free' | '1:1' | '16:9' | '4:3') => {
    setCropRatio(ratio);
    const img = imgRef.current;
    if (!img || ratio === 'free') {
      setCropBox({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
      return;
    }
    const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const target = ratio === '1:1' ? 1 : ratio === '16:9' ? 16 / 9 : 4 / 3;
    let w = 0.8;
    let h = (w * imgRatio) / target;
    if (h > 0.85) {
      h = 0.85;
      w = (h * target) / imgRatio;
    }
    setCropBox({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };

  const handleConfirmCrop = async () => {
    const img = imgRef.current;
    if (!img || !note.fileId) return;
    const sx = Math.round(cropBox.x * img.naturalWidth);
    const sy = Math.round(cropBox.y * img.naturalHeight);
    const sw = Math.max(10, Math.round(cropBox.w * img.naturalWidth));
    const sh = Math.max(10, Math.round(cropBox.h * img.naturalHeight));

    const out = document.createElement('canvas');
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext('2d')!;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, 'image/png'));
    if (!blob) return;

    await db.files.update(note.fileId, { blob, mimeType: 'image/png', size: blob.size, updatedAt: Date.now() });
    const nextUrl = URL.createObjectURL(blob);
    setObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return nextUrl;
    });
    setCropMode(false);
    setStatusMsg('Fotoğraf kırpıldı ve kaydedildi!');
    setTimeout(() => setStatusMsg(null), 2200);
  };

  const handleRunOcr = async () => {
    if (!objectUrl) return;
    setOcrRunning(true);
    setStatusMsg('OCR çalışıyor (görseldeki yazılar okunuyor)...');
    try {
      const Tesseract = await import('tesseract.js');
      const res = await Tesseract.recognize(objectUrl, 'tur+eng');
      const extracted = res.data.text.trim();
      if (extracted) {
        const nextCaption = edit.caption ? `${edit.caption}\n\n[OCR]\n${extracted}` : extracted;
        await updateEdit({ caption: nextCaption });
        setStatusMsg('OCR tamamlandı! Metin nota ve arama indeksine eklendi.');
      } else {
        setStatusMsg('Görselde okunabilir metin bulunamadı.');
      }
    } catch {
      setStatusMsg('OCR çalıştırılamadı.');
    } finally {
      setOcrRunning(false);
      setTimeout(() => setStatusMsg(null), 3500);
    }
  };

  const handleDownload = async () => {
    const blob = await renderFinalBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'image'}-edited.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const cssFilter = `brightness(${edit.brightness}%) contrast(${edit.contrast}%) saturate(${edit.saturate}%) grayscale(${edit.grayscale}%)`;
  const cssTransform = `rotate(${edit.rotation}deg) scaleX(${edit.flipH ? -1 : 1}) scaleY(${edit.flipV ? -1 : 1})`;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void updateEdit({ rotation: (edit.rotation + 90) % 360 })}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <RotateCw size={13} /> Döndür
          </button>
          <button
            type="button"
            onClick={() => void updateEdit({ flipH: !edit.flipH })}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <FlipHorizontal2 size={13} /> Yatay Çevir
          </button>
          <button
            type="button"
            onClick={() => void updateEdit({ flipV: !edit.flipV })}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <FlipVertical2 size={13} /> Dikey Çevir
          </button>

          <button
            type="button"
            onClick={() => {
              setCropMode((v) => !v);
              setDrawMode(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium cursor-pointer"
            style={{
              backgroundColor: cropMode ? 'var(--accent-soft)' : 'transparent',
              borderColor: cropMode ? 'var(--accent)' : 'var(--border)',
              color: cropMode ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <Crop size={13} /> Kırp
          </button>

          {cropMode && (
            <div className="flex items-center gap-1">
              {(['free', '1:1', '16:9', '4:3'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => applyCropPreset(r)}
                  className="rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: cropRatio === r ? 'var(--accent-soft)' : 'transparent',
                    color: cropRatio === r ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {r === 'free' ? 'Serbest' : r}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void handleConfirmCrop()}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--success)', color: '#fff' }}
              >
                <Check size={12} /> Uygula
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setDrawMode((v) => !v);
              setCropMode(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium cursor-pointer"
            style={{
              backgroundColor: drawMode ? 'var(--accent-soft)' : 'transparent',
              borderColor: drawMode ? 'var(--accent)' : 'var(--border)',
              color: drawMode ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <Pencil size={13} /> {drawMode ? 'Çizim Açık' : 'Üzerine Çiz'}
          </button>

          {drawMode && (
            <>
              <input
                type="color"
                value={brushColor}
                onChange={(e) => setBrushColor(e.target.value)}
                className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent"
              />
              <input
                type="range"
                min={2}
                max={16}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-16 accent-[var(--accent)]"
              />
              <button
                type="button"
                onClick={clearDrawing}
                title="Çizimi Temizle"
                className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                <Eraser size={13} />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              clearDrawing();
              void updateEdit({
                brightness: 100,
                contrast: 100,
                saturate: 100,
                grayscale: 0,
                rotation: 0,
                flipH: false,
                flipV: false,
              });
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <RotateCcw size={13} /> Sıfırla
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={ocrRunning}
            onClick={() => void handleRunOcr()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}
          >
            <ScanText size={13} /> {ocrRunning ? 'Okunuyor...' : 'OCR Metin Oku'}
          </button>
          <button
            type="button"
            onClick={() => void handleSaveChanges()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--success)' }}
          >
            <Save size={13} /> Kaydet
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Download size={13} /> PNG İndir
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className="px-4 py-1 text-center text-xs font-medium"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {statusMsg}
        </div>
      )}

      {/* Main Split: Image Preview + Sliders */}
      <div className="flex flex-1 min-h-0 overflow-hidden flex-col lg:flex-row">
        <div
          className="flex flex-1 items-center justify-center overflow-auto p-6"
          style={{ backgroundColor: 'var(--bg-tertiary)' }}
        >
          {objectUrl ? (
            <div
              className="relative inline-block transition-transform duration-150"
              style={{ transform: cssTransform }}
            >
              <img
                ref={imgRef}
                src={objectUrl}
                alt={note.title}
                onLoad={syncDrawCanvasSize}
                style={{ filter: cssFilter }}
                className="max-h-[65vh] max-w-full rounded-xl shadow-2xl select-none"
                draggable={false}
              />
              <canvas
                ref={drawCanvasRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerLeave={onPointerUp}
                className="absolute inset-0 h-full w-full rounded-xl"
                style={{
                  pointerEvents: drawMode ? 'auto' : 'none',
                  cursor: drawMode ? 'crosshair' : 'default',
                }}
              />
              {cropMode && (
                <div
                  className="absolute border-2 border-dashed border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.48)] pointer-events-none"
                  style={{
                    left: `${cropBox.x * 100}%`,
                    top: `${cropBox.y * 100}%`,
                    width: `${cropBox.w * 100}%`,
                    height: `${cropBox.h * 100}%`,
                  }}
                />
              )}
            </div>
          ) : (
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Görsel yükleniyor...
            </div>
          )}
        </div>

        {/* Right Adjustments Panel */}
        <div
          className="w-full lg:w-64 shrink-0 border-t lg:border-t-0 lg:border-l p-4 space-y-4 overflow-y-auto"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        >
          <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Renk & Filtreler
          </div>

          {[
            { label: 'Parlaklık', key: 'brightness' as const, min: 30, max: 200, unit: '%' },
            { label: 'Kontrast', key: 'contrast' as const, min: 30, max: 200, unit: '%' },
            { label: 'Doygunluk', key: 'saturate' as const, min: 0, max: 200, unit: '%' },
            { label: 'Siyah-Beyaz', key: 'grayscale' as const, min: 0, max: 100, unit: '%' },
          ].map((ctrl) => (
            <div key={ctrl.key}>
              <div className="mb-1 flex justify-between text-xs">
                <span style={{ color: 'var(--text-secondary)' }}>{ctrl.label}</span>
                <span style={{ color: 'var(--accent)' }}>
                  {edit[ctrl.key]}
                  {ctrl.unit}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                value={edit[ctrl.key]}
                onChange={(e) => void updateEdit({ [ctrl.key]: Number(e.target.value) })}
                className="w-full accent-[var(--accent)]"
              />
            </div>
          ))}

          <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Fotoğraf Notu / Açıklama
            </label>
            <textarea
              rows={4}
              value={edit.caption}
              onChange={(e) => void updateEdit({ caption: e.target.value })}
              placeholder="Bu fotoğraf hakkında notlar..."
              className="w-full rounded-xl border p-2.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-primary)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
