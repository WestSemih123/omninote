import React, { useEffect, useRef, useState } from 'react';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
} from 'docx';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Subscript,
  Superscript,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  IndentIncrease,
  IndentDecrease,
  Download,
  Undo2,
  Redo2,
  Table2,
  Image as ImageIcon,
  Link2,
  Search,
  Printer,
  RemoveFormatting,
  Minus,
  FilePlus2,
  Highlighter,
  Palette,
  ZoomIn,
  ZoomOut,
  X,
  FileText,
} from 'lucide-react';
import { db } from '../../db/database';
import type { Note } from '../../types';

interface WordEditorProps {
  note: Note;
}

const FONT_FAMILIES = [
  'Inter, sans-serif',
  'Arial, Helvetica, sans-serif',
  'Calibri, sans-serif',
  'Georgia, serif',
  'Times New Roman, serif',
  'Verdana, sans-serif',
  'Courier New, monospace',
];

const FONT_SIZES = [
  { label: '10pt', exec: '2' },
  { label: '12pt', exec: '3' },
  { label: '14pt', exec: '4' },
  { label: '18pt', exec: '5' },
  { label: '24pt', exec: '6' },
  { label: '32pt', exec: '7' },
];

function htmlToSimpleRtf(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '{\\rtf1\\ansi }';

  const encodeRtf = (s: string) =>
    Array.from(s)
      .map((ch) => {
        const code = ch.charCodeAt(0);
        if (ch === '\\' || ch === '{' || ch === '}') return `\\${ch}`;
        if (code < 128) return ch;
        const signed = code > 32767 ? code - 65536 : code;
        return `\\u${signed}?`;
      })
      .join('');

  const parts: string[] = ['{\\rtf1\\ansi\\ansicpg1254\\deff0{\\fonttbl{\\f0 Arial;}}'];
  for (const el of Array.from(root.children)) {
    const tag = el.tagName.toLowerCase();
    const txt = (el.textContent || '').trim();
    if (!txt && tag !== 'table') continue;
    if (tag === 'h1') parts.push(`\\pard\\b\\fs40 ${encodeRtf(txt)}\\b0\\fs24\\par`);
    else if (tag === 'h2') parts.push(`\\pard\\b\\fs32 ${encodeRtf(txt)}\\b0\\fs24\\par`);
    else if (tag === 'h3') parts.push(`\\pard\\b\\fs28 ${encodeRtf(txt)}\\b0\\fs24\\par`);
    else if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.querySelectorAll('li'));
      items.forEach((li, idx) => {
        const prefix = tag === 'ol' ? `${idx + 1}. ` : '\\bullet  ';
        parts.push(`\\pard\\li360 ${prefix}${encodeRtf((li.textContent || '').trim())}\\par`);
      });
    } else if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr'));
      for (const tr of rows) {
        const cells = Array.from(tr.querySelectorAll('td,th'));
        if (cells.length === 0) continue;
        parts.push('\\trowd');
        cells.forEach((_, ci) => parts.push(`\\cellx${(ci + 1) * 2400}`));
        cells.forEach((c) => parts.push(`\\pard\\intbl ${encodeRtf((c.textContent || '').trim())}\\cell`));
        parts.push('\\row');
      }
    } else {
      parts.push(`\\pard\\fs24 ${encodeRtf(txt)}\\par`);
    }
  }
  parts.push('}');
  return parts.join('\n');
}

export const WordEditor: React.FC<WordEditorProps> = ({ note }) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [zoom, setZoom] = useState(100);
  const [paperMode, setPaperMode] = useState(true);
  const [landscape, setLandscape] = useState(false);
  const [lineSpacing, setLineSpacing] = useState('1.6');
  const [showHeaderFooter, setShowHeaderFooter] = useState(false);
  const [docHeader, setDocHeader] = useState('');
  const [docFooter, setDocFooter] = useState('');
  const [textColor, setTextColor] = useState('#111827');
  const [highlightColor, setHighlightColor] = useState('#fef08a');

  const [tablePickerOpen, setTablePickerOpen] = useState(false);
  const [tableRowsCount, setTableRowsCount] = useState(3);
  const [tableColsCount, setTableColsCount] = useState(3);

  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [findMsg, setFindMsg] = useState('');

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [stats, setStats] = useState({ words: 0, chars: 0, pages: 1 });

  const computeStats = () => {
    const txt = editorRef.current?.innerText ?? '';
    const trimmed = txt.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = trimmed.length;
    const pages = Math.max(1, Math.ceil(words / 350));
    setStats({ words, chars, pages });
  };

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== note.content) {
      editorRef.current.innerHTML = note.content || '<p></p>';
    }
    computeStats();
  }, [note.id]);

  const scheduleSave = () => {
    if (!editorRef.current) return;
    computeStats();
    const html = editorRef.current.innerHTML;
    const text = editorRef.current.innerText;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      await db.notes.update(note.id, {
        content: html,
        plainText: text,
        updatedAt: Date.now(),
      });
    }, 300);
  };

  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    scheduleSave();
  };

  const insertHtmlAtCursor = (html: string) => {
    editorRef.current?.focus();
    const ok = document.execCommand('insertHTML', false, html);
    if (!ok && editorRef.current) {
      editorRef.current.innerHTML += html;
    }
    scheduleSave();
  };

  const handleInsertTable = () => {
    const r = Math.max(1, Math.min(20, tableRowsCount));
    const c = Math.max(1, Math.min(12, tableColsCount));
    const head = `<tr>${Array.from({ length: c }, (_, i) => `<th style="border:1px solid #cbd5e1;padding:8px;background:#f1f5f9;font-weight:700;">Sütun ${i + 1}</th>`).join('')}</tr>`;
    const body = Array.from(
      { length: Math.max(1, r - 1) },
      () =>
        `<tr>${Array.from({ length: c }, () => `<td style="border:1px solid #cbd5e1;padding:8px;">&nbsp;</td>`).join('')}</tr>`
    ).join('');
    insertHtmlAtCursor(
      `<table style="width:100%;border-collapse:collapse;margin:14px 0;"><tbody>${head}${body}</tbody></table><p><br/></p>`
    );
    setTablePickerOpen(false);
  };

  const handleInsertImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        insertHtmlAtCursor(
          `<div style="margin:14px 0;text-align:center;"><img src="${reader.result}" alt="Belge Görseli" style="max-width:100%;height:auto;border-radius:8px;" /></div><p><br/></p>`
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleInsertLink = () => {
    const url = window.prompt('Bağlantı URL adresini girin (ör. https://...):', 'https://');
    if (!url || !url.trim()) return;
    const sel = window.getSelection()?.toString().trim();
    if (sel) {
      exec('createLink', url.trim());
    } else {
      insertHtmlAtCursor(
        `<a href="${url.trim()}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;text-decoration:underline;">${url.trim()}</a>`
      );
    }
  };

  const handleInsertPageBreak = () => {
    insertHtmlAtCursor(
      `<div contenteditable="false" data-page-break="true" style="page-break-after:always;border-top:2px dashed #94a3b8;margin:28px 0;padding-top:4px;text-align:center;font-size:10px;color:#64748b;user-select:none;">─── Sayfa Sonu ───</div><p><br/></p>`
    );
  };

  const handleFindNext = () => {
    if (!findQuery.trim()) return;
    const w = window as unknown as { find?: (q: string) => boolean };
    const found = w.find ? w.find(findQuery) : false;
    setFindMsg(found ? 'Eşleşme bulundu' : 'Eşleşme bulunamadı');
  };

  const handleReplaceAll = () => {
    if (!editorRef.current || !findQuery) return;
    const walker = document.createTreeWalker(editorRef.current, NodeFilter.SHOW_TEXT);
    let count = 0;
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const n of nodes) {
      if (n.nodeValue && n.nodeValue.includes(findQuery)) {
        const parts = n.nodeValue.split(findQuery);
        count += parts.length - 1;
        n.nodeValue = parts.join(replaceQuery);
      }
    }
    setFindMsg(`${count} eşleşme değiştirildi`);
    scheduleSave();
  };

  const handleExportDocx = async () => {
    const container = editorRef.current;
    if (!container) return;

    const children: (Paragraph | Table)[] = [];

    const parseRuns = (el: HTMLElement): TextRun[] => {
      const runs: TextRun[] = [];
      const walk = (node: Node, style: { bold?: boolean; italics?: boolean; underline?: boolean; strike?: boolean; color?: string }) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent ?? '';
          if (text) {
            runs.push(
              new TextRun({
                text,
                bold: style.bold,
                italics: style.italics,
                strike: style.strike,
                underline: style.underline ? {} : undefined,
                color: style.color?.replace('#', ''),
              })
            );
          }
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const ce = node as HTMLElement;
        const tag = ce.tagName.toLowerCase();
        const next = { ...style };
        if (tag === 'strong' || tag === 'b') next.bold = true;
        if (tag === 'em' || tag === 'i') next.italics = true;
        if (tag === 'u') next.underline = true;
        if (tag === 's' || tag === 'strike' || tag === 'del') next.strike = true;
        if (ce.style?.color && ce.style.color.startsWith('#')) next.color = ce.style.color;
        for (const ch of Array.from(ce.childNodes)) walk(ch, next);
      };
      walk(el, {});
      return runs.length > 0 ? runs : [new TextRun(el.innerText)];
    };

    const getAlign = (el: HTMLElement) => {
      const ta = el.style?.textAlign;
      if (ta === 'center') return AlignmentType.CENTER;
      if (ta === 'right') return AlignmentType.RIGHT;
      if (ta === 'justify') return AlignmentType.JUSTIFIED;
      return AlignmentType.LEFT;
    };

    const blocks = Array.from(container.children);
    if (blocks.length === 0) {
      children.push(new Paragraph({ children: [new TextRun(container.innerText)] }));
    } else {
      for (const node of blocks) {
        const el = node as HTMLElement;
        const tag = el.tagName.toLowerCase();
        if (el.dataset.pageBreak === 'true') {
          children.push(new Paragraph({ pageBreakBefore: true }));
          continue;
        }
        if (tag === 'table') {
          const trs = Array.from(el.querySelectorAll('tr'));
          const rows = trs.map(
            (tr) =>
              new TableRow({
                children: Array.from(tr.querySelectorAll('td,th')).map(
                  (cell) =>
                    new TableCell({
                      children: [new Paragraph({ children: parseRuns(cell as HTMLElement) })],
                    })
                ),
              })
          );
          if (rows.length > 0) {
            children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
          }
          continue;
        }
        if (tag === 'ul' || tag === 'ol') {
          for (const li of Array.from(el.querySelectorAll('li'))) {
            children.push(
              new Paragraph({
                children: parseRuns(li as HTMLElement),
                bullet: { level: 0 },
              })
            );
          }
          continue;
        }
        const text = el.innerText.trim();
        if (!text) continue;
        const alignment = getAlign(el);
        if (tag === 'h1') {
          children.push(new Paragraph({ children: parseRuns(el), heading: HeadingLevel.HEADING_1, alignment }));
        } else if (tag === 'h2') {
          children.push(new Paragraph({ children: parseRuns(el), heading: HeadingLevel.HEADING_2, alignment }));
        } else if (tag === 'h3') {
          children.push(new Paragraph({ children: parseRuns(el), heading: HeadingLevel.HEADING_3, alignment }));
        } else {
          children.push(new Paragraph({ children: parseRuns(el), alignment }));
        }
      }
    }

    const doc = new Document({
      sections: [{ properties: {}, children }],
    });
    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'document'}.docx`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handleExportRtf = () => {
    const rtf = htmlToSimpleRtf(editorRef.current?.innerHTML || '');
    const blob = new Blob([rtf], { type: 'application/rtf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'document'}.rtf`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handleExportHtml = () => {
    const htmlDoc = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"/><title>${note.title || 'Belge'}</title><style>body{font-family:Inter,Arial,sans-serif;max-width:820px;margin:40px auto;line-height:${lineSpacing};color:#111827;}table{width:100%;border-collapse:collapse;}td,th{border:1px solid #cbd5e1;padding:8px;}</style></head><body>${editorRef.current?.innerHTML || ''}</body></html>`;
    const blob = new Blob([htmlDoc], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'document'}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handlePrint = () => {
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) {
      window.print();
      return;
    }
    w.document.write(`<!DOCTYPE html><html><head><title>${note.title || 'Belge'}</title><style>@page{size:${landscape ? 'A4 landscape' : 'A4 portrait'};margin:20mm;}body{font-family:Inter,Arial,sans-serif;line-height:${lineSpacing};color:#111827;margin:0;}table{width:100%;border-collapse:collapse;}td,th{border:1px solid #cbd5e1;padding:8px;}img{max-width:100%;height:auto;}.hf{font-size:11px;color:#64748b;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:18px;}.ft{font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:6px;margin-top:24px;text-align:center;}</style></head><body>${docHeader ? `<div class="hf">${docHeader}</div>` : ''}${editorRef.current?.innerHTML || ''}${docFooter ? `<div class="ft">${docFooter}</div>` : ''}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Ribbon Toolbar Row 1: Typography, Formatting, Colors, Lists, Insert */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {/* Undo / Redo */}
          <button type="button" title="Geri Al" onClick={() => exec('undo')} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"><Undo2 size={13} /></button>
          <button type="button" title="İleri Al" onClick={() => exec('redo')} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"><Redo2 size={13} /></button>

          <div className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          {/* Style Dropdown */}
          <select
            aria-label="Paragraf Stili"
            onChange={(e) => {
              if (e.target.value) exec('formatBlock', e.target.value);
              e.target.value = '';
            }}
            defaultValue=""
            className="h-7 rounded-lg border px-2 text-[11px] font-medium outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="" disabled>Stil</option>
            <option value="P">Normal Metin</option>
            <option value="H1">Başlık 1</option>
            <option value="H2">Başlık 2</option>
            <option value="H3">Başlık 3</option>
            <option value="BLOCKQUOTE">Alıntı</option>
          </select>

          {/* Font Family */}
          <select
            aria-label="Yazı Tipi"
            onChange={(e) => exec('fontName', e.target.value)}
            defaultValue="Inter, sans-serif"
            className="h-7 max-w-[125px] rounded-lg border px-1.5 text-[11px] outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f}>{f.split(',')[0]}</option>
            ))}
          </select>

          {/* Font Size */}
          <select
            aria-label="Yazı Boyutu"
            onChange={(e) => exec('fontSize', e.target.value)}
            defaultValue="3"
            className="h-7 rounded-lg border px-1.5 text-[11px] outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            {FONT_SIZES.map((s) => (
              <option key={s.exec} value={s.exec}>{s.label}</option>
            ))}
          </select>

          <div className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          {/* Inline Formatting */}
          {[
            { icon: <Bold size={13} />, cmd: 'bold', title: 'Kalın (Ctrl+B)' },
            { icon: <Italic size={13} />, cmd: 'italic', title: 'İtalik (Ctrl+I)' },
            { icon: <Underline size={13} />, cmd: 'underline', title: 'Altı Çizili (Ctrl+U)' },
            { icon: <Strikethrough size={13} />, cmd: 'strikeThrough', title: 'Üstü Çizili' },
            { icon: <Subscript size={13} />, cmd: 'subscript', title: 'Alt Simge' },
            { icon: <Superscript size={13} />, cmd: 'superscript', title: 'Üst Simge' },
            { icon: <RemoveFormatting size={13} />, cmd: 'removeFormat', title: 'Biçimi Temizle' },
          ].map((b, i) => (
            <button
              key={i}
              type="button"
              title={b.title}
              onClick={() => exec(b.cmd)}
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              {b.icon}
            </button>
          ))}

          {/* Text Color & Highlight */}
          <label title="Yazı Rengi" className="flex h-7 items-center gap-0.5 rounded-lg px-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <Palette size={13} style={{ color: textColor }} />
            <input
              type="color"
              value={textColor}
              onChange={(e) => {
                setTextColor(e.target.value);
                exec('foreColor', e.target.value);
              }}
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
          <label title="Vurgu Rengi" className="flex h-7 items-center gap-0.5 rounded-lg px-1.5 hover:bg-[var(--bg-hover)] cursor-pointer">
            <Highlighter size={13} />
            <input
              type="color"
              value={highlightColor}
              onChange={(e) => {
                setHighlightColor(e.target.value);
                exec('hiliteColor', e.target.value);
              }}
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>

          <div className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          {/* Alignment, Lists, Indent */}
          {[
            { icon: <AlignLeft size={13} />, cmd: 'justifyLeft', title: 'Sola Yasla' },
            { icon: <AlignCenter size={13} />, cmd: 'justifyCenter', title: 'Ortala' },
            { icon: <AlignRight size={13} />, cmd: 'justifyRight', title: 'Sağa Yasla' },
            { icon: <AlignJustify size={13} />, cmd: 'justifyFull', title: 'İki Yana Yasla' },
            { icon: <List size={13} />, cmd: 'insertUnorderedList', title: 'Madde Listesi' },
            { icon: <ListOrdered size={13} />, cmd: 'insertOrderedList', title: 'Numaralı Liste' },
            { icon: <IndentDecrease size={13} />, cmd: 'outdent', title: 'Girintiyi Azalt' },
            { icon: <IndentIncrease size={13} />, cmd: 'indent', title: 'Girintiyi Artır' },
          ].map((b, i) => (
            <button
              key={i}
              type="button"
              title={b.title}
              onClick={() => exec(b.cmd)}
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              {b.icon}
            </button>
          ))}

          {/* Line spacing */}
          <select
            aria-label="Satır Aralığı"
            title="Satır Aralığı"
            value={lineSpacing}
            onChange={(e) => setLineSpacing(e.target.value)}
            className="h-7 rounded-lg border px-1.5 text-[11px] outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="1.15">1.15×</option>
            <option value="1.4">1.4×</option>
            <option value="1.6">1.6×</option>
            <option value="2.0">2.0×</option>
          </select>

          <div className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          {/* Insert Controls */}
          <div className="relative">
            <button
              type="button"
              title="Tablo Ekle"
              onClick={() => setTablePickerOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border)' }}
            >
              <Table2 size={13} /> Tablo
            </button>
            {tablePickerOpen && (
              <div
                className="absolute left-0 top-8 z-30 w-52 rounded-xl border p-3 shadow-xl space-y-2"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                <div className="text-[11px] font-bold">Tablo Ekle</div>
                <div className="flex items-center gap-2 text-[11px]">
                  <label className="flex-1">
                    Satır
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={tableRowsCount}
                      onChange={(e) => setTableRowsCount(Number(e.target.value))}
                      className="mt-0.5 w-full rounded border px-2 py-1"
                      style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                    />
                  </label>
                  <label className="flex-1">
                    Sütun
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={tableColsCount}
                      onChange={(e) => setTableColsCount(Number(e.target.value))}
                      className="mt-0.5 w-full rounded border px-2 py-1"
                      style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={handleInsertTable}
                  className="w-full rounded-lg py-1.5 text-[11px] font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                >
                  Ekle ({tableRowsCount}×{tableColsCount})
                </button>
              </div>
            )}
          </div>

          <label
            title="Görsel Ekle"
            className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <ImageIcon size={13} /> Görsel
            <input type="file" accept="image/*" className="hidden" onChange={handleInsertImage} />
          </label>

          <button type="button" title="Bağlantı Ekle" onClick={handleInsertLink} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"><Link2 size={13} /></button>
          <button type="button" title="Yatay Çizgi" onClick={() => exec('insertHorizontalRule')} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"><Minus size={13} /></button>
          <button type="button" title="Sayfa Sonu Ekle" onClick={handleInsertPageBreak} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"><FilePlus2 size={13} /></button>
        </div>

        {/* Right: Find/Replace, Page Options, Print, Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFindOpen((v) => !v)}
            title="Bul ve Değiştir"
            className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{
              borderColor: findOpen ? 'var(--accent)' : 'var(--border)',
              color: findOpen ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <Search size={12} /> Bul/Değiştir
          </button>

          <button
            type="button"
            onClick={() => setShowHeaderFooter((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{
              borderColor: showHeaderFooter ? 'var(--accent)' : 'var(--border)',
              color: showHeaderFooter ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            Üst/Alt Bilgi
          </button>

          <button
            type="button"
            onClick={() => setLandscape((v) => !v)}
            className="inline-flex h-7 items-center rounded-lg border px-2 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
          >
            {landscape ? 'Yatay A4' : 'Dikey A4'}
          </button>

          <button
            type="button"
            onClick={() => setPaperMode((v) => !v)}
            className="inline-flex h-7 items-center rounded-lg border px-2 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
          >
            {paperMode ? 'Beyaz Kağıt' : 'Tema Modu'}
          </button>

          <button
            type="button"
            title="Yazdır / PDF"
            onClick={handlePrint}
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Printer size={13} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg px-3 font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Download size={13} /> Dışa Aktar
            </button>
            {exportMenuOpen && (
              <div
                className="absolute right-0 top-8 z-30 w-44 rounded-xl border p-1.5 shadow-xl text-xs"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                <button type="button" onClick={() => void handleExportDocx()} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer">
                  <FileText size={13} /> Word (.docx)
                </button>
                <button type="button" onClick={handleExportRtf} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer">
                  <FileText size={13} /> Zengin Metin (.rtf)
                </button>
                <button type="button" onClick={handleExportHtml} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer">
                  <FileText size={13} /> Web Sayfası (.html)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Find & Replace Bar */}
      {findOpen && (
        <div
          className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-xs"
          style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
        >
          <input
            type="text"
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleFindNext()}
            placeholder="Bul..."
            className="rounded-lg border px-2.5 py-1 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
          />
          <input
            type="text"
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
            placeholder="Değiştir..."
            className="rounded-lg border px-2.5 py-1 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
          />
          <button
            type="button"
            onClick={handleFindNext}
            className="rounded-lg border px-2.5 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            Bul
          </button>
          <button
            type="button"
            onClick={handleReplaceAll}
            className="rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            Tümünü Değiştir
          </button>
          {findMsg && (
            <span className="text-[11px]" style={{ color: 'var(--accent)' }}>
              {findMsg}
            </span>
          )}
          <button
            type="button"
            onClick={() => setFindOpen(false)}
            className="ml-auto p-1 hover:bg-[var(--bg-hover)] rounded cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Document Page Canvas */}
      <div
        className="flex-1 overflow-y-auto p-6 sm:p-10"
        style={{ backgroundColor: 'var(--bg-tertiary)' }}
      >
        <div
          className="mx-auto rounded-xl border shadow-xl transition-all"
          style={{
            maxWidth: landscape ? '1080px' : '820px',
            transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
            transformOrigin: 'top center',
            backgroundColor: paperMode ? '#ffffff' : 'var(--bg-primary)',
            color: paperMode ? '#111827' : 'var(--text-primary)',
            borderColor: 'var(--border)',
          }}
        >
          {showHeaderFooter && (
            <div className="border-b px-10 py-3" style={{ borderColor: '#e2e8f0' }}>
              <input
                type="text"
                value={docHeader}
                onChange={(e) => setDocHeader(e.target.value)}
                placeholder="Üst bilgi (Header) yaz..."
                className="w-full bg-transparent text-xs outline-none"
                style={{ color: '#64748b' }}
              />
            </div>
          )}

          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={scheduleSave}
            className="editor-surface min-h-[75vh] p-8 sm:p-12 outline-none [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:mb-5 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-6 [&_h2]:mb-3 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_blockquote]:border-l-4 [&_blockquote]:border-indigo-500 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:my-4 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-4 [&_li]:mb-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-4 [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2 [&_a]:underline [&_img]:max-w-full"
            style={{ lineHeight: lineSpacing }}
          />

          {showHeaderFooter && (
            <div className="border-t px-10 py-3" style={{ borderColor: '#e2e8f0' }}>
              <input
                type="text"
                value={docFooter}
                onChange={(e) => setDocFooter(e.target.value)}
                placeholder="Alt bilgi (Footer) yaz..."
                className="w-full bg-transparent text-center text-xs outline-none"
                style={{ color: '#64748b' }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Status Bar (Word / Char / Pages / Zoom) */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-1.5 text-[11px]"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
      >
        <div className="flex items-center gap-4">
          <span>Sayfa ~{stats.pages}</span>
          <span>{stats.words} kelime</span>
          <span>{stats.chars} karakter</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(70, z - 10))}
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ZoomOut size={13} />
          </button>
          <span className="w-10 text-center font-mono">{zoom}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(150, z + 10))}
            className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <ZoomIn size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
