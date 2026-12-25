import React, { useEffect, useState } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

interface MindMapModalProps {
  title: string;
  headings: { id: string; level: number; text: string }[];
  onClose: () => void;
}

export const MindMapModal: React.FC<MindMapModalProps> = ({ title, headings, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const cx = 420;
  const cy = 260;
  const branches = headings.length > 0 ? headings : [{ id: 'empty', level: 1, text: 'Notuna başlıklar (H1/H2/H3) ekle!' }];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in"
      onClick={onClose}
    >
      <div
        className="flex h-[80vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border animate-scale-in"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b px-5 py-3" style={{ borderColor: 'var(--border)' }}>
          <h2 className="text-sm font-bold">🧠 Zihin Haritası — {title || 'İsimsiz'}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-auto p-4" style={{ backgroundColor: 'var(--bg-primary)' }}>
          <svg viewBox="0 0 840 520" className="h-full w-full">
            {branches.map((h, i) => {
              const angle = (i / branches.length) * Math.PI * 2 - Math.PI / 2;
              const dist = h.level === 1 ? 150 : h.level === 2 ? 195 : 225;
              const x = cx + Math.cos(angle) * dist;
              const y = cy + Math.sin(angle) * dist;
              return (
                <g key={h.id}>
                  <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--accent)" strokeWidth={h.level === 1 ? 2.4 : 1.5} opacity={0.65} />
                  <rect
                    x={x - 75}
                    y={y - 16}
                    width={150}
                    height={32}
                    rx={10}
                    fill="var(--bg-secondary)"
                    stroke="var(--border)"
                    strokeWidth={1.5}
                  />
                  <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--text-primary)">
                    {h.text.length > 22 ? `${h.text.slice(0, 20)}…` : h.text}
                  </text>
                </g>
              );
            })}

            <rect
              x={cx - 90}
              y={cy - 24}
              width={180}
              height={48}
              rx={16}
              fill="var(--accent)"
            />
            <text x={cx} y={cy + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--accent-text)">
              {(title || 'Not').slice(0, 22)}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
};

interface NoteSlideshowProps {
  title: string;
  html: string;
  onClose: () => void;
}

export const NoteSlideshowModal: React.FC<NoteSlideshowProps> = ({ title, html, onClose }) => {
  const rawSlides = html
    .split(/<hr\s*\/?>/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const slides = rawSlides.length > 0 ? rawSlides : [`<h1>${title}</h1>`];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ') setIdx((i) => Math.min(slides.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, slides.length]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-10"
      style={{ backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' }}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-6 top-6 rounded-xl border p-2 hover:bg-[var(--bg-hover)] cursor-pointer"
        style={{ borderColor: 'var(--border)' }}
      >
        <X size={20} />
      </button>

      <div
        className="omninote-prose w-full max-w-4xl rounded-3xl border p-10 shadow-2xl"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        dangerouslySetInnerHTML={{ __html: slides[idx] }}
      />

      <div
        className="mt-6 flex items-center gap-4 rounded-full border px-4 py-2 text-xs font-semibold"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
          className="cursor-pointer"
        >
          <ChevronLeft size={16} />
        </button>
        <span>
          {idx + 1} / {slides.length}
        </span>
        <button
          type="button"
          onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
          className="cursor-pointer"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
};
