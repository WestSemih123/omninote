import React, { useEffect, useRef, useState } from 'react';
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

function formatChartNumber(val: number, numFmt?: string, forAxis = false): string {
  const isCurrency = Boolean(numFmt && numFmt.includes('$'));
  const isPercent = Boolean(numFmt && numFmt.includes('%'));
  const useParensNeg = Boolean(numFmt && numFmt.includes('('));

  if (isPercent) {
    return `${(val * 100).toFixed(0)}%`;
  }
  const abs = Math.abs(val);
  const decimals = numFmt && numFmt.includes('.0') ? 1 : Number.isInteger(val) ? 0 : 1;
  const formatted = abs.toFixed(decimals);
  if (isCurrency) {
    if (val < 0) {
      return forAxis && useParensNeg ? `($${formatted})` : `-$${formatted}`;
    }
    return `$${formatted}`;
  }
  return val < 0 ? `-${formatted}` : formatted;
}

function isDarkChartColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.62;
}

function niceAxisStep(rawStep: number): number {
  if (rawStep <= 0 || !Number.isFinite(rawStep)) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  if (norm <= 1) return 1 * mag;
  if (norm <= 2) return 2 * mag;
  if (norm <= 2.5) return 2.5 * mag;
  if (norm <= 5) return 5 * mag;
  return 10 * mag;
}

// High-fidelity SVG Chart renderer (Bar, Stacked Bar with totals & currency, Horizontal Bar, Line, Pie)
const SlideChartSvg: React.FC<{ chart: SlideChartData }> = ({ chart }) => {
  const { chartType, categories, series, title, numFmt, showDataLabels, showStackedTotals } = chart;
  const W = 720;
  const H = 380;
  const padL = 62;
  const padR = 20;
  const padT = title ? 36 : 24;
  const padB = 72;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  if (chartType === 'pie') {
    const vals = series[0]?.values ?? [];
    const total = Math.max(0.0001, vals.reduce((a, b) => a + Math.abs(b), 0));
    const palette = ['#b80000', '#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#64748b'];
    let angle = -Math.PI / 2;
    const cx = 210;
    const cy = 190;
    const r = 120;
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
        {title && (
          <text x={W / 2} y={22} textAnchor="middle" fontSize="15" fontWeight="700" fill="#111827">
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
          const col = series[0]?.pointColors?.[i] || palette[i % palette.length];
          return (
            <g key={i}>
              <path d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`} fill={col} />
              <rect x={375} y={48 + i * 24} width={12} height={12} rx={2} fill={col} />
              <text x={394} y={59 + i * 24} fontSize="12" fill="#111827">
                {categories[i] || `Slice ${i + 1}`}: {formatChartNumber(v, numFmt)} ({Math.round((Math.abs(v) / total) * 100)}%)
              </text>
            </g>
          );
        })}
      </svg>
    );
  }

  let minVal = chart.yMin ?? 0;
  let maxVal = chart.yMax ?? 0;
  if (chart.yMin === undefined || chart.yMax === undefined) {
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
  }
  if (maxVal === minVal) maxVal = minVal + 10;

  let step = chart.yMajorUnit && chart.yMajorUnit > 0 ? chart.yMajorUnit : niceAxisStep((maxVal - minVal) / 5);
  if (chart.yMax === undefined) {
    maxVal = Math.ceil((maxVal * 1.08) / step) * step;
  }
  if (chart.yMin === undefined && minVal < 0) {
    minVal = Math.floor((minVal * 1.08) / step) * step;
  }
  if (chart.yMajorUnit === undefined) {
    step = niceAxisStep((maxVal - minVal) / 5);
    if (chart.yMax === undefined) maxVal = Math.ceil(maxVal / step) * step;
    if (chart.yMin === undefined && minVal < 0) minVal = Math.floor(minVal / step) * step;
  }

  const span = Math.max(0.0001, maxVal - minVal);
  const yToPx = (val: number) => padT + ((maxVal - val) / span) * plotH;
  const zeroY = yToPx(0);

  let tickValues: number[] = [];
  if (step > 0 && span / step <= 16) {
    for (let v = minVal; v <= maxVal + step * 0.01; v += step) {
      tickValues.push(Number(v.toFixed(4)));
    }
  } else {
    const ticks = 5;
    tickValues = Array.from({ length: ticks + 1 }, (_, i) => minVal + (span / ticks) * i);
  }

  const slotW = plotW / Math.max(1, categories.length);
  const plotBg = chart.plotBgColor || '#ffffff';
  const plotBorder = chart.plotBorderColor || '#64748b';
  const gridColor = chart.gridlineColor || '#94a3b8';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full">
      {title && (
        <text x={W / 2} y={22} textAnchor="middle" fontSize="15" fontWeight="700" fill="#111827">
          {title}
        </text>
      )}

      {/* Plot area border & horizontal gridlines */}
      <rect x={padL} y={padT} width={plotW} height={plotH} fill={plotBg} stroke={plotBorder} strokeWidth={1} />
      {tickValues.map((tv, i) => {
        const y = yToPx(tv);
        return (
          <g key={i}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke={gridColor} strokeWidth={0.65} strokeOpacity={0.55} />
            <text x={padL - 7} y={y + 4} textAnchor="end" fontSize="11" fill="#1e293b">
              {formatChartNumber(tv, numFmt, true)}
            </text>
          </g>
        );
      })}
      <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="#0f172a" strokeWidth={1.3} />

      {/* Vertical Bars (Stacked or Clustered) */}
      {(chartType === 'stackedBar' || chartType === 'bar' || chartType === 'horizontalBar') &&
        categories.map((cat, ci) => {
          const baseX = padL + ci * slotW;
          const barW =
            chartType === 'stackedBar'
              ? Math.min(40, slotW * 0.58)
              : Math.min(28, (slotW * 0.72) / Math.max(1, series.length));

          let posAcc = 0;
          let negAcc = 0;
          let nonZeroPosCount = 0;

          const barEls = series.map((s, si) => {
            const v = s.values[ci] ?? 0;
            if (v === 0) return null;
            if (v > 0) nonZeroPosCount++;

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
            const barFill = s.pointColors?.[ci] || s.color;
            const barStroke = s.strokeColor || 'none';
            const labelFill = s.dataLabelColor || (isDarkChartColor(barFill) ? '#ffffff' : '#111827');

            return (
              <g key={si}>
                <rect
                  x={x}
                  y={Math.min(yTop, yBot)}
                  width={barW}
                  height={rectH}
                  fill={barFill}
                  stroke={barStroke}
                  strokeWidth={s.strokeColor ? 0.7 : 0}
                />
                {showDataLabels !== false && rectH >= 11 && (
                  <text
                    x={x + barW / 2}
                    y={Math.min(yTop, yBot) + rectH / 2 + (rectH < 14 ? 3 : 3.5)}
                    textAnchor="middle"
                    fontSize={rectH < 14 ? '8.5' : '10'}
                    fontWeight="600"
                    fill={labelFill}
                  >
                    {formatChartNumber(v, numFmt)}
                  </text>
                )}
              </g>
            );
          });

          const catLines = cat.split('\n');

          return (
            <g key={ci}>
              {barEls}

              {/* Stacked Total Label Above Bar (e.g. $7.0, $6.3, $7.4, $5.7!) */}
              {chartType === 'stackedBar' && showStackedTotals && nonZeroPosCount >= 2 && posAcc > 0 && (
                <text
                  x={baseX + slotW / 2}
                  y={yToPx(posAcc) - 5}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#0f172a"
                >
                  {formatChartNumber(posAcc, numFmt)}
                </text>
              )}

              {/* Multi-line X-axis category label (e.g. "2012" + "(Proj)") */}
              {catLines.map((line, li) => (
                <text
                  key={li}
                  x={baseX + slotW / 2}
                  y={padT + plotH + 16 + li * 13}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="#1e293b"
                >
                  {line.length > 12 ? `${line.slice(0, 11)}…` : line}
                </text>
              ))}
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
                  <circle cx={x} cy={y} r={4} fill={s.pointColors?.[ci] || s.color} />
                  {si === 0 && (
                    <text x={x} y={padT + plotH + 16} textAnchor="middle" fontSize="10.5" fill="#1e293b">
                      {cat.slice(0, 10)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        ))}

      {/* Bottom Legend */}
      <g transform={`translate(${padL + 30}, ${H - 14})`}>
        {series.map((s, si) => (
          <g key={si} transform={`translate(${si * 175}, 0)`}>
            <rect
              x={0}
              y={-9}
              width={10}
              height={10}
              fill={s.color}
              stroke={s.strokeColor || '#334155'}
              strokeWidth={0.5}
            />
            <text x={15} y={0} fontSize="11.5" fill="#1e293b">
              {s.name.slice(0, 24)}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
};

// Renders PowerPoint OOXML preset geometries (rtTriangle, snip2DiagRect, ellipse, roundRect, line, etc.)
// with aspect-accurate vector SVG paths!
const SlideShapeSvg: React.FC<{
  el: SlideElement;
  slideWidth: number;
  slideHeight: number;
}> = ({ el, slideWidth, slideHeight }) => {
  const pxW = Math.max(1, (el.w / 100) * slideWidth);
  const pxH = Math.max(1, (el.h / 100) * slideHeight);
  const minDim = Math.min(pxW, pxH);
  const fill = el.fillColor || 'none';
  const hasExplicitStroke = Boolean(el.strokeColor);
  // Subtle same-color 0.75px stroke eliminates hairline subpixel gaps between touching PowerPoint polygons
  const stroke = el.strokeColor || (fill !== 'none' ? fill : 'none');
  const sw = hasExplicitStroke ? (el.strokeWidth ?? 1.5) : (fill !== 'none' ? 0.75 : 0);
  const st = el.shapeType || 'rect';
  const adj = el.shapeAdjusts ?? [];

  if (st === 'line') {
    const isHorizontal = pxH <= 2 || pxW >= pxH * 5;
    return (
      <svg viewBox={`0 0 ${pxW} ${Math.max(2, pxH)}`} className="h-full w-full overflow-visible">
        <line
          x1={0}
          y1={isHorizontal ? Math.max(1, pxH / 2) : 0}
          x2={isHorizontal ? pxW : Math.max(1, pxW / 2)}
          y2={isHorizontal ? Math.max(1, pxH / 2) : pxH}
          stroke={stroke !== 'none' ? stroke : fill}
          strokeWidth={Math.max(1, sw)}
        />
      </svg>
    );
  }

  let shapeNode: React.ReactNode;
  if (st === 'ellipse') {
    shapeNode = (
      <ellipse
        cx={pxW / 2}
        cy={pxH / 2}
        rx={pxW / 2}
        ry={pxH / 2}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw}
      />
    );
  } else if (st === 'roundRect') {
    const r = minDim * (adj[0] ?? 0.16667);
    shapeNode = (
      <rect x={0} y={0} width={pxW} height={pxH} rx={r} ry={r} fill={fill} stroke={stroke} strokeWidth={sw} />
    );
  } else if (st === 'rtTriangle') {
    // ECMA-376 rtTriangle: (0,0) -> (w,h) -> (0,h)
    shapeNode = (
      <polygon points={`0,0 ${pxW},${pxH} 0,${pxH}`} fill={fill} stroke={stroke} strokeWidth={sw} />
    );
  } else if (st === 'triangle') {
    const apex = pxW * (adj[0] ?? 0.5);
    shapeNode = (
      <polygon points={`${apex},0 ${pxW},${pxH} 0,${pxH}`} fill={fill} stroke={stroke} strokeWidth={sw} />
    );
  } else if (st === 'snip2DiagRect') {
    // ECMA-376 snip2DiagRect: adj1 (default 0) = top-left & bottom-right; adj2 (default 1/6) = top-right & bottom-left
    const c1 = minDim * (adj[0] ?? 0);
    const c2 = minDim * (adj[1] ?? 0.16667);
    const pts = [
      `${c1},0`,
      `${pxW - c2},0`,
      `${pxW},${c2}`,
      `${pxW},${pxH - c1}`,
      `${pxW - c1},${pxH}`,
      `${c2},${pxH}`,
      `0,${pxH - c2}`,
      `0,${c1}`,
    ].join(' ');
    shapeNode = <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={sw} />;
  } else if (st === 'snip1Rect') {
    const c = minDim * (adj[0] ?? 0.16667);
    const pts = `0,0 ${pxW - c},0 ${pxW},${c} ${pxW},${pxH} 0,${pxH}`;
    shapeNode = <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={sw} />;
  } else if (st === 'snip2SameRect') {
    const c1 = minDim * (adj[0] ?? 0.16667);
    const c2 = minDim * (adj[1] ?? 0);
    const pts = `${c1},0 ${pxW - c1},0 ${pxW},${c1} ${pxW},${pxH - c2} ${pxW - c2},${pxH} ${c2},${pxH} 0,${pxH - c2} 0,${c1}`;
    shapeNode = <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={sw} />;
  } else if (st === 'diamond') {
    shapeNode = (
      <polygon
        points={`${pxW / 2},0 ${pxW},${pxH / 2} ${pxW / 2},${pxH} 0,${pxH / 2}`}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw}
      />
    );
  } else if (st === 'parallelogram') {
    const dx = minDim * (adj[0] ?? 0.25);
    shapeNode = (
      <polygon
        points={`${dx},0 ${pxW},0 ${pxW - dx},${pxH} 0,${pxH}`}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw}
      />
    );
  } else if (st === 'trapezoid') {
    const dx = minDim * (adj[0] ?? 0.25);
    shapeNode = (
      <polygon
        points={`${dx},0 ${pxW - dx},0 ${pxW},${pxH} 0,${pxH}`}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw}
      />
    );
  } else if (st === 'rightArrow') {
    const head = Math.min(pxW * 0.4, minDim * 0.5);
    const shaftT = pxH * 0.25;
    const shaftB = pxH * 0.75;
    shapeNode = (
      <polygon
        points={`0,${shaftT} ${pxW - head},${shaftT} ${pxW - head},0 ${pxW},${pxH / 2} ${pxW - head},${pxH} ${pxW - head},${shaftB} 0,${shaftB}`}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw}
      />
    );
  } else {
    shapeNode = <rect x={0} y={0} width={pxW} height={pxH} fill={fill} stroke={stroke} strokeWidth={sw} />;
  }

  return (
    <svg viewBox={`0 0 ${pxW} ${pxH}`} preserveAspectRatio="none" className="h-full w-full block">
      {shapeNode}
    </svg>
  );
};

// Proportionally Scaled Visual Slide Stage (960px reference canvas scaled smoothly to any container!)
const SlideCanvasStage: React.FC<{
  slide: SlideItem;
  slideWidth: number;
  slideHeight: number;
  editable?: boolean;
  isThumbnail?: boolean;
  onUpdateElement?: (elId: string, patch: Partial<SlideElement>) => void;
  onDeleteElement?: (elId: string) => void;
  onUpdateSimple?: (patch: Partial<SlideItem>) => void;
}> = ({
  slide,
  slideWidth,
  slideHeight,
  editable = false,
  isThumbnail = false,
  onUpdateElement,
  onDeleteElement,
  onUpdateSimple,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [editingElId, setEditingElId] = useState<string | null>(null);

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / slideWidth);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [slideWidth]);

  const hasRichElements = Array.isArray(slide.elements) && slide.elements.length > 0;
  const aspectRatio = slideWidth / Math.max(1, slideHeight);

  const bgStyle: React.CSSProperties = {
    backgroundColor: slide.bgColor,
    backgroundImage: slide.bgImage
      ? `url(${slide.bgImage})`
      : slide.bgGradient || undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    color: slide.textColor,
  };

  if (!hasRichElements) {
    return (
      <div
        ref={outerRef}
        className="relative flex w-full flex-col overflow-hidden rounded-xl border shadow-xl"
        style={{
          ...bgStyle,
          aspectRatio: String(aspectRatio),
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

  return (
    <div
      ref={outerRef}
      className="relative w-full overflow-hidden rounded-xl border shadow-xl"
      style={{
        aspectRatio: String(aspectRatio),
        borderColor: 'var(--border)',
        backgroundColor: slide.bgColor,
      }}
    >
      {/* True Fixed-Resolution Slide Canvas (960 x H) CSS-scaled cleanly to container! */}
      <div
        style={{
          ...bgStyle,
          width: `${slideWidth}px`,
          height: `${slideHeight}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          fontFamily: "'Inter', Arial, Helvetica, sans-serif",
        }}
        className="relative overflow-hidden select-none"
        onClick={() => setEditingElId(null)}
      >
        {slide.elements!.map((el) => {
          const isEditing = editable && !isThumbnail && editingElId === el.id;
          const isVectorShape =
            el.kind === 'shape' && Boolean(el.shapeType && el.shapeType !== 'rect');
          const transforms: string[] = [];
          if (el.rotation) transforms.push(`rotate(${el.rotation}deg)`);
          if (el.flipH) transforms.push('scaleX(-1)');
          if (el.flipV) transforms.push('scaleY(-1)');
          const transformCss = transforms.length > 0 ? transforms.join(' ') : undefined;

          return (
            <div
              key={el.id}
              className="group absolute"
              style={{
                left: `${el.x}%`,
                top: `${el.y}%`,
                width: el.shapeType === 'line' && el.w === 0 ? '2px' : `${el.w}%`,
                height: el.shapeType === 'line' && el.h === 0 ? '2px' : `${el.h}%`,
                backgroundColor:
                  !isVectorShape && (el.kind === 'shape' || el.kind === 'text')
                    ? el.fillColor
                    : undefined,
                backgroundImage:
                  !isVectorShape && (el.kind === 'shape' || el.kind === 'text')
                    ? el.fillGradient
                    : undefined,
                border:
                  !isVectorShape && el.strokeColor
                    ? `${el.strokeWidth ?? 1.5}px solid ${el.strokeColor}`
                    : undefined,
                transform: transformCss,
              }}
              onClick={(e) => {
                if (editable && !isThumbnail && el.kind === 'text') {
                  e.stopPropagation();
                  setEditingElId(el.id);
                }
              }}
            >
              {editable && !isThumbnail && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteElement?.(el.id);
                  }}
                  title="Öğeyi sil"
                  className="absolute right-1 top-1 z-20 hidden rounded bg-black/65 p-1 text-white group-hover:flex cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}

              {isVectorShape && (
                <SlideShapeSvg el={el} slideWidth={slideWidth} slideHeight={slideHeight} />
              )}

              {el.kind === 'image' && el.src && (
                <img
                  src={el.src}
                  alt="Slide visual"
                  className="h-full w-full object-contain"
                  draggable={false}
                />
              )}

              {el.kind === 'chart' && el.chart && (
                <div className="h-full w-full bg-white/95 p-1">
                  <SlideChartSvg chart={el.chart} />
                </div>
              )}

              {el.kind === 'table' && el.tableRows && (
                <div className="h-full w-full overflow-hidden">
                  <table className="h-full w-full border-collapse table-fixed" style={{ fontSize: '18px' }}>
                    {el.colWidths && (
                      <colgroup>
                        {el.colWidths.map((cw, ci) => (
                          <col key={ci} style={{ width: `${cw}%` }} />
                        ))}
                      </colgroup>
                    )}
                    <tbody>
                      {el.tableRows.map((row, ri) => (
                        <tr key={ri}>
                          {row.map((cell, ci) => (
                            <td
                              key={ci}
                              colSpan={cell.colSpan}
                              rowSpan={cell.rowSpan}
                              className="border-2 border-white px-3 py-1.5"
                              style={{
                                backgroundColor:
                                  cell.bgColor ||
                                  (ri === 0 ? '#b80000' : ri % 2 === 1 ? '#e8cccc' : '#f4e6e6'),
                                color: cell.textColor || (ri === 0 ? '#ffffff' : '#111827'),
                                fontWeight: cell.bold ? 700 : 400,
                                textAlign: cell.align || (ri === 0 || ci > 0 ? 'center' : 'left'),
                              }}
                            >
                              {editable && !isThumbnail ? (
                                <input
                                  type="text"
                                  value={cell.text}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => {
                                    const nextRows = el.tableRows!.map((r, rIdx) =>
                                      rIdx === ri
                                        ? r.map((c, cIdx) => (cIdx === ci ? { ...c, text: e.target.value } : c))
                                        : r
                                    );
                                    onUpdateElement?.(el.id, { tableRows: nextRows });
                                  }}
                                  className="w-full bg-transparent outline-none"
                                  style={{
                                    color: 'inherit',
                                    fontWeight: 'inherit',
                                    textAlign: 'inherit',
                                  }}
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
                <div
                  className={`h-full w-full flex flex-col px-1 ${
                    el.valign === 'middle'
                      ? 'justify-center'
                      : el.valign === 'bottom'
                        ? 'justify-end'
                        : 'justify-start'
                  } ${editable && !isThumbnail ? 'hover:outline hover:outline-1 hover:outline-indigo-400/60 rounded cursor-text' : ''}`}
                >
                  {isEditing ? (
                    <textarea
                      autoFocus
                      value={el.paragraphs.map((p) => (p.bullet ? `• ${p.text}` : p.text)).join('\n')}
                      onBlur={() => setEditingElId(null)}
                      onChange={(e) => {
                        const lines = e.target.value.split('\n');
                        const base = el.paragraphs![0];
                        const updated = lines.map((line, idx) => {
                          const prev = el.paragraphs![idx] ?? base;
                          const clean = line.replace(/^•\s*/, '');
                          return {
                            ...prev,
                            text: clean,
                            bullet: line.startsWith('• '),
                            runs: [
                              {
                                text: clean,
                                bold: prev.bold,
                                italic: prev.italic,
                                fontSize: prev.fontSize,
                                color: prev.color,
                              },
                            ],
                          };
                        });
                        onUpdateElement?.(el.id, { paragraphs: updated });
                      }}
                      className="h-full w-full resize-none bg-transparent outline-none leading-snug"
                      style={{
                        color: el.paragraphs[0]?.color || slide.textColor,
                        fontWeight: el.paragraphs[0]?.bold ? 700 : 400,
                        fontSize: `${Math.round((el.paragraphs[0]?.fontSize ?? 18) * 1.25)}px`,
                        textAlign: el.paragraphs[0]?.align || 'left',
                      }}
                    />
                  ) : (
                    el.paragraphs.map((p, pi) => (
                      <div
                        key={pi}
                        style={{
                          textAlign: p.align || 'left',
                          paddingLeft: p.level ? `${p.level * 22}px` : undefined,
                          lineHeight: 1.32,
                          marginBottom: '6px',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {p.bullet && (
                          <span
                            style={{
                              color: p.runs?.[0]?.color || p.color || slide.textColor,
                              fontSize: `${Math.round((p.runs?.[0]?.fontSize ?? p.fontSize ?? 18) * 1.25)}px`,
                              marginRight: '4px',
                            }}
                          >
                            {p.bulletChar || '•'}
                          </span>
                        )}
                        {p.runs && p.runs.length > 0 ? (
                          p.runs.map((run, ri) => (
                            <span
                              key={ri}
                              style={{
                                color: run.color || p.color || slide.textColor,
                                fontWeight: run.bold ? 700 : 400,
                                fontStyle: run.italic ? 'italic' : 'normal',
                                textDecoration: run.underline ? 'underline' : 'none',
                                fontSize: `${Math.round((run.fontSize ?? p.fontSize ?? 18) * 1.25)}px`,
                              }}
                            >
                              {run.text}
                            </span>
                          ))
                        ) : (
                          <span
                            style={{
                              color: p.color || slide.textColor,
                              fontWeight: p.bold ? 700 : 400,
                              fontStyle: p.italic ? 'italic' : 'normal',
                              fontSize: `${Math.round((p.fontSize ?? 18) * 1.25)}px`,
                            }}
                          >
                            {p.text}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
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
  const slideWidth = data.slideWidth ?? 960;
  const slideHeight = data.slideHeight ?? 540;
  const aspectRatio = slideWidth / Math.max(1, slideHeight);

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
      paragraphs: [
        {
          text: 'Yeni metin kutusu',
          fontSize: 22,
          color: slide.textColor,
          bold: false,
          runs: [{ text: 'Yeni metin kutusu', fontSize: 22, color: slide.textColor, bold: false }],
        },
      ],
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
      colWidths: [40, 30, 30],
      tableRows: [
        [
          { text: 'Sütun A', bgColor: '#b80000', textColor: '#ffffff', bold: true, align: 'center' },
          { text: 'Sütun B', bgColor: '#b80000', textColor: '#ffffff', bold: true, align: 'center' },
          { text: 'Sütun C', bgColor: '#b80000', textColor: '#ffffff', bold: true, align: 'center' },
        ],
        [
          { text: 'Veri 1', bgColor: '#e8cccc', textColor: '#111827', align: 'left' },
          { text: '100', bgColor: '#e8cccc', textColor: '#111827', align: 'center' },
          { text: '200', bgColor: '#e8cccc', textColor: '#111827', align: 'center' },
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
                <SlideCanvasStage
                  slide={s}
                  slideWidth={slideWidth}
                  slideHeight={slideHeight}
                  isThumbnail
                />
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
              slideWidth={slideWidth}
              slideHeight={slideHeight}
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

          <div className="w-full max-w-5xl">
            <SlideCanvasStage
              slide={slide}
              slideWidth={slideWidth}
              slideHeight={slideHeight}
            />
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
