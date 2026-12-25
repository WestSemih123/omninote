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
  Type,
  Table2,
} from 'lucide-react';
import { db } from '../../db/database';
import type {
  Note,
  PresentationData,
  SlideChartData,
  SlideElement,
  SlideItem,
} from '../../types';

const SLIDE_BG_PRESETS = [
  { bg: '#ffffff', text: '#111827' },
  { bg: '#b80000', text: '#ffffff' },
  { bg: '#18181b', text: '#fafafa' },
  { bg: '#1e1b4b', text: '#f8fafc' },
  { bg: '#0f172a', text: '#f8fafc' },
  { bg: '#fbf8f3', text: '#2c251d' },
  { bg: '#064e3b', text: '#ecfdf5' },
];

function parsePres(raw: string): PresentationData {
  try {
    const p = JSON.parse(raw) as PresentationData;
    if (p?.slides?.length > 0) return p;
  } catch {
    // fallback
  }
  return {
    slideWidth: 960,
    slideHeight: 540,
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

// High-fidelity SVG Chart renderer for PowerPoint charts (Bar, Stacked Bar, Line, Pie)
const SlideChartSvg: React.FC<{ chart: SlideChartData }> = ({ chart }) => {
  const { chartType, categories, series, title } = chart;
  const W = 680;
  const H = 360;
  const padL = 56;
  const padR = 20;
  const padT = title ? 34 : 18;
  const padB = 64;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  if (chartType === 'pie') {
    const vals = series[0]?.values ?? [];
    const total = Math.max(0.0001, vals.reduce((a, b) => a + Math.abs(b), 0));
    const palette = ['#b80000', '#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#64748b'];
    let angle = -Math.PI / 2;
    const cx = 200;
    const cy = 180;
    const r = 115;
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
        {title && (
          <text x={W / 2} y={20} textAnchor="middle" fontSize="15" fontWeight="700" fill="#111827">
            {title}
          </text>
        )}
        {vals.map((v, i) => {
          const slice = (Math.abs(v) / total) * Math.PI * 2;
          const a0 = angle;
          angle += slice;
          const x1 = cx + r * Math.cos(a0);
          const y1 = cy + r * Math.sin(a0);
          const x2 = cx + r * Math.cos(angle);
          const y2 = cy + r * Math.sin(angle);
          const large = slice > Math.PI ? 1 : 0;
          const col = palette[i % palette.length];
          return (
            <g key={i}>
              <path d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`} fill={col} />
              <rect x={365} y={48 + i * 24} width={12} height={12} rx={2} fill={col} />
              <text x={384} y={59 + i * 24} fontSize="12" fill="#111827">
                {categories[i] || `Dilim ${i + 1}`}: {v} ({Math.round((Math.abs(v) / total) * 100)}%)
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  // Compute Y range (supports negative values & stacked sums!)
  let minVal = 0;
  let maxVal = 0;
  for (let ci = 0; ci < categories.length; ci++) {
    if (chartType === 'stackedBar') {
      let posSum = 0;
      let negSum = 0;
      for (const s of series) {
        const v = s.values[ci] ?? 0;
        if (v >= 0) posSum += v;
        else negSum += v;
      }
      if (posSum > maxVal) maxVal = posSum;
      if (negSum < minVal) minVal = negSum;
    } else {
      for (const s of series) {
        const v = s.values[ci] ?? 0;
        if (v > maxVal) maxVal = v;
        if (v < minVal) minVal = v;
      }
    }
  }
  if (maxVal === minVal) maxVal = minVal + 10;
  const span = maxVal - minVal;
  const yToPx = (val: number) => padT + ((maxVal - val) / span) * plotH;
  const zeroY = yToPx(0);

  const ticks = 5;
  const tickValues = Array.from({ length: ticks + 1 }, (_, i) => minVal + (span / ticks) * i);
  const slotW = plotW / Math.max(1, categories.length);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
      {title && (
        <text x={W / 2} y={20} textAnchor="middle" fontSize="15" fontWeight="700" fill="#111827">
          {title}
        </text>
      )}

      {/* Plot border & horizontal gridlines */}
      <rect x={padL} y={padT} width={plotW} height={plotH} fill="#ffffff" stroke="#94a3b8" strokeWidth={1} />
      {tickValues.map((tv, i) => {
        const y = yToPx(tv);
        return (
          <g key={i}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#cbd5e1" strokeWidth={0.8} />
            <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#334155">
              {Number(tv.toFixed(1))}
            </text>
          </g>
        );
      })}
      {/* Zero baseline */}
      <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="#0f172a" strokeWidth={1.3} />

      {/* Stacked Bar or Clustered Bar */}
      {(chartType === 'stackedBar' || chartType === 'bar') &&
        categories.map((cat, ci) => {
          const baseX = padL + ci * slotW;
          const barW =
            chartType === 'stackedBar'
              ? Math.min(42, slotW * 0.62)
              : Math.min(28, (slotW * 0.72) / Math.max(1, series.length));

          let posAcc = 0;
          let negAcc = 0;

          return (
            <g key={ci}>
              {series.map((s, si) => {
                const v = s.values[ci] ?? 0;
                if (v === 0) return null;

                let x = baseX + (slotW - barW) / 2;
                let yTop = zeroY;
                let yBot = zeroY;

                if (chartType === 'stackedBar') {
                  if (v >= 0) {
                    yBot = yToPx(posAcc);
                    posAcc += v;
                    yTop = yToPx(posAcc);
                  } else {
                    yTop = yToPx(negAcc);
                    negAcc += v;
                    yBot = yToPx(negAcc);
                  }
                } else {
                  x = baseX + (slotW - barW * series.length) / 2 + si * barW;
                  yTop = v >= 0 ? yToPx(v) : zeroY;
                  yBot = v >= 0 ? zeroY : yToPx(v);
                }

                const rectH = Math.max(1, Math.abs(yBot - yTop));
                return (
                  <g key={si}>
                    <rect
                      x={x}
                      y={Math.min(yTop, yBot)}
                      width={barW}
                      height={rectH}
                      fill={s.color}
                      stroke="#ffffff"
                      strokeWidth={0.5}
                    />
                    {rectH > 15 && (
                      <text
                        x={x + barW / 2}
                        y={Math.min(yTop, yBot) + rectH / 2 + 3.5}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="600"
                        fill="#ffffff"
                      >
                        {Number(v.toFixed(1))}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* X-axis category label */}
              <text
                x={baseX + slotW / 2}
                y={padT + plotH + 16}
                textAnchor="middle"
                fontSize="10"
                fill="#1e293b"
              >
                {cat.length > 10 ? `${cat.slice(0, 9)}…` : cat}
              </text>
            </g>
          );
        })}

      {/* Line Chart */}
      {chartType === 'line' &&
        series.map((s, si) => (
          <g key={si}>
            <polyline
              fill="none"
              stroke={s.color}
              strokeWidth={2.5}
              points={categories
                .map((_, ci) => {
                  const x = padL + ci * slotW + slotW / 2;
                  const y = yToPx(s.values[ci] ?? 0);
                  return `${x},${y}`;
                })
                .join(' ')}
            />
            {categories.map((cat, ci) => {
              const x = padL + ci * slotW + slotW / 2;
              const y = yToPx(s.values[ci] ?? 0);
              return (
                <g key={ci}>
                  <circle cx={x} cy={y} r={4} fill={s.color} />
                  {si === 0 && (
                    <text x={x} y={padT + plotH + 16} textAnchor="middle" fontSize="10" fill="#1e293b">
                      {cat.slice(0, 10)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        ))}

      {/* Legend */}
      <g transform={`translate(${padL}, ${H - 18})`}>
        {series.map((s, si) => (
          <g key={si} transform={`translate(${si * 150}, 0)`}>
            <rect x={0} y={-9} width={10} height={10} fill={s.color} />
            <text x={15} y={0} fontSize="11" fill="#1e293b">
              {s.name.slice(0, 20)}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
};

// Visual Slide Stage (used in Editor, Thumbnails, and Fullscreen Slideshow)
const SlideCanvasStage: React.FC<{
  slide: SlideItem;
  aspectRatio: number;
  editable?: boolean;
  isThumbnail?: boolean;
  onUpdateElement?: (elId: string, patch: Partial<SlideElement>) => void;
  onDeleteElement?: (elId: string) => void;
  onUpdateSimple?: (patch: Partial<SlideItem>) => void;
}> = ({
  slide,
  aspectRatio,
  editable = false,
  isThumbnail = false,
  onUpdateElement,
  onDeleteElement,
  onUpdateSimple,
}) => {
  const hasRichElements = Array.isArray(slide.elements) && slide.elements.length > 0;

  if (!hasRichElements) {
    // Simple editable slide (created from scratch)
    return (
      <div
        className="relative flex w-full flex-col overflow-hidden rounded-xl border shadow-xl"
        style={{
          aspectRatio: String(aspectRatio),
          backgroundColor: slide.bgColor,
          color: slide.textColor,
          borderColor: 'var(--border)',
          padding: isThumbnail ? '8px' : '6% 7%',
        }}
      >
        {editable ? (
          <>
            <input
              type="text"
              value={slide.title}
              onChange={(e) => onUpdateSimple?.({ title: e.target.value })}
              placeholder="Slayt Başlığı"
              className="mb-3 w-full bg-transparent text-2xl sm:text-4xl font-bold outline-none placeholder:opacity-40"
              style={{ color: slide.textColor }}
            />
            <div className="flex flex-1 gap-5 min-h-0">
              <textarea
                value={slide.body}
                onChange={(e) => onUpdateSimple?.({ body: e.target.value })}
                placeholder="Slayt içeriğini buraya yaz..."
                className="flex-1 resize-none bg-transparent text-base sm:text-xl leading-relaxed outline-none placeholder:opacity-40"
                style={{ color: slide.textColor }}
              />
              {slide.imageDataUrl && (
                <div className="relative w-2/5 shrink-0">
                  <img src={slide.imageDataUrl} alt="Slide" className="h-full w-full rounded-lg object-contain" />
                  <button
                    type="button"
                    onClick={() => onUpdateSimple?.({ imageDataUrl: undefined })}
                    className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className={`font-bold truncate ${isThumbnail ? 'text-[9px]' : 'text-4xl mb-6'}`}>
              {slide.title}
            </div>
            <div className={`whitespace-pre-wrap ${isThumbnail ? 'text-[7px] line-clamp-3 opacity-80' : 'text-2xl leading-relaxed'}`}>
              {slide.body}
            </div>
          </>
        )}
      </div>
    );
  }

  // Full OOXML Positioned Slide Canvas (preserves backgrounds, logos, charts, tables, images, text!)
  return (
    <div
      className="relative w-full overflow-hidden rounded-xl border shadow-xl select-none"
      style={{
        aspectRatio: String(aspectRatio),
        backgroundColor: slide.bgColor,
        color: slide.textColor,
        borderColor: 'var(--border)',
      }}
    >
      {slide.elements!.map((el) => (
        <div
          key={el.id}
          className="group absolute overflow-hidden"
          style={{
            left: `${el.x}%`,
            top: `${el.y}%`,
            width: `${el.w}%`,
            height: `${el.h}%`,
            backgroundColor: el.kind === 'shape' || el.kind === 'text' ? el.fillColor : undefined,
          }}
        >
          {editable && !isThumbnail && (
            <button
              type="button"
              onClick={() => onDeleteElement?.(el.id)}
              title="Öğeyi sil"
              className="absolute right-1 top-1 z-20 hidden rounded bg-black/65 p-0.5 text-white group-hover:flex cursor-pointer"
            >
              <X size={11} />
            </button>
          )}

          {el.kind === 'image' && el.src && (
            <img
              src={el.src}
              alt="Slide graphic"
              className="h-full w-full object-contain"
              draggable={false}
            />
          )}

          {el.kind === 'chart' && el.chart && (
            <div className="h-full w-full bg-white/95 rounded p-1">
              <SlideChartSvg chart={el.chart} />
            </div>
          )}

          {el.kind === 'table' && el.tableRows && (
            <div className="h-full w-full overflow-auto">
              <table className="h-full w-full border-collapse" style={{ fontSize: isThumbnail ? '4px' : '13px' }}>
                <tbody>
                  {el.tableRows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className="border border-white/60 px-2 py-1"
                          style={{
                            backgroundColor:
                              cell.bgColor ||
                              (ri === 0 ? '#b80000' : ri % 2 === 1 ? '#e8cccc' : '#f4e6e6'),
                            color: cell.textColor || (ri === 0 ? '#ffffff' : '#111827'),
                            fontWeight: cell.bold ? 700 : 400,
                          }}
                        >
                          {editable && !isThumbnail ? (
                            <input
                              type="text"
                              value={cell.text}
                              onChange={(e) => {
                                const nextRows = el.tableRows!.map((r, rIdx) =>
                                  rIdx === ri
                                    ? r.map((c, cIdx) => (cIdx === ci ? { ...c, text: e.target.value } : c))
                                    : r
                                );
                                onUpdateElement?.(el.id, { tableRows: nextRows });
                              }}
                              className="w-full bg-transparent outline-none"
                              style={{ color: 'inherit', fontWeight: 'inherit' }}
                            />
                          ) : (
                            cell.text
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {el.kind === 'text' && el.paragraphs && (
            <div className="h-full w-full overflow-hidden flex flex-col justify-start">
              {editable && !isThumbnail ? (
                <textarea
                  value={el.paragraphs.map((p) => (p.bullet ? `• ${p.text}` : p.text)).join('\n')}
                  onChange={(e) => {
                    const lines = e.target.value.split('\n');
                    const base = el.paragraphs![0];
                    const updated = lines.map((line, idx) => ({
                      ...(el.paragraphs![idx] ?? base),
                      text: line.replace(/^•\s*/, ''),
                      bullet: line.startsWith('• '),
                    }));
                    onUpdateElement?.(el.id, { paragraphs: updated });
                  }}
                  className="h-full w-full resize-none bg-transparent outline-none leading-snug"
                  style={{
                    color: el.paragraphs[0]?.color || slide.textColor,
                    fontWeight: el.paragraphs[0]?.bold ? 700 : 400,
                    fontSize: `${Math.max(11, Math.min(34, (el.paragraphs[0]?.fontSize ?? 18) * 0.85))}px`,
                    textAlign: el.paragraphs[0]?.align || 'left',
                  }}
                />
              ) : (
                el.paragraphs.map((p, pi) => (
                  <div
                    key={pi}
                    style={{
                      color: p.color || slide.textColor,
                      fontWeight: p.bold ? 700 : 400,
                      fontStyle: p.italic ? 'italic' : 'normal',
                      textAlign: p.align || 'left',
                      fontSize: isThumbnail
                        ? `${Math.max(4, Math.min(9, (p.fontSize ?? 16) * 0.22))}px`
                        : `${Math.max(12, Math.min(40, (p.fontSize ?? 18) * 0.95))}px`,
                      lineHeight: 1.3,
                    }}
                  >
                    {p.bullet ? `• ${p.text}` : p.text}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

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
  const aspectRatio = (data.slideWidth ?? 960) / Math.max(1, data.slideHeight ?? 540);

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
    void persist({ ...data, slides: nextSlides });
  };

  const updateElement = (elId: string, patch: Partial<SlideElement>) => {
    const nextEls = (slide.elements ?? []).map((el) => (el.id === elId ? { ...el, ...patch } : el));
    updateSlide({ elements: nextEls });
  };

  const deleteElement = (elId: string) => {
    const nextEls = (slide.elements ?? []).filter((el) => el.id !== elId);
    updateSlide({ elements: nextEls });
  };

  const addTextBox = () => {
    const el: SlideElement = {
      id: crypto.randomUUID(),
      kind: 'text',
      x: 10,
      y: 25,
      w: 75,
      h: 22,
      paragraphs: [{ text: 'Yeni metin kutusu', fontSize: 22, color: slide.textColor, bold: false }],
    };
    updateSlide({ elements: [...(slide.elements ?? []), el] });
  };

  const addTableElement = () => {
    const el: SlideElement = {
      id: crypto.randomUUID(),
      kind: 'table',
      x: 8,
      y: 26,
      w: 84,
      h: 48,
      tableRows: [
        [
          { text: 'Sütun A', bgColor: '#b80000', textColor: '#ffffff', bold: true },
          { text: 'Sütun B', bgColor: '#b80000', textColor: '#ffffff', bold: true },
          { text: 'Sütun C', bgColor: '#b80000', textColor: '#ffffff', bold: true },
        ],
        [
          { text: 'Veri 1', bgColor: '#f4e6e6', textColor: '#111827' },
          { text: '100', bgColor: '#f4e6e6', textColor: '#111827' },
          { text: '200', bgColor: '#f4e6e6', textColor: '#111827' },
        ],
      ],
    };
    updateSlide({ elements: [...(slide.elements ?? []), el] });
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
    void persist({ ...data, slides: nextSlides });
    setActiveIdx(nextSlides.length - 1);
  };

  const deleteSlide = (idx: number) => {
    if (data.slides.length <= 1) return;
    const nextSlides = data.slides.filter((_, i) => i !== idx);
    void persist({ ...data, slides: nextSlides });
    setActiveIdx((i) => Math.min(i, nextSlides.length - 1));
  };

  const handleAddSlideImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (slide.elements && slide.elements.length > 0) {
          const el: SlideElement = {
            id: crypto.randomUUID(),
            kind: 'image',
            x: 15,
            y: 25,
            w: 70,
            h: 55,
            src: reader.result,
          };
          updateSlide({ elements: [...slide.elements, el] });
        } else {
          updateSlide({ imageDataUrl: reader.result });
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExportPptx = async () => {
    const pptx = new PptxGenJS();
    pptx.title = note.title || 'OmniNote Presentation';
    const slideWInches = 10;
    const slideHInches = Number((slideWInches / aspectRatio).toFixed(2));
    pptx.defineLayout({ name: 'CUSTOM', width: slideWInches, height: slideHInches });
    pptx.layout = 'CUSTOM';

    for (const s of data.slides) {
      const pSlide = pptx.addSlide();
      pSlide.background = { color: s.bgColor.replace('#', '') };

      if (s.elements && s.elements.length > 0) {
        for (const el of s.elements) {
          const x = (el.x / 100) * slideWInches;
          const y = (el.y / 100) * slideHInches;
          const w = (el.w / 100) * slideWInches;
          const h = (el.h / 100) * slideHInches;

          if (el.kind === 'image' && el.src) {
            pSlide.addImage({ data: el.src, x, y, w, h });
          } else if (el.kind === 'text' && el.paragraphs) {
            const txt = el.paragraphs.map((p) => (p.bullet ? `• ${p.text}` : p.text)).join('\n');
            pSlide.addText(txt, {
              x,
              y,
              w,
              h,
              fontSize: el.paragraphs[0]?.fontSize ?? 18,
              bold: el.paragraphs[0]?.bold,
              color: (el.paragraphs[0]?.color || s.textColor).replace('#', ''),
              valign: 'top',
            });
          } else if (el.kind === 'table' && el.tableRows) {
            const rows = el.tableRows.map((r) =>
              r.map((c) => ({
                text: c.text,
                options: {
                  fill: c.bgColor ? { color: c.bgColor.replace('#', '') } : undefined,
                  color: c.textColor ? c.textColor.replace('#', '') : undefined,
                  bold: c.bold,
                },
              }))
            );
            pSlide.addTable(rows, { x, y, w, h });
          }
        }
      } else {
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
      }
      if (s.notes) pSlide.addNotes(s.notes);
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
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={addSlide}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Plus size={13} /> Yeni Slayt
          </button>

          <button
            type="button"
            onClick={addTextBox}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Type size={13} /> Metin
          </button>

          <button
            type="button"
            onClick={addTableElement}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Table2 size={13} /> Tablo
          </button>

          <label
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <ImageIcon size={13} /> Görsel
            <input type="file" accept="image/*" className="hidden" onChange={handleAddSlideImage} />
          </label>

          <div className="ml-1 flex items-center gap-1">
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

      {/* Main Split: Visual Thumbnails + Slide Editor */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Visual Thumbnail Strip */}
        <div
          className="w-48 shrink-0 overflow-y-auto border-r p-2.5 space-y-2.5"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        >
          {data.slides.map((s, idx) => {
            const active = idx === activeIdx;
            return (
              <div
                key={s.id}
                onClick={() => setActiveIdx(idx)}
                className="group relative rounded-xl p-1 cursor-pointer transition-all"
                style={{
                  outline: active ? '2px solid var(--accent)' : '1px solid var(--border)',
                }}
              >
                <div className="mb-1 flex items-center justify-between px-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="font-bold">Slayt {idx + 1}</span>
                  {data.slides.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSlide(idx);
                      }}
                      className="opacity-0 group-hover:opacity-100 hover:text-[var(--danger)]"
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
                <SlideCanvasStage slide={s} aspectRatio={aspectRatio} isThumbnail />
              </div>
            );
          })}
        </div>

        {/* Center Slide Stage + Speaker Notes */}
        <div
          className="flex flex-1 flex-col items-center justify-between overflow-y-auto p-6 gap-4"
          style={{ backgroundColor: 'var(--bg-tertiary)' }}
        >
          <div className="w-full max-w-4xl">
            <SlideCanvasStage
              slide={slide}
              aspectRatio={aspectRatio}
              editable
              onUpdateElement={updateElement}
              onDeleteElement={deleteElement}
              onUpdateSimple={updateSlide}
            />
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
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black p-6">
          <button
            type="button"
            onClick={() => setPresenting(false)}
            className="absolute right-6 top-6 z-20 rounded-xl bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={20} />
          </button>

          <div className="w-full max-w-6xl">
            <SlideCanvasStage slide={slide} aspectRatio={aspectRatio} />
          </div>

          <div className="mt-4 flex items-center gap-4 rounded-full bg-white/15 px-4 py-2 text-sm text-white">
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
