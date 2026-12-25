import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Feather,
  Pencil,
  PenTool,
  Highlighter,
  Square,
  Circle,
  ArrowUpRight,
  Minus,
  Type,
  Eraser,
  Lasso,
  Undo2,
  Trash2,
  Download,
  Sparkles,
  StickyNote,
  Link2,
  Star,
  ExternalLink,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type {
  CanvasCardLink,
  CanvasData,
  CanvasElement,
  CanvasNoteCard,
  CanvasPoint,
  FavoritePen,
  Note,
  PaperTemplate,
  SamsungBrush,
} from '../../types';

type ActiveCanvasTool = SamsungBrush | 'eraser' | 'lasso';

const COLORS = ['#f8fafc', '#111827', '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];

const DEFAULT_FAVORITES: FavoritePen[] = [
  { id: 'fav-1', tool: 'fountain', color: '#38bdf8', strokeWidth: 3 },
  { id: 'fav-2', tool: 'highlighter', color: '#f59e0b', strokeWidth: 5 },
  { id: 'fav-3', tool: 'pencil', color: '#f8fafc', strokeWidth: 2 },
  { id: 'fav-4', tool: 'calligraphy', color: '#ec4899', strokeWidth: 4 },
];

function parseCanvas(raw: string): CanvasData {
  try {
    const p = JSON.parse(raw) as Partial<CanvasData>;
    if (Array.isArray(p?.elements)) {
      return {
        elements: p.elements,
        bgColor: p.bgColor || '#0f172a',
        template: p.template || (p.bgColor === '#ffffff' ? 'blank' : 'dark'),
        cards: p.cards ?? [],
        links: p.links ?? [],
        favoritePens: p.favoritePens ?? DEFAULT_FAVORITES,
      };
    }
  } catch {
    // ignore
  }
  return {
    elements: [],
    bgColor: '#0f172a',
    template: 'dark',
    cards: [],
    links: [],
    favoritePens: DEFAULT_FAVORITES,
  };
}

function pointInPolygon(pt: { x: number; y: number }, poly: { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 0.0001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function elementCenter(el: CanvasElement): { x: number; y: number } {
  if (el.points && el.points.length > 0) {
    const sum = el.points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
    return { x: sum.x / el.points.length, y: sum.y / el.points.length };
  }
  return { x: (el.x ?? 0) + (el.w ?? 0) / 2, y: (el.y ?? 0) + (el.h ?? 0) / 2 };
}

function distanceToElement(pt: { x: number; y: number }, el: CanvasElement): number {
  if (el.points && el.points.length > 0) {
    let min = Infinity;
    for (const p of el.points) {
      const d = Math.hypot(p.x - pt.x, p.y - pt.y);
      if (d < min) min = d;
    }
    return min;
  }
  const c = elementCenter(el);
  return Math.hypot(c.x - pt.x, c.y - pt.y);
}

// Auto Shape Assist: detects if a freehand stroke is roughly a straight line or closed circle
function tryShapeAssist(el: CanvasElement): CanvasElement {
  const pts = el.points;
  if (!pts || pts.length < 8) return el;
  const first = pts[0];
  const last = pts[pts.length - 1];
  const directDist = Math.hypot(last.x - first.x, last.y - first.y);

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const bboxDiag = Math.hypot(maxX - minX, maxY - minY);
  if (bboxDiag < 30) return el;

  // Closed loop -> snap to ellipse/circle
  if (directDist < bboxDiag * 0.28) {
    return {
      id: el.id,
      tool: 'circle',
      color: el.color,
      strokeWidth: el.strokeWidth,
      x: minX,
      y: minY,
      w: maxX - minX,
      h: maxY - minY,
    };
  }

  // Straight line check: max perpendicular deviation from start->end
  let maxDev = 0;
  for (const p of pts) {
    const num = Math.abs(
      (last.y - first.y) * p.x - (last.x - first.x) * p.y + last.x * first.y - last.y * first.x
    );
    const dev = num / (directDist + 0.001);
    if (dev > maxDev) maxDev = dev;
  }
  if (maxDev < directDist * 0.09) {
    return {
      id: el.id,
      tool: 'line',
      color: el.color,
      strokeWidth: el.strokeWidth,
      x: first.x,
      y: first.y,
      w: last.x - first.x,
      h: last.y - first.y,
    };
  }

  return el;
}

interface CanvasEditorProps {
  note: Note;
}

export const CanvasEditor: React.FC<CanvasEditorProps> = ({ note }) => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);

  const [data, setData] = useState<CanvasData>(() => parseCanvas(note.content));
  const [tool, setTool] = useState<ActiveCanvasTool>('fountain');
  const [color, setColor] = useState('#38bdf8');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [shapeAssist, setShapeAssist] = useState(false);

  const [draft, setDraft] = useState<CanvasElement | null>(null);
  const [lassoPoly, setLassoPoly] = useState<{ x: number; y: number }[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [draggingSelection, setDraggingSelection] = useState(false);

  // Obsidian Canvas Note Cards
  const [cardPickerOpen, setCardPickerOpen] = useState(false);
  const [linkingFromCardId, setLinkingFromCardId] = useState<string | null>(null);
  const [draggingCard, setDraggingCard] = useState<{ id: string; ox: number; oy: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const lastDragPtRef = useRef<{ x: number; y: number } | null>(null);

  const workspaceNotes =
    useLiveQuery(
      () =>
        db.notes
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .filter((n) => !n.deletedAt && n.id !== note.id)
          .toArray(),
      [activeWorkspaceId, note.id]
    ) ?? [];

  useEffect(() => {
    setData(parseCanvas(note.content));
    setSelectedIds(new Set());
  }, [note.id]);

  const persist = async (next: CanvasData) => {
    setData(next);
    await db.notes.update(note.id, {
      content: JSON.stringify(next),
      updatedAt: Date.now(),
    });
  };

  // Render canvas background template, card links, and all strokes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tpl = data.template ?? 'dark';
    const isLight = tpl !== 'dark';
    ctx.fillStyle = isLight ? '#fcfbf9' : '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Notebook Page Templates (Samsung Notes style!)
    if (tpl === 'lined') {
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.16)';
      ctx.lineWidth = 1;
      for (let y = 56; y < canvas.height; y += 34) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.25)';
      ctx.beginPath();
      ctx.moveTo(96, 0);
      ctx.lineTo(96, canvas.height);
      ctx.stroke();
    } else if (tpl === 'grid') {
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.16)';
      ctx.lineWidth = 1;
      for (let x = 28; x < canvas.width; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 28; y < canvas.height; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
    } else if (tpl === 'dotted' || tpl === 'dark') {
      ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.18)' : 'rgba(255, 255, 255, 0.08)';
      for (let x = 24; x < canvas.width; x += 28) {
        for (let y = 24; y < canvas.height; y += 28) {
          ctx.fillRect(x, y, 1.8, 1.8);
        }
      }
    }

    // Draw Obsidian Canvas Card Links (Arrows between Note Cards)
    const cards = data.cards ?? [];
    const cardMap = new Map(cards.map((c) => [c.id, c]));
    for (const link of data.links ?? []) {
      const from = cardMap.get(link.fromCardId);
      const to = cardMap.get(link.toCardId);
      if (!from || !to) continue;
      const sx = from.x + from.w / 2;
      const sy = from.y + from.h / 2;
      const ex = to.x + to.w / 2;
      const ey = to.y + to.h / 2;
      ctx.save();
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
    }

    // Render all drawing elements
    const all = draft ? [...data.elements, draft] : data.elements;
    for (const el of all) {
      ctx.save();
      const isSelected = selectedIds.has(el.id);
      ctx.strokeStyle = el.color;
      ctx.fillStyle = el.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (isSelected) {
        ctx.shadowColor = '#6366f1';
        ctx.shadowBlur = 10;
      }

      if (el.points && el.points.length > 0) {
        if (el.tool === 'highlighter') {
          ctx.globalAlpha = 0.32;
          ctx.lineWidth = el.strokeWidth * 4.5;
          ctx.beginPath();
          ctx.moveTo(el.points[0].x, el.points[0].y);
          for (let i = 1; i < el.points.length; i++) ctx.lineTo(el.points[i].x, el.points[i].y);
          ctx.stroke();
        } else if (el.tool === 'pencil') {
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = Math.max(1, el.strokeWidth * 0.85);
          ctx.setLineDash([1.5, 0.8]);
          ctx.beginPath();
          ctx.moveTo(el.points[0].x, el.points[0].y);
          for (let i = 1; i < el.points.length; i++) ctx.lineTo(el.points[i].x, el.points[i].y);
          ctx.stroke();
        } else if (el.tool === 'fountain' || el.tool === 'calligraphy') {
          // Pressure / velocity variable-width Samsung Fountain & Calligraphy brush
          for (let i = 1; i < el.points.length; i++) {
            const p0 = el.points[i - 1];
            const p1 = el.points[i];
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const pressure = p1.p && p1.p > 0 && p1.p !== 0.5 ? p1.p : Math.max(0.35, 1.15 - dist / 28);
            ctx.lineWidth =
              el.tool === 'calligraphy'
                ? Math.max(1.5, el.strokeWidth * (1.6 - Math.abs(Math.cos(Math.atan2(p1.y - p0.y, p1.x - p0.x) - 0.7)) * 0.9))
                : Math.max(1, el.strokeWidth * pressure * 1.45);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        } else {
          ctx.lineWidth = el.strokeWidth * 1.3;
          ctx.beginPath();
          ctx.moveTo(el.points[0].x, el.points[0].y);
          for (let i = 1; i < el.points.length; i++) ctx.lineTo(el.points[i].x, el.points[i].y);
          ctx.stroke();
        }
      } else if (el.tool === 'rect' && el.x !== undefined && el.y !== undefined) {
        ctx.lineWidth = el.strokeWidth;
        ctx.strokeRect(el.x, el.y, el.w ?? 0, el.h ?? 0);
      } else if (el.tool === 'circle' && el.x !== undefined && el.y !== undefined) {
        ctx.lineWidth = el.strokeWidth;
        const rx = Math.abs((el.w ?? 0) / 2);
        const ry = Math.abs((el.h ?? 0) / 2);
        ctx.beginPath();
        ctx.ellipse(el.x + (el.w ?? 0) / 2, el.y + (el.h ?? 0) / 2, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if ((el.tool === 'arrow' || el.tool === 'line') && el.x !== undefined && el.y !== undefined) {
        ctx.lineWidth = el.strokeWidth;
        const ex = el.x + (el.w ?? 0);
        const ey = el.y + (el.h ?? 0);
        ctx.beginPath();
        ctx.moveTo(el.x, el.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        if (el.tool === 'arrow') {
          const angle = Math.atan2(ey - el.y, ex - el.x);
          const headLen = 14;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
          ctx.stroke();
        }
      } else if (el.tool === 'text' && el.x !== undefined && el.y !== undefined && el.text) {
        ctx.font = `600 ${Math.max(16, el.strokeWidth * 5)}px Inter, sans-serif`;
        ctx.fillText(el.text, el.x, el.y);
      }
      ctx.restore();
    }

    // Draw Lasso Selection Polygon
    if (lassoPoly.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#6366f1';
      ctx.fillStyle = 'rgba(99, 102, 241, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(lassoPoly[0].x, lassoPoly[0].y);
      for (let i = 1; i < lassoPoly.length; i++) ctx.lineTo(lassoPoly[i].x, lassoPoly[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }, [data, draft, lassoPoly, selectedIds]);

  const getPt = (e: React.PointerEvent<HTMLCanvasElement>): CanvasPoint => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvasRef.current!.width,
      y: ((e.clientY - rect.top) / rect.height) * canvasRef.current!.height,
      p: e.pressure,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPt(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    // Stroke Eraser (Samsung Notes style: touch any stroke to erase it)
    if (tool === 'eraser') {
      const remaining = data.elements.filter((el) => distanceToElement(pt, el) > 18);
      if (remaining.length !== data.elements.length) {
        void persist({ ...data, elements: remaining });
      }
      return;
    }

    // Lasso Select / Drag Selected
    if (tool === 'lasso') {
      if (selectedIds.size > 0) {
        const hitSelected = data.elements.some(
          (el) => selectedIds.has(el.id) && distanceToElement(pt, el) < 40
        );
        if (hitSelected) {
          setDraggingSelection(true);
          lastDragPtRef.current = pt;
          return;
        }
      }
      setSelectedIds(new Set());
      setLassoPoly([pt]);
      return;
    }

    if (tool === 'text') {
      const txt = window.prompt('Tahtaya yazılacak metin:');
      if (txt && txt.trim()) {
        const el: CanvasElement = {
          id: crypto.randomUUID(),
          tool: 'text',
          color,
          strokeWidth,
          x: pt.x,
          y: pt.y,
          text: txt.trim(),
        };
        void persist({ ...data, elements: [...data.elements, el] });
      }
      return;
    }

    startRef.current = pt;
    const isFreehand =
      tool === 'fountain' ||
      tool === 'calligraphy' ||
      tool === 'pencil' ||
      tool === 'marker' ||
      tool === 'highlighter';

    if (isFreehand) {
      setDraft({
        id: crypto.randomUUID(),
        tool,
        color,
        strokeWidth,
        points: [pt],
      });
    } else {
      setDraft({
        id: crypto.randomUUID(),
        tool,
        color,
        strokeWidth,
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0,
      });
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPt(e);

    if (tool === 'eraser' && e.buttons > 0) {
      const remaining = data.elements.filter((el) => distanceToElement(pt, el) > 18);
      if (remaining.length !== data.elements.length) {
        void persist({ ...data, elements: remaining });
      }
      return;
    }

    if (tool === 'lasso') {
      if (draggingSelection && lastDragPtRef.current) {
        const dx = pt.x - lastDragPtRef.current.x;
        const dy = pt.y - lastDragPtRef.current.y;
        lastDragPtRef.current = pt;
        const moved = data.elements.map((el) => {
          if (!selectedIds.has(el.id)) return el;
          if (el.points) {
            return { ...el, points: el.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) };
          }
          return { ...el, x: (el.x ?? 0) + dx, y: (el.y ?? 0) + dy };
        });
        setData({ ...data, elements: moved });
        return;
      }
      if (lassoPoly.length > 0) {
        setLassoPoly((prev) => [...prev, pt]);
      }
      return;
    }

    if (!draft || !startRef.current) return;
    if (draft.points) {
      setDraft({ ...draft, points: [...draft.points, pt] });
    } else {
      setDraft({ ...draft, w: pt.x - startRef.current.x, h: pt.y - startRef.current.y });
    }
  };

  const onPointerUp = () => {
    if (tool === 'lasso') {
      if (draggingSelection) {
        setDraggingSelection(false);
        lastDragPtRef.current = null;
        void persist(data);
        return;
      }
      if (lassoPoly.length > 3) {
        const hit = new Set<string>();
        for (const el of data.elements) {
          if (pointInPolygon(elementCenter(el), lassoPoly)) hit.add(el.id);
        }
        setSelectedIds(hit);
      }
      setLassoPoly([]);
      return;
    }

    if (draft) {
      const finalEl = shapeAssist && draft.points ? tryShapeAssist(draft) : draft;
      void persist({ ...data, elements: [...data.elements, finalEl] });
      setDraft(null);
      startRef.current = null;
    }
  };

  const addFavoritePen = () => {
    if (tool === 'eraser' || tool === 'lasso') return;
    const nextFavs: FavoritePen[] = [
      ...(data.favoritePens ?? DEFAULT_FAVORITES).slice(0, 5),
      { id: crypto.randomUUID(), tool, color, strokeWidth },
    ];
    void persist({ ...data, favoritePens: nextFavs });
  };

  const addNoteCard = (targetNote: Note) => {
    const card: CanvasNoteCard = {
      id: crypto.randomUUID(),
      noteId: targetNote.id,
      title: targetNote.title || 'İsimsiz Not',
      icon: targetNote.icon || '📄',
      snippet: targetNote.plainText.slice(0, 120),
      x: 120 + ((data.cards?.length ?? 0) * 40) % 400,
      y: 100 + ((data.cards?.length ?? 0) * 35) % 250,
      w: 220,
      h: 120,
      color: '#6366f1',
    };
    void persist({ ...data, cards: [...(data.cards ?? []), card] });
    setCardPickerOpen(false);
  };

  const handleCardClickForLink = (cardId: string) => {
    if (!linkingFromCardId) return;
    if (linkingFromCardId !== cardId) {
      const link: CanvasCardLink = {
        id: crypto.randomUUID(),
        fromCardId: linkingFromCardId,
        toCardId: cardId,
      };
      void persist({ ...data, links: [...(data.links ?? []), link] });
    }
    setLinkingFromCardId(null);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'canvas'}.png`;
    a.click();
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Main Samsung Notes + Obsidian Canvas Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        {/* Brushes & Shapes */}
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'fountain', icon: <Feather size={14} />, title: 'Dolma Kalem (Basınç/Hız)' },
              { id: 'calligraphy', icon: <PenTool size={14} />, title: 'Kaligrafi' },
              { id: 'pencil', icon: <Pencil size={14} />, title: 'Kurşun Kalem' },
              { id: 'highlighter', icon: <Highlighter size={14} />, title: 'Fosforlu Kalem' },
              { id: 'line', icon: <Minus size={14} />, title: 'Düz Çizgi' },
              { id: 'rect', icon: <Square size={14} />, title: 'Dikdörtgen' },
              { id: 'circle', icon: <Circle size={14} />, title: 'Elips / Daire' },
              { id: 'arrow', icon: <ArrowUpRight size={14} />, title: 'Ok' },
              { id: 'text', icon: <Type size={14} />, title: 'Metin' },
              { id: 'eraser', icon: <Eraser size={14} />, title: 'Nesne Silgisi' },
              { id: 'lasso', icon: <Lasso size={14} />, title: 'Kement Seçim (Taşı/Sil)' },
            ] as { id: ActiveCanvasTool; icon: React.ReactNode; title: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              title={item.title}
              onClick={() => setTool(item.id)}
              className="flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
              style={{
                backgroundColor: tool === item.id ? 'var(--accent-soft)' : 'transparent',
                color: tool === item.id ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              {item.icon}
            </button>
          ))}

          <div className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          <button
            type="button"
            onClick={() => setShapeAssist((v) => !v)}
            title="Otomatik Şekil Düzeltme (Shape Assist)"
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer"
            style={{
              backgroundColor: shapeAssist ? 'var(--accent-soft)' : 'transparent',
              borderColor: shapeAssist ? 'var(--accent)' : 'var(--border)',
              color: shapeAssist ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Sparkles size={12} /> Şekil Düzelt
          </button>

          {/* Colors & Width */}
          <div className="ml-1 flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="h-4 w-4 rounded-full border cursor-pointer"
                style={{
                  backgroundColor: c,
                  borderColor: color === c ? 'var(--accent)' : 'var(--border)',
                  transform: color === c ? 'scale(1.2)' : undefined,
                }}
              />
            ))}
            <input
              type="range"
              min={1}
              max={12}
              value={strokeWidth}
              onChange={(e) => setStrokeWidth(Number(e.target.value))}
              className="ml-1 w-14 accent-[var(--accent)]"
            />
          </div>
        </div>

        {/* Right: Paper Template, Obsidian Note Card, Undo/Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={data.template ?? 'dark'}
            onChange={(e) => {
              const tpl = e.target.value as PaperTemplate;
              void persist({ ...data, template: tpl, bgColor: tpl === 'dark' ? '#0f172a' : '#fcfbf9' });
            }}
            className="rounded-lg border px-2 py-1 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
          >
            <option value="dark">Koyu Tahta</option>
            <option value="blank">Boş Beyaz</option>
            <option value="lined">Çizgili Defter</option>
            <option value="grid">Kareli Defter</option>
            <option value="dotted">Noktalı Defter</option>
          </select>

          <button
            type="button"
            onClick={() => setCardPickerOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}
          >
            <StickyNote size={13} /> Not Kartı Ekle
          </button>

          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={() => {
                void persist({
                  ...data,
                  elements: data.elements.filter((el) => !selectedIds.has(el.id)),
                });
                setSelectedIds(new Set());
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 cursor-pointer"
              style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
            >
              <Trash2 size={12} /> Seçiliyi Sil ({selectedIds.size})
            </button>
          )}

          <button
            type="button"
            onClick={() => void persist({ ...data, elements: data.elements.slice(0, -1) })}
            disabled={data.elements.length === 0}
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Undo2 size={13} />
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Download size={13} /> PNG
          </button>
        </div>
      </div>

      {/* Favorite Pens Sub-Bar (Samsung Notes signature!) */}
      <div
        className="flex flex-wrap items-center gap-2 border-b px-4 py-1.5 text-[11px]"
        style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-subtle)' }}
      >
        <span className="font-semibold opacity-60 whitespace-nowrap">Favori Kalemler:</span>
        {(data.favoritePens ?? DEFAULT_FAVORITES).map((fp) => (
          <button
            key={fp.id}
            type="button"
            onClick={() => {
              setTool(fp.tool);
              setColor(fp.color);
              setStrokeWidth(fp.strokeWidth);
            }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: fp.color }} />
            <span className="capitalize">{fp.tool}</span>
            <span className="opacity-50">{fp.strokeWidth}px</span>
          </button>
        ))}
        <button
          type="button"
          onClick={addFavoritePen}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: 'var(--accent)' }}
        >
          <Star size={11} /> Mevcut Kalemi Sabitle
        </button>

        {linkingFromCardId && (
          <span className="ml-auto font-semibold" style={{ color: 'var(--accent)' }}>
            Bağlamak için hedef not kartına tıkla... (İptal: sağ üst X)
          </span>
        )}
      </div>

      {/* Obsidian Canvas Note Card Picker Popover */}
      {cardPickerOpen && (
        <div
          className="border-b px-4 py-2 flex flex-wrap items-center gap-1.5 text-xs"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        >
          <span className="font-semibold mr-1">Tahtaya ekle:</span>
          {workspaceNotes.slice(0, 12).map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => addNoteCard(n)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-primary)' }}
            >
              <span>{n.icon}</span> {n.title || 'İsimsiz'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCardPickerOpen(false)}
            className="ml-auto p-1 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Stage with Canvas + Floating Obsidian Note Cards */}
      <div
        className="relative flex flex-1 items-center justify-center overflow-auto p-4"
        style={{ backgroundColor: 'var(--bg-tertiary)' }}
        onPointerMove={(e) => {
          if (!draggingCard) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = Math.max(10, e.clientX - rect.left - draggingCard.ox);
          const y = Math.max(10, e.clientY - rect.top - draggingCard.oy);
          setData((prev) => ({
            ...prev,
            cards: (prev.cards ?? []).map((c) => (c.id === draggingCard.id ? { ...c, x, y } : c)),
          }));
        }}
        onPointerUp={() => {
          if (draggingCard) {
            setDraggingCard(null);
            void persist(data);
          }
        }}
      >
        <div className="relative inline-block">
          <canvas
            ref={canvasRef}
            width={1400}
            height={860}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            className="max-h-[76vh] max-w-full rounded-2xl border shadow-2xl touch-none cursor-crosshair"
            style={{ borderColor: 'var(--border)' }}
          />

          {/* Floating Draggable Note Cards (Obsidian Canvas) */}
          {(data.cards ?? []).map((card) => (
            <div
              key={card.id}
              onClick={() => handleCardClickForLink(card.id)}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (linkingFromCardId) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setDraggingCard({
                  id: card.id,
                  ox: e.clientX - rect.left,
                  oy: e.clientY - rect.top,
                });
              }}
              style={{
                left: `${card.x}px`,
                top: `${card.y}px`,
                width: `${card.w}px`,
                backgroundColor: 'var(--bg-secondary)',
                borderColor: linkingFromCardId === card.id ? 'var(--accent)' : 'var(--border)',
                boxShadow: 'var(--shadow)',
              }}
              className="absolute z-10 rounded-xl border p-3 text-xs cursor-move select-none"
            >
              <div className="mb-1 flex items-center justify-between gap-1">
                <span className="truncate font-bold">
                  {card.icon} {card.title}
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    title="Başka karta okla bağla"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLinkingFromCardId(card.id);
                    }}
                    className="p-0.5 hover:text-[var(--accent)] cursor-pointer"
                  >
                    <Link2 size={12} />
                  </button>
                  <button
                    type="button"
                    title="Notu aç"
                    onClick={(e) => {
                      e.stopPropagation();
                      openNote(card.noteId);
                    }}
                    className="p-0.5 hover:text-[var(--accent)] cursor-pointer"
                  >
                    <ExternalLink size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void persist({
                        ...data,
                        cards: (data.cards ?? []).filter((c) => c.id !== card.id),
                        links: (data.links ?? []).filter(
                          (l) => l.fromCardId !== card.id && l.toCardId !== card.id
                        ),
                      });
                    }}
                    className="p-0.5 hover:text-[var(--danger)] cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              </div>
              <p className="line-clamp-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {card.snippet || 'Not içeriği...'}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
