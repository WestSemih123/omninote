import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, degrees, rgb, StandardFonts } from 'pdf-lib';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Trash2,
  MessageSquarePlus,
  Download,
  Save,
  X,
  Pencil,
  Highlighter,
  Undo2,
  Eraser,
  MousePointer2,
  ScanText,
  FilePlus2,
  ArrowLeftRight,
  Search,
  Columns2,
  CornerDownRight,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';
import type { Note, PdfAnnotation, PdfMetaData, PdfStroke } from '../../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

type PdfTool = 'select' | 'pen' | 'highlighter' | 'note';

const DRAW_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#111827'];

function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 0.9, g: 0.15, b: 0.15 };
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

function parseMeta(raw: string): PdfMetaData {
  try {
    const parsed = JSON.parse(raw) as Partial<PdfMetaData>;
    return {
      annotations: parsed.annotations ?? [],
      strokes: parsed.strokes ?? [],
      rotations: parsed.rotations ?? {},
      deletedPages: parsed.deletedPages ?? [],
    };
  } catch {
    return { annotations: [], strokes: [], rotations: {}, deletedPages: [] };
  }
}

interface PdfEditorProps {
  note: Note;
}

export const PdfEditor: React.FC<PdfEditorProps> = ({ note }) => {
  const [meta, setMeta] = useState<PdfMetaData>(() => parseMeta(note.content));
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.2);
  const [tool, setTool] = useState<PdfTool>('select');
  const [drawColor, setDrawColor] = useState('#ef4444');
  const [brushWidth, setBrushWidth] = useState(4);
  const [draftStroke, setDraftStroke] = useState<PdfStroke | null>(null);

  const [pendingNote, setPendingNote] = useState<{ x: number; y: number } | null>(null);
  const [annotationText, setAnnotationText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const mergeInputRef = useRef<HTMLInputElement | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const openNote = useAppStore((s) => s.openNote);
  const openInSplit = useAppStore((s) => s.openInSplit);
  const splitNoteId = useAppStore((s) => s.splitNoteId);
  const lang = useAppStore((s) => s.appearance.language);

  useEffect(() => {
    setMeta(parseMeta(note.content));
    setCurrentPage(1);
    setDraftStroke(null);
  }, [note.id]);

  // Load PDF binary from IndexedDB
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!note.fileId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const stored = await db.files.get(note.fileId);
      if (!stored || cancelled) {
        setLoading(false);
        return;
      }
      const bytes = await stored.blob.arrayBuffer();
      const task = pdfjsLib.getDocument({ data: bytes });
      const doc = await task.promise;
      if (!cancelled) {
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [note.fileId]);

  const activePages = Array.from({ length: numPages }, (_, i) => i + 1).filter(
    (p) => !meta.deletedPages.includes(p)
  );
  const actualPageNumber =
    activePages[Math.min(currentPage - 1, Math.max(0, activePages.length - 1))] ?? 1;

  // Render current PDF page to canvas & sync drawing overlay dimensions
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || activePages.length === 0) return;
    let cancelled = false;
    (async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }
        const page = await pdfDoc.getPage(actualPageNumber);
        if (cancelled) return;
        const extraRot = meta.rotations[actualPageNumber] ?? 0;
        const viewport = page.getViewport({ scale, rotation: (page.rotate + extraRot) % 360 });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;

        if (drawCanvasRef.current) {
          drawCanvasRef.current.width = viewport.width;
          drawCanvasRef.current.height = viewport.height;
        }

        const task = page.render({ canvas, canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch {
        // Ignore canceled render
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, actualPageNumber, scale, meta.rotations, activePages.length]);

  // Redraw strokes overlay whenever strokes, draftStroke, page, or zoom changes
  useEffect(() => {
    const overlay = drawCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, overlay.width, overlay.height);
    const pageStrokes = meta.strokes.filter((s) => s.page === actualPageNumber);
    const all = draftStroke ? [...pageStrokes, draftStroke] : pageStrokes;

    for (const s of all) {
      if (s.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const pxWidth = (s.width / 1000) * overlay.width;
      if (s.tool === 'highlighter') {
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = Math.max(8, pxWidth * 4.2);
      } else {
        ctx.globalAlpha = 1;
        ctx.lineWidth = Math.max(1.5, pxWidth);
      }
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * overlay.width, s.points[0].y * overlay.height);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * overlay.width, s.points[i].y * overlay.height);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [meta.strokes, draftStroke, actualPageNumber, scale, loading]);

  const saveMeta = async (next: PdfMetaData) => {
    setMeta(next);
    await db.notes.update(note.id, {
      content: JSON.stringify(next),
      updatedAt: Date.now(),
    });
  };

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === 'pen' || tool === 'highlighter') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const pt = getNormalizedPoint(e);
      setDraftStroke({
        id: crypto.randomUUID(),
        page: actualPageNumber,
        tool,
        color: drawColor,
        width: brushWidth,
        points: [pt, pt],
      });
    } else if (tool === 'note') {
      const pt = getNormalizedPoint(e);
      setPendingNote(pt);
      setAnnotationText('');
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draftStroke) return;
    const pt = getNormalizedPoint(e);
    setDraftStroke((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
  };

  const onPointerUp = () => {
    if (!draftStroke) return;
    const finished = draftStroke;
    setDraftStroke(null);
    void saveMeta({ ...meta, strokes: [...meta.strokes, finished] });
  };

  const handleUndoStroke = () => {
    const idx = [...meta.strokes].reverse().findIndex((s) => s.page === actualPageNumber);
    if (idx === -1) return;
    const realIdx = meta.strokes.length - 1 - idx;
    const next = meta.strokes.filter((_, i) => i !== realIdx);
    void saveMeta({ ...meta, strokes: next });
  };

  const handleClearPageStrokes = () => {
    void saveMeta({
      ...meta,
      strokes: meta.strokes.filter((s) => s.page !== actualPageNumber),
    });
  };

  const handleRotate = () => {
    const cur = meta.rotations[actualPageNumber] ?? 0;
    void saveMeta({
      ...meta,
      rotations: { ...meta.rotations, [actualPageNumber]: (cur + 90) % 360 },
    });
  };

  const handleMergePdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !note.fileId) return;
    const stored = await db.files.get(note.fileId);
    if (!stored) return;
    try {
      const baseDoc = await PDFDocument.load(await stored.blob.arrayBuffer());
      const otherDoc = await PDFDocument.load(await file.arrayBuffer());
      const copied = await baseDoc.copyPages(otherDoc, otherDoc.getPageIndices());
      for (const p of copied) baseDoc.addPage(p);
      const mergedBytes = await baseDoc.save();
      const mergedBlob = new Blob([mergedBytes as unknown as BlobPart], { type: 'application/pdf' });
      await db.files.update(note.fileId, { blob: mergedBlob, size: mergedBlob.size, updatedAt: Date.now() });
      const reloaded = await pdfjsLib.getDocument({ data: await mergedBlob.arrayBuffer() }).promise;
      setPdfDoc(reloaded);
      setNumPages(reloaded.numPages);
      setStatusMsg(`${copied.length} sayfa başarıyla birleştirildi!`);
      setTimeout(() => setStatusMsg(null), 2500);
    } catch {
      setStatusMsg('PDF birleştirilemedi.');
    }
  };

  const handleMovePage = async (dir: -1 | 1) => {
    if (!note.fileId || activePages.length < 2) return;
    const targetIdx = currentPage - 1 + dir;
    if (targetIdx < 0 || targetIdx >= activePages.length) return;
    const stored = await db.files.get(note.fileId);
    if (!stored) return;
    const doc = await PDFDocument.load(await stored.blob.arrayBuffer());
    const idxA = currentPage - 1;
    const idxB = targetIdx;
    const order = doc.getPageIndices();
    [order[idxA], order[idxB]] = [order[idxB], order[idxA]];
    const newDoc = await PDFDocument.create();
    const pages = await newDoc.copyPages(doc, order);
    for (const p of pages) newDoc.addPage(p);
    const bytes = await newDoc.save();
    const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
    await db.files.update(note.fileId, { blob, size: blob.size, updatedAt: Date.now() });
    const reloaded = await pdfjsLib.getDocument({ data: await blob.arrayBuffer() }).promise;
    setPdfDoc(reloaded);
    setNumPages(reloaded.numPages);
    setCurrentPage(targetIdx + 1);
  };

  const handleSearchPdfText = async (q: string) => {
    setSearchQuery(q);
    if (!pdfDoc || !q.trim()) {
      setSearchMatches([]);
      return;
    }
    const lower = q.trim().toLowerCase();
    const hits: number[] = [];
    for (let i = 0; i < activePages.length; i++) {
      const page = await pdfDoc.getPage(activePages[i]);
      const content = await page.getTextContent();
      const text = content.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .toLowerCase();
      if (text.includes(lower)) hits.push(i + 1);
    }
    setSearchMatches(hits);
    if (hits.length > 0) setCurrentPage(hits[0]);
  };

  const ensureCompanionNote = async (): Promise<string> => {
    if (splitNoteId && splitNoteId !== note.id) {
      const existingSplit = await db.notes.get(splitNoteId);
      if (existingSplit && existingSplit.type === 'note' && !existingSplit.deletedAt) {
        return existingSplit.id;
      }
    }
    const companionTitle = `${note.title || 'PDF'} — Notlar`;
    const existing = await db.notes
      .where('workspaceId')
      .equals(note.workspaceId)
      .filter((n) => !n.deletedAt && n.type === 'note' && n.title === companionTitle)
      .first();
    if (existing) {
      openInSplit(existing.id);
      return existing.id;
    }
    const now = Date.now();
    const id = crypto.randomUUID();
    await db.notes.add({
      id,
      workspaceId: note.workspaceId,
      parentId: note.parentId,
      type: 'note',
      title: companionTitle,
      icon: '📝',
      cover: null,
      content: `<h2>📕 ${note.title || 'PDF'} — Alıntılar & Notlar</h2><p></p>`,
      plainText: `${note.title} alıntılar notlar`,
      tags: ['pdf-notu'],
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: 99,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    openInSplit(id);
    return id;
  };

  const sendQuoteToSideNote = async (quoteText: string, pageNum: number) => {
    const targetId = await ensureCompanionNote();
    const target = await db.notes.get(targetId);
    if (!target) return;
    const block = `<blockquote><p><strong>[📕 ${note.title || 'PDF'} • s.${pageNum}]</strong> ${quoteText}</p></blockquote><p></p>`;
    const nextHtml = `${target.content || ''}${block}`;
    await db.notes.update(targetId, {
      content: nextHtml,
      plainText: `${target.plainText} [s.${pageNum}] ${quoteText}`,
      updatedAt: Date.now(),
    });
    setStatusMsg(`Alıntı yan nota aktarıldı (s.${pageNum})!`);
    setTimeout(() => setStatusMsg(null), 2000);
  };

  const handleDeletePage = () => {
    if (activePages.length <= 1) return;
    const nextDeleted = [...meta.deletedPages, actualPageNumber];
    void saveMeta({ ...meta, deletedPages: nextDeleted });
    setCurrentPage((p) => Math.max(1, Math.min(p, activePages.length - 1)));
  };

  const handleAddAnnotation = () => {
    if (!pendingNote || !annotationText.trim()) return;
    const ann: PdfAnnotation = {
      id: crypto.randomUUID(),
      page: actualPageNumber,
      x: pendingNote.x,
      y: pendingNote.y,
      text: annotationText.trim(),
      color: drawColor,
    };
    void saveMeta({ ...meta, annotations: [...meta.annotations, ann] });
    setPendingNote(null);
    setAnnotationText('');
  };

  const handleRemoveAnnotation = (id: string) => {
    void saveMeta({
      ...meta,
      annotations: meta.annotations.filter((a) => a.id !== id),
    });
  };

  const handleOcrCurrentPage = async () => {
    if (!canvasRef.current) return;
    setOcrRunning(true);
    setStatusMsg(`Sayfa ${currentPage} taranıyor (OCR)...`);
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const Tesseract = await import('tesseract.js');
      const res = await Tesseract.recognize(dataUrl, 'tur+eng');
      const text = res.data.text.trim();
      if (text) {
        const now = Date.now();
        const newId = crypto.randomUUID();
        const html = text
          .split('\n')
          .map((l) => `<p>${l}</p>`)
          .join('');
        await db.notes.add({
          id: newId,
          workspaceId: note.workspaceId,
          parentId: note.parentId,
          type: 'note',
          title: `${note.title} — Sayfa ${currentPage} OCR`,
          icon: '📝',
          cover: null,
          content: html,
          plainText: text,
          tags: ['ocr', 'pdf'],
          isFavorite: false,
          isPinned: false,
          isLocked: false,
          order: 99,
          version: 1,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        });
        setStatusMsg('OCR tamamlandı! Metin yeni not olarak açıldı.');
        openNote(newId, true);
      } else {
        setStatusMsg('Bu sayfada okunabilir metin bulunamadı.');
      }
    } catch {
      setStatusMsg('OCR çalıştırılamadı.');
    } finally {
      setOcrRunning(false);
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  const buildEditedPdfBytes = async (): Promise<Uint8Array | null> => {
    if (!note.fileId) return null;
    const stored = await db.files.get(note.fileId);
    if (!stored) return null;
    const bytes = await stored.blob.arrayBuffer();
    const doc = await PDFDocument.load(bytes);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    const pages = doc.getPages();
    for (let i = 0; i < pages.length; i++) {
      const pageNum = i + 1;
      const page = pages[i];
      const rot = meta.rotations[pageNum] ?? 0;
      if (rot) {
        page.setRotation(degrees((page.getRotation().angle + rot) % 360));
      }
      const { width, height } = page.getSize();

      // Bake freehand pen & highlighter strokes into the PDF
      const strokes = meta.strokes.filter((s) => s.page === pageNum);
      for (const s of strokes) {
        const { r, g, b } = hexToRgb01(s.color);
        const thickness =
          s.tool === 'highlighter'
            ? Math.max(8, (s.width / 1000) * width * 4.2)
            : Math.max(1.2, (s.width / 1000) * width);
        const opacity = s.tool === 'highlighter' ? 0.35 : 1;

        for (let k = 1; k < s.points.length; k++) {
          const p0 = s.points[k - 1];
          const p1 = s.points[k];
          page.drawLine({
            start: { x: p0.x * width, y: height - p0.y * height },
            end: { x: p1.x * width, y: height - p1.y * height },
            thickness,
            color: rgb(r, g, b),
            opacity,
          });
        }
      }

      // Bake text annotations
      const anns = meta.annotations.filter((a) => a.page === pageNum);
      for (const ann of anns) {
        const { r, g, b } = hexToRgb01(ann.color);
        const safeText = ann.text.replace(/[^\x20-\x7E]/g, (ch) => {
          const map: Record<string, string> = {
            ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I',
            ö: 'o', Ö: 'O', ş: 's', Ş: 'S', ü: 'u', Ü: 'U',
          };
          return map[ch] ?? '?';
        });
        page.drawText(safeText, {
          x: Math.max(10, ann.x * width),
          y: Math.max(10, height - ann.y * height),
          size: 13,
          font,
          color: rgb(r, g, b),
        });
      }
    }

    const sortedDel = [...meta.deletedPages].sort((a, b) => b - a);
    for (const delPage of sortedDel) {
      if (doc.getPageCount() > 1 && delPage >= 1 && delPage <= doc.getPageCount()) {
        doc.removePage(delPage - 1);
      }
    }

    return doc.save();
  };

  const handleExportPdf = async () => {
    const edited = await buildEditedPdfBytes();
    if (!edited) return;
    const blob = new Blob([edited as unknown as BlobPart], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'document'}-edited.pdf`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Çizimler ve düzenlemelerle birlikte PDF indirildi!');
    setTimeout(() => setStatusMsg(null), 2200);
  };

  const handleSaveIntoVault = async () => {
    if (!note.fileId) return;
    const edited = await buildEditedPdfBytes();
    if (!edited) return;
    const blob = new Blob([edited as unknown as BlobPart], { type: 'application/pdf' });
    await db.files.update(note.fileId, { blob, size: blob.size, updatedAt: Date.now() });
    await saveMeta({ annotations: [], strokes: [], rotations: {}, deletedPages: [] });
    const task = pdfjsLib.getDocument({ data: await blob.arrayBuffer() });
    const reloaded = await task.promise;
    setPdfDoc(reloaded);
    setNumPages(reloaded.numPages);
    setCurrentPage(1);
    setStatusMsg('Tüm çizimler ve düzenlemeler PDF dosyasına kalıcı işlendi!');
    setTimeout(() => setStatusMsg(null), 2500);
  };

  const pageAnnotations = meta.annotations.filter((a) => a.page === actualPageNumber);
  const pageStrokeCount = meta.strokes.filter((s) => s.page === actualPageNumber).length;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* PDF Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        {/* Left: Page Nav + Zoom */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="min-w-14 text-center font-medium" style={{ color: 'var(--text-primary)' }}>
            {activePages.length > 0 ? `${currentPage} / ${activePages.length}` : '0 / 0'}
          </span>
          <button
            type="button"
            disabled={currentPage >= activePages.length}
            onClick={() => setCurrentPage((p) => Math.min(activePages.length, p + 1))}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight size={15} />
          </button>

          <div className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ZoomOut size={14} />
          </button>
          <span className="w-10 text-center">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ZoomIn size={14} />
          </button>
        </div>

        {/* Center: Drawing & Annotation Tools */}
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'select', icon: <MousePointer2 size={13} />, label: 'Gezin' },
              { id: 'pen', icon: <Pencil size={13} />, label: 'Kalem' },
              { id: 'highlighter', icon: <Highlighter size={13} />, label: 'Fosforlu' },
              { id: 'note', icon: <MessageSquarePlus size={13} />, label: 'Not' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTool(item.id)}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer"
              style={{
                backgroundColor: tool === item.id ? 'var(--accent-soft)' : 'transparent',
                borderColor: tool === item.id ? 'var(--accent)' : 'var(--border)',
                color: tool === item.id ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              {item.icon} {item.label}
            </button>
          ))}

          {(tool === 'pen' || tool === 'highlighter' || tool === 'note') && (
            <div className="ml-1 flex items-center gap-1">
              {DRAW_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setDrawColor(c)}
                  className="h-4 w-4 rounded-full border cursor-pointer"
                  style={{
                    backgroundColor: c,
                    borderColor: drawColor === c ? 'var(--accent)' : 'var(--border)',
                    transform: drawColor === c ? 'scale(1.2)' : undefined,
                  }}
                />
              ))}
              {(tool === 'pen' || tool === 'highlighter') && (
                <input
                  type="range"
                  min={2}
                  max={14}
                  value={brushWidth}
                  onChange={(e) => setBrushWidth(Number(e.target.value))}
                  title="Kalınlık"
                  className="ml-1 w-14 accent-[var(--accent)]"
                />
              )}
            </div>
          )}

          {pageStrokeCount > 0 && (
            <>
              <button
                type="button"
                onClick={handleUndoStroke}
                title="Son Çizimi Geri Al"
                className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                onClick={handleClearPageStrokes}
                title="Bu Sayfadaki Çizimleri Temizle"
                className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
              >
                <Eraser size={13} />
              </button>
            </>
          )}
        </div>

        {/* Right: Side Note, Merge, Search, OCR & Save/Export */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => void ensureCompanionNote()}
            title="PDF Yanına Not Aç (Split View)"
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
          >
            <Columns2 size={13} /> {t(lang, 'pdfOpenSideNote')}
          </button>

          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            title="PDF İçinde Metin Ara"
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{
              borderColor: searchOpen ? 'var(--accent)' : 'var(--border)',
              color: searchOpen ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <Search size={13} />
          </button>

          <button
            type="button"
            onClick={() => mergeInputRef.current?.click()}
            title="Başka PDF Birleştir (Merge)"
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <FilePlus2 size={13} /> Birleştir
          </button>
          <input
            ref={mergeInputRef}
            type="file"
            accept=".pdf"
            className="hidden"
            onChange={handleMergePdf}
          />

          <button
            type="button"
            onClick={() => void handleMovePage(-1)}
            disabled={currentPage <= 1}
            title="Sayfayı Sola Taşı"
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <ArrowLeftRight size={12} />
          </button>

          <button
            type="button"
            disabled={ocrRunning}
            onClick={() => void handleOcrCurrentPage()}
            title="Bu Sayfayı OCR ile Metne Çevir"
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}
          >
            <ScanText size={13} /> OCR
          </button>

          <button
            type="button"
            onClick={handleRotate}
            title="Sayfayı 90° Döndür"
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <RotateCw size={13} />
          </button>

          <button
            type="button"
            onClick={handleDeletePage}
            disabled={activePages.length <= 1}
            title="Bu Sayfayı Sil"
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
          >
            <Trash2 size={13} />
          </button>

          <button
            type="button"
            onClick={() => void handleSaveIntoVault()}
            title="Çizimleri PDF'e Kalıcı İşle"
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--success)' }}
          >
            <Save size={13} /> Kalıcı İşle
          </button>

          <button
            type="button"
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Download size={13} /> PDF İndir
          </button>
        </div>
      </div>

      {searchOpen && (
        <div
          className="flex items-center gap-2 border-b px-4 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-subtle)' }}
        >
          <Search size={13} style={{ color: 'var(--accent)' }} />
          <input
            autoFocus
            type="text"
            value={searchQuery}
            onChange={(e) => void handleSearchPdfText(e.target.value)}
            placeholder="PDF içinde kelime ara..."
            className="flex-1 bg-transparent outline-none"
          />
          {searchMatches.length > 0 && (
            <div className="flex items-center gap-1">
              <span style={{ color: 'var(--text-muted)' }}>Bulunan sayfalar:</span>
              {searchMatches.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCurrentPage(p)}
                  className="rounded px-1.5 py-0.5 font-semibold cursor-pointer"
                  style={{
                    backgroundColor: currentPage === p ? 'var(--accent)' : 'var(--accent-soft)',
                    color: currentPage === p ? 'var(--accent-text)' : 'var(--accent)',
                  }}
                >
                  s.{p}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {statusMsg && (
        <div
          className="px-4 py-1.5 text-center text-xs font-medium"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {statusMsg}
        </div>
      )}

      {/* PDF Canvas + Drawing Overlay */}
      <div
        className="flex flex-1 justify-center overflow-auto p-6"
        style={{ backgroundColor: 'var(--bg-tertiary)' }}
      >
        {loading ? (
          <div className="self-center text-sm" style={{ color: 'var(--text-muted)' }}>
            PDF yükleniyor...
          </div>
        ) : (
          <div className="relative inline-block self-start shadow-2xl">
            <canvas ref={canvasRef} className="block rounded-md bg-white" />

            {/* Interactive Drawing & Click Overlay */}
            <canvas
              ref={drawCanvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="absolute inset-0 h-full w-full rounded-md touch-none"
              style={{
                cursor:
                  tool === 'pen' || tool === 'highlighter' || tool === 'note'
                    ? 'crosshair'
                    : 'default',
                pointerEvents: tool === 'select' ? 'none' : 'auto',
              }}
            />

            {/* Rendered Sticky Annotations */}
            {pageAnnotations.map((ann) => (
              <div
                key={ann.id}
                onClick={(e) => e.stopPropagation()}
                className="group absolute -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-white shadow-lg"
                style={{
                  left: `${ann.x * 100}%`,
                  top: `${ann.y * 100}%`,
                  backgroundColor: ann.color,
                }}
              >
                <span>{ann.text}</span>
                <button
                  type="button"
                  title={t(lang, 'pdfSendToNote')}
                  onClick={() => void sendQuoteToSideNote(ann.text, currentPage)}
                  className="ml-1.5 inline-flex opacity-80 hover:opacity-100 cursor-pointer"
                >
                  <CornerDownRight size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveAnnotation(ann.id)}
                  className="ml-1 inline-flex opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X size={11} />
                </button>
              </div>
            ))}

            {/* Pending Sticky Note Input */}
            {pendingNote && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute z-20 w-56 rounded-xl border p-2.5 shadow-xl"
                style={{
                  left: `${Math.min(75, pendingNote.x * 100)}%`,
                  top: `${Math.min(80, pendingNote.y * 100)}%`,
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border)',
                }}
              >
                <input
                  autoFocus
                  type="text"
                  value={annotationText}
                  onChange={(e) => setAnnotationText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddAnnotation();
                    if (e.key === 'Escape') setPendingNote(null);
                  }}
                  placeholder="PDF notunu yaz..."
                  className="mb-2 w-full rounded-lg border px-2 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setPendingNote(null)}
                    className="rounded px-2 py-0.5 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    İptal
                  </button>
                  <button
                    type="button"
                    onClick={handleAddAnnotation}
                    className="rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                  >
                    Ekle
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
