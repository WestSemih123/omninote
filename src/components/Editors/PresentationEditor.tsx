import React, { useEffect, useRef, useState } from 'react';
import PptxGenJS from 'pptxgenjs';
import {
  Plus,
  Trash2,
  Play,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  X,
  Image as ImageIcon,
  Type,
  Table2,
  Shapes,
  BarChart3,
  Copy,
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Layers,
  RotateCw,
  Clock,
  FileText,
  Sparkles,
  LayoutTemplate,
  List,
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
// Supports direct drag-to-move, corner resize handle, selection outline, and double-click text editing!
const SlideCanvasStage: React.FC<{
  slide: SlideItem;
  slideWidth: number;
  slideHeight: number;
  editable?: boolean;
  isThumbnail?: boolean;
  selectedElId?: string | null;
  onSelectElement?: (elId: string | null) => void;
  onUpdateElement?: (elId: string, patch: Partial<SlideElement>) => void;
  onDeleteElement?: (elId: string) => void;
  onUpdateSimple?: (patch: Partial<SlideItem>) => void;
}> = ({
  slide,
  slideWidth,
  slideHeight,
  editable = false,
  isThumbnail = false,
  selectedElId = null,
  onSelectElement,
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

  useEffect(() => {
    setEditingElId(null);
  }, [slide.id]);

  const startDrag = (
    e: React.MouseEvent,
    el: SlideElement,
    mode: 'move' | 'resize'
  ) => {
    if (!editable || isThumbnail || editingElId === el.id) return;
    e.stopPropagation();
    onSelectElement?.(el.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = el.x;
    const origY = el.y;
    const origW = el.w;
    const origH = el.h;
    const canvasPxW = slideWidth * scale;
    const canvasPxH = slideHeight * scale;
    let moved = false;

    const onMove = (me: MouseEvent) => {
      const dxPct = ((me.clientX - startClientX) / Math.max(1, canvasPxW)) * 100;
      const dyPct = ((me.clientY - startClientY) / Math.max(1, canvasPxH)) * 100;
      if (Math.abs(me.clientX - startClientX) > 3 || Math.abs(me.clientY - startClientY) > 3) {
        moved = true;
      }
      if (!moved) return;
      if (mode === 'move') {
        onUpdateElement?.(el.id, {
          x: Number(Math.max(-20, Math.min(95, origX + dxPct)).toFixed(2)),
          y: Number(Math.max(-20, Math.min(95, origY + dyPct)).toFixed(2)),
        });
      } else {
        onUpdateElement?.(el.id, {
          w: Number(Math.max(4, Math.min(120, origW + dxPct)).toFixed(2)),
          h: Number(Math.max(3, Math.min(120, origH + dyPct)).toFixed(2)),
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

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
        onClick={() => {
          setEditingElId(null);
          onSelectElement?.(null);
        }}
      >
        {slide.elements!.map((el) => {
          const isEditing = editable && !isThumbnail && editingElId === el.id;
          const isSelected = editable && !isThumbnail && selectedElId === el.id;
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
                outline: isSelected ? '2px solid #3b82f6' : undefined,
                outlineOffset: isSelected ? '2px' : undefined,
                cursor: editable && !isThumbnail && !isEditing ? 'move' : undefined,
                transform: transformCss,
              }}
              onMouseDown={(e) => startDrag(e, el, 'move')}
              onClick={(e) => {
                if (editable && !isThumbnail) {
                  e.stopPropagation();
                  onSelectElement?.(el.id);
                }
              }}
              onDoubleClick={(e) => {
                if (editable && !isThumbnail && el.kind === 'text') {
                  e.stopPropagation();
                  setEditingElId(el.id);
                }
              }}
            >
              {editable && !isThumbnail && (
                <button
                  type="button"
                  onMouseDown={(e) => e.stopPropagation()}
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

              {/* Bottom-Right Resize Handle when selected */}
              {isSelected && !isEditing && (
                <div
                  onMouseDown={(e) => startDrag(e, el, 'resize')}
                  title="Boyutlandırmak için sürükle"
                  className="absolute -bottom-1.5 -right-1.5 z-30 h-3.5 w-3.5 rounded-sm border-2 border-white bg-blue-500 shadow cursor-nwse-resize"
                />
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

const SHAPE_LIBRARY = [
  { id: 'rect', label: 'Dikdörtgen' },
  { id: 'roundRect', label: 'Yuvarlatılmış Kutu' },
  { id: 'ellipse', label: 'Elips / Daire' },
  { id: 'triangle', label: 'Üçgen' },
  { id: 'rtTriangle', label: 'Dik Üçgen' },
  { id: 'diamond', label: 'Baklava' },
  { id: 'parallelogram', label: 'Paralelkenar' },
  { id: 'rightArrow', label: 'Sağ Ok' },
  { id: 'line', label: 'Çizgi' },
] as const;

type SlideLayoutPreset = 'title' | 'titleContent' | 'twoCol' | 'blank';

function buildLayoutElements(layout: SlideLayoutPreset, textColor: string): SlideElement[] {
  const mkText = (
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    fontSize: number,
    bold: boolean,
    align: 'left' | 'center' | 'right' = 'left',
    bullet = false
  ): SlideElement => ({
    id: crypto.randomUUID(),
    kind: 'text',
    x,
    y,
    w,
    h,
    paragraphs: [
      {
        text,
        fontSize,
        bold,
        color: textColor,
        align,
        bullet,
        runs: [{ text, fontSize, bold, color: textColor }],
      },
    ],
  });

  if (layout === 'title') {
    return [
      mkText(8, 30, 84, 18, 'Sunum Başlığı', 36, true, 'center'),
      mkText(14, 52, 72, 16, 'Alt başlık veya konuşmacı bilgisi', 20, false, 'center'),
    ];
  }
  if (layout === 'titleContent') {
    return [
      mkText(6, 7, 88, 14, 'Slayt Başlığı', 28, true, 'left'),
      mkText(6, 25, 88, 60, 'İçerik maddesini buraya yaz', 18, false, 'left', true),
    ];
  }
  if (layout === 'twoCol') {
    return [
      mkText(6, 7, 88, 14, 'Karşılaştırma / İki Sütun', 28, true, 'left'),
      mkText(6, 25, 42, 60, 'Sol sütun içeriği', 17, false, 'left', true),
      mkText(52, 25, 42, 60, 'Sağ sütun içeriği', 17, false, 'left', true),
    ];
  }
  return [];
}

export const PresentationEditor: React.FC<PresentationEditorProps> = ({ note }) => {
  const [data, setData] = useState<PresentationData>(() => parsePres(note.content));
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [showPresenterNotes, setShowPresenterNotes] = useState(false);
  const [laserMode, setLaserMode] = useState(false);
  const [presentSeconds, setPresentSeconds] = useState(0);

  const [history, setHistory] = useState<PresentationData[]>([]);
  const [redoStack, setRedoStack] = useState<PresentationData[]>([]);
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [editingChartElId, setEditingChartElId] = useState<string | null>(null);

  useEffect(() => {
    setData(parsePres(note.content));
    setActiveIdx(0);
    setSelectedElId(null);
    setHistory([]);
    setRedoStack([]);
  }, [note.id]);

  useEffect(() => {
    if (!presenting) {
      setPresentSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setPresentSeconds((s) => s + 1), 1000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresenting(false);
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(data.slides.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      }
      if (e.key.toLowerCase() === 'n') {
        setShowPresenterNotes((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [presenting, data.slides.length]);

  const slide = data.slides[activeIdx] ?? data.slides[0];
  const slideWidth = data.slideWidth ?? 960;
  const slideHeight = data.slideHeight ?? 540;
  const aspectRatio = slideWidth / Math.max(1, slideHeight);
  const selectedEl = (slide.elements ?? []).find((el) => el.id === selectedElId) ?? null;

  const persist = async (next: PresentationData, recordHistory = true) => {
    if (recordHistory) {
      setHistory((h) => [...h.slice(-24), data]);
      setRedoStack([]);
    }
    setData(next);
    const plain = next.slides.map((s) => `${s.title} ${s.body}`).join(' ');
    await db.notes.update(note.id, {
      content: JSON.stringify(next),
      plainText: plain,
      updatedAt: Date.now(),
    });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setRedoStack((r) => [...r, data]);
    void persist(prev, false);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setHistory((h) => [...h, data]);
    void persist(next, false);
  };

  const updateSlide = (patch: Partial<SlideItem>, recordHistory = true) => {
    const nextSlides = data.slides.map((s, i) => (i === activeIdx ? { ...s, ...patch } : s));
    void persist({ ...data, slides: nextSlides }, recordHistory);
  };

  const ensureRichElements = (): SlideElement[] => {
    if (slide.elements && slide.elements.length > 0) return slide.elements;
    const seeded: SlideElement[] = [];
    if (slide.title) {
      seeded.push({
        id: crypto.randomUUID(),
        kind: 'text',
        x: 6,
        y: 8,
        w: 88,
        h: 16,
        paragraphs: [
          {
            text: slide.title,
            fontSize: 30,
            bold: true,
            color: slide.textColor,
            runs: [{ text: slide.title, fontSize: 30, bold: true, color: slide.textColor }],
          },
        ],
      });
    }
    if (slide.body) {
      seeded.push({
        id: crypto.randomUUID(),
        kind: 'text',
        x: 6,
        y: 28,
        w: 88,
        h: 56,
        paragraphs: slide.body.split('\n').map((line) => ({
          text: line.replace(/^•\s*/, ''),
          bullet: line.startsWith('• '),
          fontSize: 18,
          color: slide.textColor,
          runs: [{ text: line.replace(/^•\s*/, ''), fontSize: 18, color: slide.textColor }],
        })),
      });
    }
    return seeded;
  };

  const updateElement = (elId: string, patch: Partial<SlideElement>) => {
    const nextEls = (slide.elements ?? []).map((el) => (el.id === elId ? { ...el, ...patch } : el));
    updateSlide({ elements: nextEls }, false);
  };

  const deleteElement = (elId: string) => {
    const nextEls = (slide.elements ?? []).filter((el) => el.id !== elId);
    if (selectedElId === elId) setSelectedElId(null);
    updateSlide({ elements: nextEls });
  };

  const duplicateSelectedElement = () => {
    if (!selectedEl) return;
    const clone: SlideElement = {
      ...JSON.parse(JSON.stringify(selectedEl)),
      id: crypto.randomUUID(),
      x: Math.min(85, selectedEl.x + 3),
      y: Math.min(85, selectedEl.y + 3),
    };
    updateSlide({ elements: [...(slide.elements ?? []), clone] });
    setSelectedElId(clone.id);
  };

  const moveElementLayer = (dir: 'up' | 'down') => {
    if (!selectedElId || !slide.elements) return;
    const idx = slide.elements.findIndex((e) => e.id === selectedElId);
    if (idx === -1) return;
    const targetIdx = dir === 'up' ? Math.min(slide.elements.length - 1, idx + 1) : Math.max(0, idx - 1);
    if (targetIdx === idx) return;
    const copy = [...slide.elements];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    updateSlide({ elements: copy });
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
          text: 'Yeni metin kutusu (düzenlemek için çift tıkla)',
          fontSize: 22,
          color: slide.textColor,
          bold: false,
          runs: [{ text: 'Yeni metin kutusu (düzenlemek için çift tıkla)', fontSize: 22, color: slide.textColor, bold: false }],
        },
      ],
    };
    updateSlide({ elements: [...ensureRichElements(), el] });
    setSelectedElId(el.id);
  };

  const addShapeElement = (shapeType: string) => {
    const isLine = shapeType === 'line';
    const el: SlideElement = {
      id: crypto.randomUUID(),
      kind: 'shape',
      shapeType,
      x: 20,
      y: 28,
      w: isLine ? 45 : 26,
      h: isLine ? 0 : 24,
      fillColor: isLine ? undefined : '#4f46e5',
      strokeColor: isLine ? slide.textColor : undefined,
      strokeWidth: isLine ? 3 : 0,
    };
    updateSlide({ elements: [...ensureRichElements(), el] });
    setSelectedElId(el.id);
    setShapeMenuOpen(false);
  };

  const addChartElement = () => {
    const el: SlideElement = {
      id: crypto.randomUUID(),
      kind: 'chart',
      x: 10,
      y: 20,
      w: 80,
      h: 64,
      chart: {
        chartType: 'bar',
        title: 'Örnek Grafik',
        categories: ['Q1', 'Q2', 'Q3', 'Q4'],
        series: [
          { name: 'Gelir', color: '#4f46e5', values: [42, 58, 65, 84] },
          { name: 'Hedef', color: '#10b981', values: [38, 52, 60, 75] },
        ],
        showDataLabels: true,
      },
    };
    updateSlide({ elements: [...ensureRichElements(), el] });
    setSelectedElId(el.id);
    setEditingChartElId(el.id);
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
          { text: 'Sütun A', bgColor: '#4f46e5', textColor: '#ffffff', bold: true, align: 'center' },
          { text: 'Sütun B', bgColor: '#4f46e5', textColor: '#ffffff', bold: true, align: 'center' },
          { text: 'Sütun C', bgColor: '#4f46e5', textColor: '#ffffff', bold: true, align: 'center' },
        ],
        [
          { text: 'Veri 1', bgColor: '#eef2ff', textColor: '#111827', align: 'left' },
          { text: '100', bgColor: '#eef2ff', textColor: '#111827', align: 'center' },
          { text: '200', bgColor: '#eef2ff', textColor: '#111827', align: 'center' },
        ],
      ],
    };
    updateSlide({ elements: [...ensureRichElements(), el] });
    setSelectedElId(el.id);
  };

  const addSlide = (layoutPreset: SlideLayoutPreset = 'titleContent') => {
    const elements = buildLayoutElements(layoutPreset, slide.textColor);
    const newSlide: SlideItem = {
      id: crypto.randomUUID(),
      title: `Slayt ${data.slides.length + 1}`,
      body: '',
      notes: '',
      bgColor: slide.bgColor,
      textColor: slide.textColor,
      transition: slide.transition ?? 'fade',
      elements: elements.length > 0 ? elements : undefined,
    };
    const nextSlides = [...data.slides, newSlide];
    void persist({ ...data, slides: nextSlides });
    setActiveIdx(nextSlides.length - 1);
    setSelectedElId(null);
    setLayoutMenuOpen(false);
  };

  const duplicateSlide = (idx: number) => {
    const src = data.slides[idx];
    if (!src) return;
    const copy: SlideItem = {
      ...JSON.parse(JSON.stringify(src)),
      id: crypto.randomUUID(),
    };
    const nextSlides = [...data.slides];
    nextSlides.splice(idx + 1, 0, copy);
    void persist({ ...data, slides: nextSlides });
    setActiveIdx(idx + 1);
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= data.slides.length) return;
    const nextSlides = [...data.slides];
    const [moved] = nextSlides.splice(idx, 1);
    nextSlides.splice(target, 0, moved);
    void persist({ ...data, slides: nextSlides });
    setActiveIdx(target);
  };

  const deleteSlide = (idx: number) => {
    if (data.slides.length <= 1) return;
    const nextSlides = data.slides.filter((_, i) => i !== idx);
    void persist({ ...data, slides: nextSlides });
    setActiveIdx((i) => Math.min(i, nextSlides.length - 1));
    setSelectedElId(null);
  };

  const handleAddSlideImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const el: SlideElement = {
          id: crypto.randomUUID(),
          kind: 'image',
          x: 15,
          y: 22,
          w: 70,
          h: 55,
          src: reader.result,
        };
        updateSlide({ elements: [...ensureRichElements(), el] });
        setSelectedElId(el.id);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const patchSelectedTextStyle = (
    patch: Partial<{ fontSize: number; bold: boolean; italic: boolean; underline: boolean; color: string; align: 'left' | 'center' | 'right'; bullet: boolean }>
  ) => {
    if (!selectedEl || selectedEl.kind !== 'text' || !selectedEl.paragraphs) return;
    const updated = selectedEl.paragraphs.map((p) => ({
      ...p,
      fontSize: patch.fontSize ?? p.fontSize,
      bold: patch.bold ?? p.bold,
      italic: patch.italic ?? p.italic,
      color: patch.color ?? p.color,
      align: patch.align ?? p.align,
      bullet: patch.bullet ?? p.bullet,
      runs: (p.runs ?? [{ text: p.text }]).map((r) => ({
        ...r,
        fontSize: patch.fontSize ?? r.fontSize ?? p.fontSize,
        bold: patch.bold ?? r.bold ?? p.bold,
        italic: patch.italic ?? r.italic ?? p.italic,
        underline: patch.underline ?? r.underline,
        color: patch.color ?? r.color ?? p.color,
      })),
    }));
    updateElement(selectedEl.id, { paragraphs: updated });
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
          } else if (el.kind === 'shape') {
            const shapeKind =
              el.shapeType === 'ellipse'
                ? pptx.ShapeType.ellipse
                : el.shapeType === 'roundRect'
                  ? pptx.ShapeType.roundRect
                  : el.shapeType === 'triangle'
                    ? pptx.ShapeType.triangle
                    : el.shapeType === 'rtTriangle'
                      ? pptx.ShapeType.rtTriangle
                      : el.shapeType === 'diamond'
                        ? pptx.ShapeType.diamond
                        : el.shapeType === 'rightArrow'
                          ? pptx.ShapeType.rightArrow
                          : el.shapeType === 'line'
                            ? pptx.ShapeType.line
                            : pptx.ShapeType.rect;
            pSlide.addShape(shapeKind, {
              x,
              y,
              w: Math.max(0.05, w),
              h: Math.max(0.05, h),
              fill: el.fillColor ? { color: el.fillColor.replace('#', '') } : undefined,
              line: el.strokeColor
                ? { color: el.strokeColor.replace('#', ''), width: el.strokeWidth ?? 1.5 }
                : undefined,
              rotate: el.rotation,
            });
          } else if (el.kind === 'chart' && el.chart) {
            const chartData = el.chart.series.map((ser) => ({
              name: ser.name,
              labels: el.chart!.categories,
              values: ser.values,
            }));
            const cType =
              el.chart.chartType === 'pie'
                ? pptx.ChartType.pie
                : el.chart.chartType === 'line'
                  ? pptx.ChartType.line
                  : pptx.ChartType.bar;
            pSlide.addChart(cType, chartData, {
              x,
              y,
              w,
              h,
              title: el.chart.title,
              showTitle: Boolean(el.chart.title),
              barGrouping: el.chart.chartType === 'stackedBar' ? 'stacked' : 'clustered',
              chartColors: el.chart.series.map((ser) => ser.color.replace('#', '')),
            });
          } else if (el.kind === 'text' && el.paragraphs) {
            const txt = el.paragraphs.map((p) => (p.bullet ? `• ${p.text}` : p.text)).join('\n');
            pSlide.addText(txt, {
              x,
              y,
              w,
              h,
              fontSize: el.paragraphs[0]?.fontSize ?? 18,
              bold: el.paragraphs[0]?.bold,
              italic: el.paragraphs[0]?.italic,
              align: el.paragraphs[0]?.align || 'left',
              color: (el.paragraphs[0]?.color || s.textColor).replace('#', ''),
              valign: el.valign || 'top',
            });
          } else if (el.kind === 'table' && el.tableRows) {
            const rows = el.tableRows.map((r) =>
              r.map((c) => ({
                text: c.text,
                options: {
                  fill: c.bgColor ? { color: c.bgColor.replace('#', '') } : undefined,
                  color: c.textColor ? c.textColor.replace('#', '') : undefined,
                  bold: c.bold,
                  align: c.align,
                },
              }))
            );
            pSlide.addTable(rows, { x, y, w, h });
          }
        }
      } else {
        const textHex = s.textColor.replace('#', '');
        pSlide.addText(s.title, { x: 0.7, y: 0.6, w: 8.6, h: 1.1, fontSize: 32, bold: true, color: textHex });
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

  const editingChartEl = editingChartElId
    ? (slide.elements ?? []).find((e) => e.id === editingChartElId && e.kind === 'chart')
    : null;

  const transitionAnimClass =
    slide.transition === 'fade'
      ? 'animate-fade-in'
      : slide.transition === 'zoom'
        ? 'animate-scale-in'
        : '';

  const formatTimer = (secs: number) =>
    `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Main Ribbon Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Undo / Redo */}
          <button type="button" title="Geri Al" disabled={history.length === 0} onClick={handleUndo} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"><Undo2 size={13} /></button>
          <button type="button" title="İleri Al" disabled={redoStack.length === 0} onClick={handleRedo} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"><Redo2 size={13} /></button>

          {/* Add Slide with Layout Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setLayoutMenuOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
            >
              <Plus size={13} /> Yeni Slayt
            </button>
            {layoutMenuOpen && (
              <div
                className="absolute left-0 top-8 z-30 w-44 rounded-xl border p-1.5 shadow-xl text-xs"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                {(
                  [
                    { id: 'title', label: 'Başlık Slaytı' },
                    { id: 'titleContent', label: 'Başlık + İçerik' },
                    { id: 'twoCol', label: 'İki Sütun' },
                    { id: 'blank', label: 'Boş Slayt' },
                  ] as { id: SlideLayoutPreset; label: string }[]
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => addSlide(l.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <LayoutTemplate size={12} /> {l.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" onClick={addTextBox} className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}>
            <Type size={13} /> Metin
          </button>

          {/* Shapes Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShapeMenuOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
            >
              <Shapes size={13} /> Şekil
            </button>
            {shapeMenuOpen && (
              <div
                className="absolute left-0 top-8 z-30 w-44 rounded-xl border p-1.5 shadow-xl text-xs"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                {SHAPE_LIBRARY.map((sh) => (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => addShapeElement(sh.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    {sh.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" onClick={addTableElement} className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}>
            <Table2 size={13} /> Tablo
          </button>

          <button type="button" onClick={addChartElement} className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}>
            <BarChart3 size={13} /> Grafik
          </button>

          <label className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 font-medium hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}>
            <ImageIcon size={13} /> Görsel
            <input type="file" accept="image/*" className="hidden" onChange={handleAddSlideImage} />
          </label>

          {/* Background Presets + Custom Color */}
          <div className="ml-1 flex items-center gap-1">
            {SLIDE_BG_PRESETS.map((p, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => updateSlide({ bgColor: p.bg, bgGradient: undefined, textColor: p.text })}
                className="h-5 w-5 rounded-full border cursor-pointer"
                style={{
                  backgroundColor: p.bg,
                  borderColor: slide.bgColor === p.bg ? 'var(--accent)' : 'var(--border)',
                }}
              />
            ))}
            <input
              type="color"
              title="Özel Arka Plan Rengi"
              value={slide.bgColor}
              onChange={(e) => updateSlide({ bgColor: e.target.value, bgGradient: undefined })}
              className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
            />
          </div>

          {/* Aspect Ratio & Transition */}
          <select
            aria-label="Slayt Oranı"
            title="Slayt Boyutu"
            value={slideHeight === 720 ? '4:3' : '16:9'}
            onChange={(e) =>
              void persist({
                ...data,
                slideWidth: 960,
                slideHeight: e.target.value === '4:3' ? 720 : 540,
              })
            }
            className="h-7 rounded-lg border px-1.5 text-[11px] outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="16:9">16:9</option>
            <option value="4:3">4:3</option>
          </select>

          <select
            aria-label="Slayt Geçişi"
            title="Geçiş Efekti"
            value={slide.transition || 'none'}
            onChange={(e) =>
              updateSlide({ transition: e.target.value as SlideItem['transition'] })
            }
            className="h-7 rounded-lg border px-1.5 text-[11px] outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="none">Geçiş: Yok</option>
            <option value="fade">Geçiş: Solma</option>
            <option value="zoom">Geçiş: Yakınlaşma</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="inline-flex h-7 items-center gap-1.5 rounded-lg border px-3 font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <Play size={13} /> Sunumu Başlat
          </button>
          <button
            type="button"
            onClick={() => void handleExportPptx()}
            className="inline-flex h-7 items-center gap-1.5 rounded-lg px-3 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Download size={13} /> PowerPoint (.pptx) İndir
          </button>
        </div>
      </div>

      {/* Contextual Element Inspector Bar (appears when any element is selected!) */}
      {selectedEl && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md px-2 py-0.5 text-[10px] font-bold uppercase" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
              {selectedEl.kind === 'text' ? 'Metin' : selectedEl.kind === 'shape' ? 'Şekil' : selectedEl.kind === 'table' ? 'Tablo' : selectedEl.kind === 'chart' ? 'Grafik' : 'Görsel'}
            </span>

            {selectedEl.kind === 'text' && selectedEl.paragraphs && (() => {
              const p0 = selectedEl.paragraphs[0];
              const fs = p0?.fontSize ?? 18;
              return (
                <>
                  <button type="button" onClick={() => patchSelectedTextStyle({ fontSize: Math.max(10, fs - 2) })} className="rounded border px-1.5 py-0.5 cursor-pointer" style={{ borderColor: 'var(--border)' }}>A-</button>
                  <span className="font-mono text-[11px]">{fs}pt</span>
                  <button type="button" onClick={() => patchSelectedTextStyle({ fontSize: Math.min(72, fs + 2) })} className="rounded border px-1.5 py-0.5 cursor-pointer" style={{ borderColor: 'var(--border)' }}>A+</button>
                  <button type="button" onClick={() => patchSelectedTextStyle({ bold: !p0?.bold })} className="flex h-6 w-6 items-center justify-center rounded border cursor-pointer" style={{ borderColor: p0?.bold ? 'var(--accent)' : 'var(--border)' }}><Bold size={12} /></button>
                  <button type="button" onClick={() => patchSelectedTextStyle({ italic: !p0?.italic })} className="flex h-6 w-6 items-center justify-center rounded border cursor-pointer" style={{ borderColor: p0?.italic ? 'var(--accent)' : 'var(--border)' }}><Italic size={12} /></button>
                  <button type="button" onClick={() => patchSelectedTextStyle({ underline: !p0?.runs?.[0]?.underline })} className="flex h-6 w-6 items-center justify-center rounded border cursor-pointer" style={{ borderColor: 'var(--border)' }}><Underline size={12} /></button>
                  <button type="button" onClick={() => patchSelectedTextStyle({ align: 'left' })} className="flex h-6 w-6 items-center justify-center rounded border cursor-pointer" style={{ borderColor: 'var(--border)' }}><AlignLeft size={12} /></button>
                  <button type="button" onClick={() => patchSelectedTextStyle({ align: 'center' })} className="flex h-6 w-6 items-center justify-center rounded border cursor-pointer" style={{ borderColor: 'var(--border)' }}><AlignCenter size={12} /></button>
                  <button type="button" onClick={() => patchSelectedTextStyle({ align: 'right' })} className="flex h-6 w-6 items-center justify-center rounded border cursor-pointer" style={{ borderColor: 'var(--border)' }}><AlignRight size={12} /></button>
                  <button type="button" onClick={() => patchSelectedTextStyle({ bullet: !p0?.bullet })} title="Madde İşareti" className="flex h-6 w-6 items-center justify-center rounded border cursor-pointer" style={{ borderColor: p0?.bullet ? 'var(--accent)' : 'var(--border)' }}><List size={12} /></button>
                  <label className="flex items-center gap-1 text-[11px] cursor-pointer">
                    Renk
                    <input type="color" value={p0?.color || slide.textColor} onChange={(e) => patchSelectedTextStyle({ color: e.target.value })} className="h-5 w-5 border-0 bg-transparent cursor-pointer" />
                  </label>
                </>
              );
            })()}

            {selectedEl.kind === 'shape' && (
              <>
                <label className="flex items-center gap-1 text-[11px] cursor-pointer">
                  Dolgu
                  <input type="color" value={selectedEl.fillColor || '#4f46e5'} onChange={(e) => updateElement(selectedEl.id, { fillColor: e.target.value })} className="h-5 w-5 border-0 bg-transparent cursor-pointer" />
                </label>
                <label className="flex items-center gap-1 text-[11px] cursor-pointer">
                  Kenar
                  <input type="color" value={selectedEl.strokeColor || '#000000'} onChange={(e) => updateElement(selectedEl.id, { strokeColor: e.target.value, strokeWidth: selectedEl.strokeWidth || 2 })} className="h-5 w-5 border-0 bg-transparent cursor-pointer" />
                </label>
                <button
                  type="button"
                  onClick={() => updateElement(selectedEl.id, { rotation: ((selectedEl.rotation ?? 0) + 15) % 360 })}
                  className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <RotateCw size={11} /> {selectedEl.rotation ?? 0}°
                </button>
              </>
            )}

            {selectedEl.kind === 'table' && selectedEl.tableRows && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const cols = selectedEl.tableRows![0]?.length ?? 3;
                    const newRow = Array.from({ length: cols }, () => ({ text: '', bgColor: '#f8fafc', textColor: '#111827', align: 'center' as const }));
                    updateElement(selectedEl.id, { tableRows: [...selectedEl.tableRows!, newRow] });
                  }}
                  className="rounded border px-2 py-0.5 text-[11px] cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  + Satır
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextRows = selectedEl.tableRows!.map((r, ri) => [
                      ...r,
                      {
                        text: ri === 0 ? 'Yeni Sütun' : '',
                        bgColor: ri === 0 ? r[0]?.bgColor || '#4f46e5' : r[0]?.bgColor || '#f8fafc',
                        textColor: ri === 0 ? '#ffffff' : '#111827',
                        bold: ri === 0,
                        align: 'center' as const,
                      },
                    ]);
                    updateElement(selectedEl.id, { tableRows: nextRows, colWidths: undefined });
                  }}
                  className="rounded border px-2 py-0.5 text-[11px] cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  + Sütun
                </button>
              </>
            )}

            {selectedEl.kind === 'chart' && (
              <button
                type="button"
                onClick={() => setEditingChartElId(selectedEl.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                <BarChart3 size={12} /> Grafik Verisini Düzenle
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button type="button" title="Öne Getir" onClick={() => moveElementLayer('up')} className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}><Layers size={11} /> ↑</button>
            <button type="button" title="Arkaya Gönder" onClick={() => moveElementLayer('down')} className="inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}><Layers size={11} /> ↓</button>
            <button type="button" title="Çoğalt" onClick={duplicateSelectedElement} className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}><Copy size={11} /> Çoğalt</button>
            <button type="button" title="Sil" onClick={() => deleteElement(selectedEl.id)} className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}><Trash2 size={11} /> Sil</button>
          </div>
        </div>
      )}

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
                onClick={() => {
                  setActiveIdx(idx);
                  setSelectedElId(null);
                }}
                className="group relative rounded-xl p-1 cursor-pointer transition-all"
                style={{
                  outline: active ? '2px solid var(--accent)' : '1px solid var(--border)',
                }}
              >
                <div className="mb-1 flex items-center justify-between px-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="font-bold">Slayt {idx + 1}</span>
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    {idx > 0 && (
                      <button type="button" title="Yukarı Taşı" onClick={(e) => { e.stopPropagation(); moveSlide(idx, -1); }} className="hover:text-[var(--accent)]"><ChevronUp size={11} /></button>
                    )}
                    {idx < data.slides.length - 1 && (
                      <button type="button" title="Aşağı Taşı" onClick={(e) => { e.stopPropagation(); moveSlide(idx, 1); }} className="hover:text-[var(--accent)]"><ChevronDown size={11} /></button>
                    )}
                    <button type="button" title="Slaytı Çoğalt" onClick={(e) => { e.stopPropagation(); duplicateSlide(idx); }} className="hover:text-[var(--accent)]"><Copy size={10} /></button>
                    {data.slides.length > 1 && (
                      <button type="button" title="Slaytı Sil" onClick={(e) => { e.stopPropagation(); deleteSlide(idx); }} className="hover:text-[var(--danger)]"><Trash2 size={10} /></button>
                    )}
                  </div>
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
              selectedElId={selectedElId}
              onSelectElement={setSelectedElId}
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
              onChange={(e) => updateSlide({ notes: e.target.value }, false)}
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

      {/* Inline Chart Data Editor Modal */}
      {editingChartEl && editingChartEl.chart && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setEditingChartElId(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border p-5 shadow-2xl space-y-4 text-xs"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold">
                <BarChart3 size={16} style={{ color: 'var(--accent)' }} /> Grafik Verisi Düzenle
              </div>
              <button type="button" onClick={() => setEditingChartElId(null)} className="p-1 rounded hover:bg-[var(--bg-hover)] cursor-pointer"><X size={15} /></button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Başlık</span>
                <input
                  type="text"
                  value={editingChartEl.chart.title || ''}
                  onChange={(e) =>
                    updateElement(editingChartEl.id, {
                      chart: { ...editingChartEl.chart!, title: e.target.value },
                    })
                  }
                  className="w-full rounded-lg border px-2.5 py-1.5"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Grafik Tipi</span>
                <select
                  value={editingChartEl.chart.chartType}
                  onChange={(e) =>
                    updateElement(editingChartEl.id, {
                      chart: { ...editingChartEl.chart!, chartType: e.target.value as SlideChartData['chartType'] },
                    })
                  }
                  className="w-full rounded-lg border px-2.5 py-1.5"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                >
                  <option value="bar">Çubuk Grafik</option>
                  <option value="stackedBar">Yığın Çubuk Grafik</option>
                  <option value="line">Çizgi Grafik</option>
                  <option value="pie">Pasta Grafik</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-semibold">Kategoriler (virgülle ayır)</span>
              <input
                type="text"
                value={editingChartEl.chart.categories.join(', ')}
                onChange={(e) => {
                  const cats = e.target.value.split(',').map((s) => s.trim());
                  updateElement(editingChartEl.id, {
                    chart: { ...editingChartEl.chart!, categories: cats },
                  });
                }}
                className="w-full rounded-lg border px-2.5 py-1.5"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
              />
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between font-semibold">
                <span>Seriler</span>
                <button
                  type="button"
                  onClick={() => {
                    const nextSeries = [
                      ...editingChartEl.chart!.series,
                      {
                        name: `Seri ${editingChartEl.chart!.series.length + 1}`,
                        color: '#f59e0b',
                        values: editingChartEl.chart!.categories.map(() => 25),
                      },
                    ];
                    updateElement(editingChartEl.id, {
                      chart: { ...editingChartEl.chart!, series: nextSeries },
                    });
                  }}
                  className="rounded-lg border px-2 py-0.5 text-[11px] cursor-pointer"
                  style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                >
                  + Seri Ekle
                </button>
              </div>
              {editingChartEl.chart.series.map((ser, si) => (
                <div key={si} className="flex items-center gap-2 rounded-xl border p-2" style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}>
                  <input
                    type="color"
                    value={ser.color}
                    onChange={(e) => {
                      const next = editingChartEl.chart!.series.map((s, i) => (i === si ? { ...s, color: e.target.value } : s));
                      updateElement(editingChartEl.id, { chart: { ...editingChartEl.chart!, series: next } });
                    }}
                    className="h-6 w-6 shrink-0 border-0 bg-transparent cursor-pointer"
                  />
                  <input
                    type="text"
                    value={ser.name}
                    onChange={(e) => {
                      const next = editingChartEl.chart!.series.map((s, i) => (i === si ? { ...s, name: e.target.value } : s));
                      updateElement(editingChartEl.id, { chart: { ...editingChartEl.chart!, series: next } });
                    }}
                    className="w-28 rounded border px-2 py-1"
                    style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                  />
                  <input
                    type="text"
                    value={ser.values.join(', ')}
                    onChange={(e) => {
                      const vals = e.target.value.split(',').map((v) => parseFloat(v.trim()) || 0);
                      const next = editingChartEl.chart!.series.map((s, i) => (i === si ? { ...s, values: vals } : s));
                      updateElement(editingChartEl.id, { chart: { ...editingChartEl.chart!, series: next } });
                    }}
                    placeholder="10, 20, 30, 40"
                    className="flex-1 rounded border px-2 py-1 font-mono"
                    style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                  />
                  {editingChartEl.chart!.series.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = editingChartEl.chart!.series.filter((_, i) => i !== si);
                        updateElement(editingChartEl.id, { chart: { ...editingChartEl.chart!, series: next } });
                      }}
                      className="text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setEditingChartElId(null)}
                className="rounded-xl px-4 py-1.5 font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                Tamam
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Presenter Slideshow Overlay (with Timer, Speaker Notes Drawer, Laser Pointer & Transitions!) */}
      {presenting && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-black p-6 ${
            laserMode ? 'cursor-crosshair' : ''
          }`}
        >
          <div className="absolute left-6 top-5 z-20 flex items-center gap-3 text-xs text-white/80">
            <span className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 font-mono">
              <Clock size={12} /> {formatTimer(presentSeconds)}
            </span>
            <button
              type="button"
              onClick={() => setShowPresenterNotes((v) => !v)}
              className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 hover:bg-white/20 cursor-pointer"
            >
              <FileText size={12} /> Notlar (N)
            </button>
            <button
              type="button"
              onClick={() => setLaserMode((v) => !v)}
              className="flex items-center gap-1 rounded-full px-3 py-1 cursor-pointer"
              style={{ backgroundColor: laserMode ? '#ef4444' : 'rgba(255,255,255,0.1)' }}
            >
              <Sparkles size={12} /> Lazer
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPresenting(false)}
            className="absolute right-6 top-5 z-20 rounded-xl bg-white/15 p-2 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={20} />
          </button>

          <div key={slide.id} className={`w-full max-w-5xl ${transitionAnimClass}`}>
            <SlideCanvasStage
              slide={slide}
              slideWidth={slideWidth}
              slideHeight={slideHeight}
            />
          </div>

          {showPresenterNotes && (
            <div className="mt-3 w-full max-w-3xl rounded-xl border border-white/20 bg-white/10 p-3 text-xs text-white/90">
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-white/60">
                Konuşmacı Notları
              </div>
              {slide.notes || 'Bu slayt için konuşmacı notu yok.'}
            </div>
          )}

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
