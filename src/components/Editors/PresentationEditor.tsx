import React, { useEffect, useState } from 'react';
import PptxGenJS from 'pptxgenjs';
import {
  Plus,
  Trash2,
  Play,
  Download,
  ChevronLeft,
  ChevronRight,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import { db } from '../../db/database';
import type { Note, PresentationData, SlideItem } from '../../types';

const SLIDE_BG_PRESETS = [
  { bg: '#1e1b4b', text: '#f8fafc' },
  { bg: '#0f172a', text: '#f8fafc' },
  { bg: '#18181b', text: '#fafafa' },
  { bg: '#ffffff', text: '#0f172a' },
  { bg: '#fbf8f3', text: '#2c251d' },
  { bg: '#064e3b', text: '#ecfdf5' },
  { bg: '#4c1d95', text: '#f5f3ff' },
];

function parsePres(raw: string): PresentationData {
  try {
    const p = JSON.parse(raw) as PresentationData;
    if (p?.slides?.length > 0) return p;
  } catch {
    // fallback
  }
  return {
    slides: [
      {
        id: crypto.randomUUID(),
        title: 'Yeni Sunum',
        body: 'Slayt içeriğini buraya yaz.',
        notes: '',
        bgColor: '#1e1b4b',
        textColor: '#f8fafc',
      },
    ],
  };
}

interface PresentationEditorProps {
  note: Note;
}

export const PresentationEditor: React.FC<PresentationEditorProps> = ({ note }) => {
  const [data, setData] = useState<PresentationData>(() => parsePres(note.content));
  const [activeIdx, setActiveIdx] = useState(0);
  const [presenting, setPresenting] = useState(false);

  useEffect(() => {
    setData(parsePres(note.content));
    setActiveIdx(0);
  }, [note.id]);

  useEffect(() => {
    if (!presenting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresenting(false);
      if (e.key === 'ArrowRight' || e.key === ' ') {
        setActiveIdx((i) => Math.min(data.slides.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        setActiveIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presenting, data.slides.length]);

  const slide = data.slides[activeIdx] ?? data.slides[0];

  const persist = async (next: PresentationData) => {
    setData(next);
    const plain = next.slides.map((s) => `${s.title} ${s.body}`).join(' ');
    await db.notes.update(note.id, {
      content: JSON.stringify(next),
      plainText: plain,
      updatedAt: Date.now(),
    });
  };

  const updateSlide = (patch: Partial<SlideItem>) => {
    const nextSlides = data.slides.map((s, i) => (i === activeIdx ? { ...s, ...patch } : s));
    void persist({ slides: nextSlides });
  };

  const addSlide = () => {
    const newSlide: SlideItem = {
      id: crypto.randomUUID(),
      title: `Slayt ${data.slides.length + 1}`,
      body: '• Yeni madde',
      notes: '',
      bgColor: slide.bgColor,
      textColor: slide.textColor,
    };
    const nextSlides = [...data.slides, newSlide];
    void persist({ slides: nextSlides });
    setActiveIdx(nextSlides.length - 1);
  };

  const deleteSlide = (idx: number) => {
    if (data.slides.length <= 1) return;
    const nextSlides = data.slides.filter((_, i) => i !== idx);
    void persist({ slides: nextSlides });
    setActiveIdx((i) => Math.min(i, nextSlides.length - 1));
  };

  const handleAddSlideImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSlide({ imageDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExportPptx = async () => {
    const pptx = new PptxGenJS();
    pptx.title = note.title || 'OmniNote Presentation';
    for (const s of data.slides) {
      const pSlide = pptx.addSlide();
      pSlide.background = { color: s.bgColor.replace('#', '') };
      const textHex = s.textColor.replace('#', '');
      pSlide.addText(s.title, {
        x: 0.7,
        y: 0.6,
        w: 8.6,
        h: 1.1,
        fontSize: 32,
        bold: true,
        color: textHex,
      });
      pSlide.addText(s.body, {
        x: 0.7,
        y: 1.9,
        w: s.imageDataUrl ? 4.8 : 8.6,
        h: 3.2,
        fontSize: 18,
        color: textHex,
        valign: 'top',
      });
      if (s.imageDataUrl) {
        pSlide.addImage({ data: s.imageDataUrl, x: 5.8, y: 1.9, w: 3.5, h: 3.0 });
      }
      if (s.notes) {
        pSlide.addNotes(s.notes);
      }
    }
    await pptx.writeFile({ fileName: `${note.title || 'sunum'}.pptx` });
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={addSlide}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Plus size={13} /> Yeni Slayt
          </button>

          <label
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <ImageIcon size={13} /> Görsel Ekle
            <input type="file" accept="image/*" className="hidden" onChange={handleAddSlideImage} />
          </label>

          <div className="ml-2 flex items-center gap-1">
            {SLIDE_BG_PRESETS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => updateSlide({ bgColor: p.bg, textColor: p.text })}
                className="h-5 w-5 rounded-full border cursor-pointer"
                style={{
                  backgroundColor: p.bg,
                  borderColor: slide.bgColor === p.bg ? 'var(--accent)' : 'var(--border)',
                }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <Play size={13} /> Sunumu Başlat
          </button>
          <button
            type="button"
            onClick={() => void handleExportPptx()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Download size={13} /> PowerPoint (.pptx) İndir
          </button>
        </div>
      </div>

      {/* Main Split: Thumbnails + Slide Editor */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Slide Strip */}
        <div
          className="w-44 shrink-0 overflow-y-auto border-r p-2.5 space-y-2"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        >
          {data.slides.map((s, idx) => {
            const active = idx === activeIdx;
            return (
              <div
                key={s.id}
                onClick={() => setActiveIdx(idx)}
                className="group relative rounded-xl border p-2 cursor-pointer transition-all"
                style={{
                  backgroundColor: s.bgColor,
                  color: s.textColor,
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  boxShadow: active ? '0 0 0 2px var(--accent-soft)' : undefined,
                }}
              >
                <div className="mb-1 flex items-center justify-between text-[10px] opacity-70">
                  <span>{idx + 1}</span>
                  {data.slides.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSlide(idx);
                      }}
                      className="opacity-0 group-hover:opacity-100 hover:text-red-400"
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
                <div className="truncate text-xs font-bold">{s.title || 'Slayt'}</div>
                <div className="mt-0.5 line-clamp-2 text-[10px] opacity-75">{s.body}</div>
              </div>
            );
          })}
        </div>

        {/* Center Slide Stage + Speaker Notes */}
        <div
          className="flex flex-1 flex-col items-center justify-between overflow-y-auto p-6 gap-4"
          style={{ backgroundColor: 'var(--bg-tertiary)' }}
        >
          {/* 16:9 Slide Canvas */}
          <div
            className="flex w-full max-w-4xl aspect-video flex-col rounded-2xl p-8 sm:p-12 shadow-2xl border"
            style={{
              backgroundColor: slide.bgColor,
              color: slide.textColor,
              borderColor: 'var(--border)',
            }}
          >
            <input
              type="text"
              value={slide.title}
              onChange={(e) => updateSlide({ title: e.target.value })}
              placeholder="Slayt Başlığı"
              className="mb-4 w-full bg-transparent text-3xl sm:text-4xl font-bold outline-none placeholder:opacity-40"
              style={{ color: slide.textColor }}
            />

            <div className="flex flex-1 gap-6 min-h-0">
              <textarea
                value={slide.body}
                onChange={(e) => updateSlide({ body: e.target.value })}
                placeholder="Slayt içeriğini buraya yaz..."
                className="flex-1 resize-none bg-transparent text-base sm:text-xl leading-relaxed outline-none placeholder:opacity-40"
                style={{ color: slide.textColor }}
              />

              {slide.imageDataUrl && (
                <div className="relative w-2/5 shrink-0">
                  <img
                    src={slide.imageDataUrl}
                    alt="Slide visual"
                    className="h-full w-full rounded-xl object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => updateSlide({ imageDataUrl: undefined })}
                    className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white hover:bg-black cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Speaker Notes */}
          <div className="w-full max-w-4xl">
            <textarea
              rows={2}
              value={slide.notes}
              onChange={(e) => updateSlide({ notes: e.target.value })}
              placeholder="Konuşmacı notları..."
              className="w-full rounded-xl border p-3 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Fullscreen Slideshow Overlay */}
      {presenting && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-10"
          style={{ backgroundColor: slide.bgColor, color: slide.textColor }}
        >
          <button
            type="button"
            onClick={() => setPresenting(false)}
            className="absolute right-6 top-6 rounded-xl bg-black/30 p-2 text-white hover:bg-black/50 cursor-pointer"
          >
            <X size={20} />
          </button>

          <div className="w-full max-w-5xl">
            <h1 className="mb-8 text-5xl font-bold">{slide.title}</h1>
            <div className="flex gap-8 items-start">
              <div className="flex-1 whitespace-pre-wrap text-2xl leading-relaxed">
                {slide.body}
              </div>
              {slide.imageDataUrl && (
                <img
                  src={slide.imageDataUrl}
                  alt="Slide"
                  className="max-h-[60vh] w-2/5 rounded-2xl object-contain"
                />
              )}
            </div>
          </div>

          <div className="absolute bottom-6 flex items-center gap-4 rounded-full bg-black/35 px-4 py-2 text-sm text-white">
            <button
              type="button"
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              className="cursor-pointer"
            >
              <ChevronLeft size={18} />
            </button>
            <span>
              {activeIdx + 1} / {data.slides.length}
            </span>
            <button
              type="button"
              onClick={() => setActiveIdx((i) => Math.min(data.slides.length - 1, i + 1))}
              className="cursor-pointer"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
