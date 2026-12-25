import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus,
  Download,
  Trash2,
  Rows3,
  Columns3,
  BarChart3,
  X,
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUpAZ,
  ArrowDownZA,
  Filter,
  Snowflake,
  Undo2,
  Redo2,
  Sigma,
  Copy,
  Palette,
  PaintBucket,
  Sparkles,
} from 'lucide-react';
import { db } from '../../db/database';
import { colLetter, evaluateCell, formatCellDisplay } from '../../utils/spreadsheetEngine';
import type { Note, SpreadsheetCellStyle, SpreadsheetData } from '../../types';

interface SpreadsheetEditorProps {
  note: Note;
}

function parseData(raw: string): SpreadsheetData {
  try {
    const parsed = JSON.parse(raw) as SpreadsheetData;
    if (parsed?.sheets?.length > 0) return parsed;
  } catch {
    // fallback
  }
  return {
    sheets: [{ name: 'Sayfa 1', rows: Array.from({ length: 14 }, () => Array(6).fill('')) }],
    activeSheet: 0,
  };
}

interface CellRange {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

export const SpreadsheetEditor: React.FC<SpreadsheetEditorProps> = ({ note }) => {
  const [data, setData] = useState<SpreadsheetData>(() => parseData(note.content));
  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [selectionEnd, setSelectionEnd] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [isDraggingSel, setIsDraggingSel] = useState(false);

  const [history, setHistory] = useState<SpreadsheetData[]>([]);
  const [redoStack, setRedoStack] = useState<SpreadsheetData[]>([]);

  const [chartOpen, setChartOpen] = useState(false);
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('bar');
  const [chartLabelCol, setChartLabelCol] = useState(0);
  const [chartValCol, setChartValCol] = useState(1);

  const [filterOpen, setFilterOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [fnMenuOpen, setFnMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [renamingSheetIdx, setRenamingSheetIdx] = useState<number | null>(null);
  const [renameVal, setRenameVal] = useState('');

  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  useEffect(() => {
    setData(parseData(note.content));
    setSelected({ r: 0, c: 0 });
    setSelectionEnd({ r: 0, c: 0 });
    setHistory([]);
    setRedoStack([]);
  }, [note.id]);

  useEffect(() => {
    if (!isDraggingSel) return;
    const onUp = () => setIsDraggingSel(false);
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, [isDraggingSel]);

  const sheet = data.sheets[data.activeSheet] ?? data.sheets[0];
  const stylesMap = sheet.styles ?? {};
  const colCount = sheet.rows[0]?.length ?? 6;

  const range: CellRange = {
    r0: Math.min(selected.r, selectionEnd.r),
    c0: Math.min(selected.c, selectionEnd.c),
    r1: Math.max(selected.r, selectionEnd.r),
    c1: Math.max(selected.c, selectionEnd.c),
  };

  const isInSelection = (r: number, c: number) =>
    r >= range.r0 && r <= range.r1 && c >= range.c0 && c <= range.c1;

  const persist = async (next: SpreadsheetData, recordHistory = true) => {
    if (recordHistory) {
      setHistory((h) => [...h.slice(-29), data]);
      setRedoStack([]);
    }
    setData(next);
    const plain = next.sheets.map((s) => s.rows.flat().join(' ')).join(' ').slice(0, 5000);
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

  const updateSheet = (updater: (s: typeof sheet) => typeof sheet) => {
    const nextSheets = data.sheets.map((s, idx) => (idx === data.activeSheet ? updater(s) : s));
    void persist({ ...data, sheets: nextSheets });
  };

  const updateCell = (r: number, c: number, value: string) => {
    updateSheet((s) => ({
      ...s,
      rows: s.rows.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row
      ),
    }));
  };

  const patchSelectionStyle = (patch: Partial<SpreadsheetCellStyle>) => {
    updateSheet((s) => {
      const nextStyles = { ...(s.styles ?? {}) };
      for (let r = range.r0; r <= range.r1; r++) {
        for (let c = range.c0; c <= range.c1; c++) {
          const key = `${r}:${c}`;
          nextStyles[key] = { ...(nextStyles[key] ?? {}), ...patch };
        }
      }
      return { ...s, styles: nextStyles };
    });
  };

  const selectedStyle: SpreadsheetCellStyle = stylesMap[`${selected.r}:${selected.c}`] ?? {};

  const insertRowAt = (atRow: number) => {
    updateSheet((s) => {
      const cols = s.rows[0]?.length ?? 6;
      const nextRows = [...s.rows];
      nextRows.splice(atRow, 0, Array(cols).fill(''));
      return { ...s, rows: nextRows };
    });
  };

  const deleteRowAt = (atRow: number) => {
    if (sheet.rows.length <= 1) return;
    updateSheet((s) => ({
      ...s,
      rows: s.rows.filter((_, idx) => idx !== atRow),
    }));
  };

  const insertColAt = (atCol: number) => {
    updateSheet((s) => ({
      ...s,
      rows: s.rows.map((row) => {
        const copy = [...row];
        copy.splice(atCol, 0, '');
        return copy;
      }),
    }));
  };

  const deleteColAt = (atCol: number) => {
    if (colCount <= 1) return;
    updateSheet((s) => ({
      ...s,
      rows: s.rows.map((row) => row.filter((_, idx) => idx !== atCol)),
    }));
  };

  const sortBySelectedColumn = (asc: boolean) => {
    updateSheet((s) => {
      if (s.rows.length <= 2) return s;
      const header = s.rows[0];
      const body = [...s.rows.slice(1)];
      const col = selected.c;
      const nonEmpty = body.filter((r) => r.some((cell) => cell.trim() !== ''));
      const empty = body.filter((r) => !r.some((cell) => cell.trim() !== ''));
      nonEmpty.sort((a, b) => {
        const av = evaluateCell(a[col] ?? '', s.rows);
        const bv = evaluateCell(b[col] ?? '', s.rows);
        const an = Number(av.replace(',', '.'));
        const bn = Number(bv.replace(',', '.'));
        if (!Number.isNaN(an) && !Number.isNaN(bn) && av !== '' && bv !== '') {
          return asc ? an - bn : bn - an;
        }
        return asc ? av.localeCompare(bv, 'tr') : bv.localeCompare(av, 'tr');
      });
      return { ...s, rows: [header, ...nonEmpty, ...empty] };
    });
  };

  const handlePasteTsv = (r: number, c: number, text: string) => {
    if (!text.includes('\t') && !text.includes('\n')) return false;
    const pastedRows = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l, idx, arr) => !(idx === arr.length - 1 && l === ''))
      .map((l) => l.split('\t'));
    if (pastedRows.length === 0) return false;
    updateSheet((s) => {
      const maxR = Math.max(s.rows.length, r + pastedRows.length);
      const maxC = Math.max(s.rows[0]?.length ?? 6, c + Math.max(...pastedRows.map((pr) => pr.length)));
      const nextRows = Array.from({ length: maxR }, (_, ri) =>
        Array.from({ length: maxC }, (_, ci) => s.rows[ri]?.[ci] ?? '')
      );
      pastedRows.forEach((pr, dr) => {
        pr.forEach((val, dc) => {
          nextRows[r + dr][c + dc] = val;
        });
      });
      return { ...s, rows: nextRows };
    });
    return true;
  };

  const insertQuickFormula = (tpl: string) => {
    const col = colLetter(selected.c);
    const prevRow = Math.max(2, selected.r);
    const expr = tpl
      .replace('RANGE', `${col}2:${col}${prevRow}`)
      .replace('CELL', `${col}${Math.max(1, selected.r)}`);
    updateCell(selected.r, selected.c, expr);
    setFnMenuOpen(false);
  };

  const addSheet = () => {
    const nextSheets = [
      ...data.sheets,
      {
        name: `Sayfa ${data.sheets.length + 1}`,
        rows: Array.from({ length: 12 }, () => Array(6).fill('')),
      },
    ];
    void persist({ sheets: nextSheets, activeSheet: nextSheets.length - 1 });
  };

  const duplicateActiveSheet = () => {
    const copy = {
      ...sheet,
      name: `${sheet.name} (Kopya)`,
      rows: sheet.rows.map((r) => [...r]),
      styles: sheet.styles ? { ...sheet.styles } : undefined,
    };
    const nextSheets = [...data.sheets, copy];
    void persist({ sheets: nextSheets, activeSheet: nextSheets.length - 1 });
  };

  const deleteSheet = (idx: number) => {
    if (data.sheets.length <= 1) return;
    const nextSheets = data.sheets.filter((_, i) => i !== idx);
    void persist({
      sheets: nextSheets,
      activeSheet: Math.min(data.activeSheet, nextSheets.length - 1),
    });
  };

  const exportFile = (format: 'xlsx' | 'ods' | 'csv') => {
    const wb = XLSX.utils.book_new();
    for (const s of data.sheets) {
      const aoa = s.rows.map((row, ri) =>
        row.map((cell, ci) => {
          if (cell.startsWith('=') && format !== 'csv') {
            const ev = evaluateCell(cell, s.rows, ri, ci);
            const num = Number(ev.replace(',', '.'));
            return {
              t: !Number.isNaN(num) && ev !== '' ? 'n' : 's',
              v: !Number.isNaN(num) && ev !== '' ? num : ev,
              f: cell.slice(1),
            };
          }
          const ev = evaluateCell(cell, s.rows, ri, ci);
          const num = Number(ev);
          return ev !== '' && !Number.isNaN(num) && !cell.startsWith('0') ? num : ev;
        })
      );
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
    }
    XLSX.writeFile(wb, `${note.title || 'spreadsheet'}.${format}`, { bookType: format });
    setExportMenuOpen(false);
  };

  // Evaluated grid & conditional formatting bounds
  const evaluatedGrid = useMemo(
    () => sheet.rows.map((row, ri) => row.map((cell, ci) => evaluateCell(cell, sheet.rows, ri, ci))),
    [sheet.rows]
  );

  const heatBounds = useMemo(() => {
    if (sheet.condFormat !== 'heat') return { min: 0, max: 1 };
    const nums: number[] = [];
    evaluatedGrid.slice(1).forEach((row) =>
      row.forEach((v) => {
        const n = Number(v.replace(',', '.'));
        if (v !== '' && !Number.isNaN(n)) nums.push(n);
      })
    );
    return {
      min: nums.length ? Math.min(...nums) : 0,
      max: nums.length ? Math.max(...nums) : 1,
    };
  }, [evaluatedGrid, sheet.condFormat]);

  // Live Excel Status Bar summary for selected range
  const selectionStats = useMemo(() => {
    const nums: number[] = [];
    let countNonEmpty = 0;
    for (let r = range.r0; r <= range.r1; r++) {
      for (let c = range.c0; c <= range.c1; c++) {
        const v = evaluatedGrid[r]?.[c] ?? '';
        if (v !== '') countNonEmpty++;
        const n = Number(v.replace(',', '.'));
        if (v !== '' && !Number.isNaN(n)) nums.push(n);
      }
    }
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      count: countNonEmpty,
      numCount: nums.length,
      sum: Number(sum.toFixed(4)),
      avg: nums.length ? Number((sum / nums.length).toFixed(4)) : 0,
      min: nums.length ? Math.min(...nums) : 0,
      max: nums.length ? Math.max(...nums) : 0,
    };
  }, [evaluatedGrid, range.r0, range.r1, range.c0, range.c1]);

  const selectedRawValue = sheet.rows[selected.r]?.[selected.c] ?? '';
  const selectedAddrLabel =
    range.r0 === range.r1 && range.c0 === range.c1
      ? `${colLetter(selected.c)}${selected.r + 1}`
      : `${colLetter(range.c0)}${range.r0 + 1}:${colLetter(range.c1)}${range.r1 + 1}`;

  const moveFocus = (r: number, c: number) => {
    const nr = Math.max(0, Math.min(sheet.rows.length - 1, r));
    const nc = Math.max(0, Math.min(colCount - 1, c));
    setSelected({ r: nr, c: nc });
    setSelectionEnd({ r: nr, c: nc });
    setTimeout(() => inputRefs.current.get(`${nr}:${nc}`)?.focus(), 0);
  };

  const visibleRowIndices = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return sheet.rows
      .map((_, ri) => ri)
      .filter((ri) => {
        if (!q || ri === 0) return true;
        return evaluatedGrid[ri].some((cell) => cell.toLowerCase().includes(q));
      });
  }, [sheet.rows, evaluatedGrid, filterQuery]);

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Ribbon Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {/* Undo / Redo */}
          <button type="button" title="Geri Al" disabled={history.length === 0} onClick={handleUndo} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"><Undo2 size={13} /></button>
          <button type="button" title="İleri Al" disabled={redoStack.length === 0} onClick={handleRedo} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"><Redo2 size={13} /></button>

          <div className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          {/* Cell Styling */}
          <button
            type="button"
            title="Kalın"
            onClick={() => patchSelectionStyle({ bold: !selectedStyle.bold })}
            className="flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
            style={{ backgroundColor: selectedStyle.bold ? 'var(--accent-soft)' : 'transparent', color: selectedStyle.bold ? 'var(--accent)' : 'var(--text-primary)' }}
          >
            <Bold size={13} />
          </button>
          <button
            type="button"
            title="İtalik"
            onClick={() => patchSelectionStyle({ italic: !selectedStyle.italic })}
            className="flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
            style={{ backgroundColor: selectedStyle.italic ? 'var(--accent-soft)' : 'transparent', color: selectedStyle.italic ? 'var(--accent)' : 'var(--text-primary)' }}
          >
            <Italic size={13} />
          </button>
          <button
            type="button"
            title="Altı Çizili"
            onClick={() => patchSelectionStyle({ underline: !selectedStyle.underline })}
            className="flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
            style={{ backgroundColor: selectedStyle.underline ? 'var(--accent-soft)' : 'transparent', color: selectedStyle.underline ? 'var(--accent)' : 'var(--text-primary)' }}
          >
            <Underline size={13} />
          </button>

          <label title="Yazı Rengi" className="flex h-7 items-center gap-0.5 rounded-lg px-1 hover:bg-[var(--bg-hover)] cursor-pointer">
            <Palette size={12} />
            <input
              type="color"
              value={selectedStyle.color || '#111827'}
              onChange={(e) => patchSelectionStyle({ color: e.target.value })}
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
          <label title="Hücre Dolgu Rengi" className="flex h-7 items-center gap-0.5 rounded-lg px-1 hover:bg-[var(--bg-hover)] cursor-pointer">
            <PaintBucket size={12} />
            <input
              type="color"
              value={selectedStyle.bgColor || '#ffffff'}
              onChange={(e) => patchSelectionStyle({ bgColor: e.target.value })}
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>

          {/* Alignment */}
          <button type="button" title="Sola Yasla" onClick={() => patchSelectionStyle({ align: 'left' })} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"><AlignLeft size={13} /></button>
          <button type="button" title="Ortala" onClick={() => patchSelectionStyle({ align: 'center' })} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"><AlignCenter size={13} /></button>
          <button type="button" title="Sağa Yasla" onClick={() => patchSelectionStyle({ align: 'right' })} className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"><AlignRight size={13} /></button>

          {/* Number Format */}
          <select
            aria-label="Sayı Biçimi"
            value={selectedStyle.numFmt || 'general'}
            onChange={(e) =>
              patchSelectionStyle({ numFmt: e.target.value as SpreadsheetCellStyle['numFmt'] })
            }
            className="h-7 rounded-lg border px-1.5 text-[11px] outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="general">Genel</option>
            <option value="number">Sayı (0,00)</option>
            <option value="currency_try">Para (₺)</option>
            <option value="currency_usd">Para ($)</option>
            <option value="percent">Yüzde (%)</option>
          </select>

          <div className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          {/* Formula Helper */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setFnMenuOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}
            >
              <Sigma size={13} /> Fonksiyon
            </button>
            {fnMenuOpen && (
              <div
                className="absolute left-0 top-8 z-30 w-56 rounded-xl border p-1.5 shadow-xl text-xs"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                {[
                  { label: 'TOPLA / SUM', tpl: '=SUM(RANGE)' },
                  { label: 'ORTALAMA / AVERAGE', tpl: '=AVERAGE(RANGE)' },
                  { label: 'MİN / MIN', tpl: '=MIN(RANGE)' },
                  { label: 'MAK / MAX', tpl: '=MAX(RANGE)' },
                  { label: 'SAY / COUNT', tpl: '=COUNT(RANGE)' },
                  { label: 'EĞER / IF', tpl: '=IF(CELL>100, "Yüksek", "Normal")' },
                  { label: 'EĞERSAY / COUNTIF', tpl: '=COUNTIF(RANGE, ">0")' },
                  { label: 'ETOPLA / SUMIF', tpl: '=SUMIF(RANGE, ">0")' },
                  { label: 'DÜŞEYARA / VLOOKUP', tpl: '=VLOOKUP(A2, A2:D10, 2)' },
                  { label: 'BUGÜN / TODAY', tpl: '=TODAY()' },
                ].map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={() => insertQuickFormula(f.tpl)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <span className="font-semibold">{f.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sort, Filter, Freeze, Conditional Format */}
          <button type="button" title="Sütuna Göre A→Z Sırala" onClick={() => sortBySelectedColumn(true)} className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}><ArrowUpAZ size={13} /></button>
          <button type="button" title="Sütuna Göre Z→A Sırala" onClick={() => sortBySelectedColumn(false)} className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}><ArrowDownZA size={13} /></button>
          <button
            type="button"
            title="Satır Filtrele"
            onClick={() => setFilterOpen((v) => !v)}
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: filterOpen ? 'var(--accent)' : 'var(--border)', color: filterOpen ? 'var(--accent)' : 'var(--text-primary)' }}
          >
            <Filter size={13} />
          </button>
          <button
            type="button"
            title="Üst Satırı Dondur"
            onClick={() => updateSheet((s) => ({ ...s, freezeHeader: !s.freezeHeader }))}
            className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: sheet.freezeHeader ? 'var(--accent)' : 'var(--border)', color: sheet.freezeHeader ? 'var(--accent)' : 'var(--text-primary)' }}
          >
            <Snowflake size={13} />
          </button>
          <select
            aria-label="Koşullu Biçimlendirme"
            title="Koşullu Biçimlendirme"
            value={sheet.condFormat || 'none'}
            onChange={(e) =>
              updateSheet((s) => ({ ...s, condFormat: e.target.value as 'none' | 'posNeg' | 'heat' }))
            }
            className="h-7 rounded-lg border px-1.5 text-[11px] outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
          >
            <option value="none">Koşullu: Yok</option>
            <option value="posNeg">+Yeşil / -Kırmızı</option>
            <option value="heat">Isı Haritası</option>
          </select>

          <div className="mx-0.5 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          {/* Row / Col CRUD */}
          <button type="button" onClick={() => insertRowAt(selected.r + 1)} className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}>
            <Rows3 size={12} /> +Satır
          </button>
          <button type="button" onClick={() => deleteRowAt(selected.r)} title="Seçili Satırı Sil" className="inline-flex h-7 items-center gap-0.5 rounded-lg border px-1.5 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}>
            -Satır
          </button>
          <button type="button" onClick={() => insertColAt(selected.c + 1)} className="inline-flex h-7 items-center gap-1 rounded-lg border px-2 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)' }}>
            <Columns3 size={12} /> +Sütun
          </button>
          <button type="button" onClick={() => deleteColAt(selected.c)} title="Seçili Sütunu Sil" className="inline-flex h-7 items-center gap-0.5 rounded-lg border px-1.5 hover:bg-[var(--bg-hover)] cursor-pointer" style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}>
            -Sütun
          </button>
        </div>

        {/* Right: Chart & Multi-format Export */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setChartOpen((v) => !v)}
            className="inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{
              borderColor: chartOpen ? 'var(--accent)' : 'var(--border)',
              color: chartOpen ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <BarChart3 size={13} /> Grafik
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-3 font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Download size={13} /> Dışa Aktar
            </button>
            {exportMenuOpen && (
              <div
                className="absolute right-0 top-8 z-30 w-44 rounded-xl border p-1.5 shadow-xl text-xs"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                <button type="button" onClick={() => exportFile('xlsx')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer">
                  <Download size={12} /> Excel (.xlsx)
                </button>
                <button type="button" onClick={() => exportFile('ods')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer">
                  <Download size={12} /> LibreOffice (.ods)
                </button>
                <button type="button" onClick={() => exportFile('csv')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer">
                  <Download size={12} /> CSV (.csv)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Formula Bar & Optional Filter Bar */}
      <div
        className="flex flex-wrap items-center gap-2 border-b px-4 py-1.5 text-xs"
        style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-subtle)' }}
      >
        <span
          className="min-w-14 rounded-md px-2 py-0.5 text-center font-mono font-semibold"
          style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--accent)' }}
        >
          {selectedAddrLabel}
        </span>
        <span className="font-mono opacity-50">fx</span>
        <input
          type="text"
          value={selectedRawValue}
          onChange={(e) => updateCell(selected.r, selected.c, e.target.value)}
          placeholder="Değer veya formül yaz (ör: =SUM(B2:B5), =IF(D2>100,'Yüksek','Normal'), =VLOOKUP(...))"
          className="flex-1 min-w-[200px] bg-transparent font-mono text-xs outline-none"
          style={{ color: 'var(--text-primary)' }}
        />
        {filterOpen && (
          <div className="flex items-center gap-1.5 rounded-lg border px-2 py-0.5" style={{ borderColor: 'var(--accent)' }}>
            <Filter size={11} style={{ color: 'var(--accent)' }} />
            <input
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Satır filtrele..."
              className="w-36 bg-transparent text-xs outline-none"
            />
            {filterQuery && (
              <button type="button" onClick={() => setFilterQuery('')} className="cursor-pointer">
                <X size={11} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Dynamic Chart Panel */}
      {chartOpen && (() => {
        const points = sheet.rows
          .slice(1)
          .map((_, idx) => {
            const ri = idx + 1;
            const label = (evaluatedGrid[ri]?.[chartLabelCol] ?? '').trim();
            const valStr = evaluatedGrid[ri]?.[chartValCol] ?? '';
            const val = parseFloat(valStr.replace(',', '.'));
            return label && !Number.isNaN(val) ? { label, val } : null;
          })
          .filter((x): x is { label: string; val: number } => x !== null)
          .slice(0, 14);

        const maxVal = Math.max(1, ...points.map((p) => Math.abs(p.val)));
        const totalVal = Math.max(1, points.reduce((s, p) => s + Math.abs(p.val), 0));
        const palette = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#0ea5e9', '#8b5cf6', '#ef4444'];
        let cumulativeAngle = 0;

        return (
          <div
            className="border-b p-4 space-y-3"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <BarChart3 size={14} style={{ color: 'var(--accent)' }} /> Canlı Grafik
                <select
                  value={chartLabelCol}
                  onChange={(e) => setChartLabelCol(Number(e.target.value))}
                  className="rounded border px-1.5 py-0.5 text-[11px] font-normal"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                >
                  {Array.from({ length: colCount }, (_, ci) => (
                    <option key={ci} value={ci}>Etiket: {colLetter(ci)}</option>
                  ))}
                </select>
                <select
                  value={chartValCol}
                  onChange={(e) => setChartValCol(Number(e.target.value))}
                  className="rounded border px-1.5 py-0.5 text-[11px] font-normal"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                >
                  {Array.from({ length: colCount }, (_, ci) => (
                    <option key={ci} value={ci}>Değer: {colLetter(ci)}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1">
                {(['bar', 'line', 'pie'] as const).map((ct) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => setChartType(ct)}
                    className="rounded-lg px-2.5 py-1 uppercase font-semibold cursor-pointer"
                    style={{
                      backgroundColor: chartType === ct ? 'var(--accent-soft)' : 'transparent',
                      color: chartType === ct ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {ct === 'bar' ? 'Çubuk' : ct === 'line' ? 'Çizgi' : 'Pasta'}
                  </button>
                ))}
                <button type="button" onClick={() => setChartOpen(false)} className="ml-2 p-1 cursor-pointer">
                  <X size={14} />
                </button>
              </div>
            </div>

            {points.length === 0 ? (
              <div className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Seçilen sütunlarda sayısal veri bulunamadı.
              </div>
            ) : (
              <div className="flex justify-center">
                <svg viewBox="0 0 600 220" className="h-52 w-full max-w-2xl">
                  {chartType === 'bar' &&
                    points.map((pt, i) => {
                      const bw = Math.min(48, 480 / points.length - 10);
                      const x = 50 + i * (500 / points.length);
                      const h = (Math.abs(pt.val) / maxVal) * 150;
                      return (
                        <g key={i}>
                          <rect x={x} y={180 - h} width={bw} height={h} rx={6} fill={palette[i % palette.length]} />
                          <text x={x + bw / 2} y={198} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
                            {pt.label.slice(0, 10)}
                          </text>
                          <text x={x + bw / 2} y={174 - h} textAnchor="middle" fontSize="10" fill="var(--text-primary)">
                            {pt.val}
                          </text>
                        </g>
                      );
                    })}
                  {chartType === 'line' && (
                    <>
                      <polyline
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth={3}
                        points={points
                          .map((pt, i) => {
                            const x = 60 + (i / Math.max(1, points.length - 1)) * 480;
                            const y = 180 - (Math.abs(pt.val) / maxVal) * 145;
                            return `${x},${y}`;
                          })
                          .join(' ')}
                      />
                      {points.map((pt, i) => {
                        const x = 60 + (i / Math.max(1, points.length - 1)) * 480;
                        const y = 180 - (Math.abs(pt.val) / maxVal) * 145;
                        return (
                          <g key={i}>
                            <circle cx={x} cy={y} r={5} fill="var(--accent)" />
                            <text x={x} y={198} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
                              {pt.label.slice(0, 10)}
                            </text>
                            <text x={x} y={y - 10} textAnchor="middle" fontSize="10" fill="var(--text-primary)">
                              {pt.val}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  )}
                  {chartType === 'pie' &&
                    points.map((pt, i) => {
                      const sliceAngle = (Math.abs(pt.val) / totalVal) * Math.PI * 2;
                      const startAngle = cumulativeAngle;
                      cumulativeAngle += sliceAngle;
                      const r = 80;
                      const cx = 180;
                      const cy = 110;
                      const x1 = cx + r * Math.cos(startAngle);
                      const y1 = cy + r * Math.sin(startAngle);
                      const x2 = cx + r * Math.cos(cumulativeAngle);
                      const y2 = cy + r * Math.sin(cumulativeAngle);
                      const largeArc = sliceAngle > Math.PI ? 1 : 0;
                      const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
                      return (
                        <g key={i}>
                          <path d={d} fill={palette[i % palette.length]} />
                          <rect x={310} y={24 + i * 20} width={10} height={10} rx={3} fill={palette[i % palette.length]} />
                          <text x={328} y={33 + i * 20} fontSize="11" fill="var(--text-primary)">
                            {pt.label}: {pt.val} ({Math.round((Math.abs(pt.val) / totalVal) * 100)}%)
                          </text>
                        </g>
                      );
                    })}
                </svg>
              </div>
            )}
          </div>
        );
      })()}

      {/* Spreadsheet Grid */}
      <div className="flex-1 overflow-auto" style={{ backgroundColor: 'var(--bg-primary)' }}>
        <table className="border-collapse text-xs">
          <thead className="sticky top-0 z-20">
            <tr>
              <th
                className="w-10 border px-2 py-1.5 text-center font-mono"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                #
              </th>
              {Array.from({ length: colCount }, (_, ci) => (
                <th
                  key={ci}
                  onClick={() => {
                    setSelected({ r: 0, c: ci });
                    setSelectionEnd({ r: sheet.rows.length - 1, c: ci });
                  }}
                  className="min-w-28 border px-2 py-1.5 text-center font-mono font-semibold cursor-pointer"
                  style={{
                    backgroundColor: ci >= range.c0 && ci <= range.c1 ? 'var(--accent-soft)' : 'var(--bg-secondary)',
                    borderColor: 'var(--border)',
                    color: ci >= range.c0 && ci <= range.c1 ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {colLetter(ci)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRowIndices.map((ri) => {
              const row = sheet.rows[ri];
              const isFrozen = Boolean(sheet.freezeHeader && ri === 0);
              return (
                <tr key={ri} className={isFrozen ? 'sticky top-[29px] z-10 shadow-xs' : undefined}>
                  <td
                    onClick={() => {
                      setSelected({ r: ri, c: 0 });
                      setSelectionEnd({ r: ri, c: colCount - 1 });
                    }}
                    className="border px-2 py-1 text-center font-mono cursor-pointer select-none"
                    style={{
                      backgroundColor: ri >= range.r0 && ri <= range.r1 ? 'var(--accent-soft)' : 'var(--bg-secondary)',
                      borderColor: 'var(--border)',
                      color: ri >= range.r0 && ri <= range.r1 ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {ri + 1}
                  </td>
                  {row.map((cell, ci) => {
                    const isPrimary = selected.r === ri && selected.c === ci;
                    const inSel = isInSelection(ri, ci);
                    const rawVal = cell;
                    const evaluated = evaluatedGrid[ri]?.[ci] ?? '';
                    const cellStyle = stylesMap[`${ri}:${ci}`];
                    const formatted = formatCellDisplay(evaluated, cellStyle);

                    // Conditional formatting background
                    let condBg: string | undefined;
                    let condColor: string | undefined;
                    if (ri > 0 && sheet.condFormat && sheet.condFormat !== 'none' && evaluated !== '') {
                      const n = Number(evaluated.replace(',', '.'));
                      if (!Number.isNaN(n)) {
                        if (sheet.condFormat === 'posNeg') {
                          condBg = n < 0 ? 'rgba(239,68,68,0.16)' : n > 0 ? 'rgba(16,185,129,0.16)' : undefined;
                          condColor = n < 0 ? '#ef4444' : n > 0 ? '#10b981' : undefined;
                        } else if (sheet.condFormat === 'heat') {
                          const ratio =
                            heatBounds.max > heatBounds.min
                              ? (n - heatBounds.min) / (heatBounds.max - heatBounds.min)
                              : 0.5;
                          condBg = `rgba(99, 102, 241, ${(0.08 + ratio * 0.42).toFixed(2)})`;
                        }
                      }
                    }

                    const bg = isPrimary
                      ? cellStyle?.bgColor || 'var(--bg-primary)'
                      : inSel
                        ? 'var(--accent-soft)'
                        : cellStyle?.bgColor || condBg || (isFrozen ? 'var(--bg-secondary)' : 'transparent');

                    return (
                      <td
                        key={ci}
                        onMouseDown={(e) => {
                          if (e.shiftKey) {
                            setSelectionEnd({ r: ri, c: ci });
                          } else {
                            setSelected({ r: ri, c: ci });
                            setSelectionEnd({ r: ri, c: ci });
                            setIsDraggingSel(true);
                          }
                        }}
                        onMouseEnter={() => {
                          if (isDraggingSel) setSelectionEnd({ r: ri, c: ci });
                        }}
                        className="border p-0"
                        style={{
                          borderColor: isPrimary ? 'var(--accent)' : 'var(--border-subtle)',
                          boxShadow: isPrimary ? 'inset 0 0 0 1.5px var(--accent)' : undefined,
                          backgroundColor: bg,
                        }}
                      >
                        <input
                          ref={(el) => {
                            if (el) inputRefs.current.set(`${ri}:${ci}`, el);
                            else inputRefs.current.delete(`${ri}:${ci}`);
                          }}
                          type="text"
                          value={isPrimary ? rawVal : formatted}
                          onFocus={() => {
                            setSelected({ r: ri, c: ci });
                            setSelectionEnd({ r: ri, c: ci });
                          }}
                          onChange={(e) => updateCell(ri, ci, e.target.value)}
                          onPaste={(e) => {
                            const txt = e.clipboardData.getData('text');
                            if (handlePasteTsv(ri, ci, txt)) e.preventDefault();
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              moveFocus(ri + (e.shiftKey ? -1 : 1), ci);
                            } else if (e.key === 'Tab') {
                              e.preventDefault();
                              moveFocus(ri, ci + (e.shiftKey ? -1 : 1));
                            } else if (e.key === 'ArrowDown' && !e.shiftKey) {
                              e.preventDefault();
                              moveFocus(ri + 1, ci);
                            } else if (e.key === 'ArrowUp' && !e.shiftKey) {
                              e.preventDefault();
                              moveFocus(ri - 1, ci);
                            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                              e.preventDefault();
                              handleUndo();
                            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                              e.preventDefault();
                              handleRedo();
                            }
                          }}
                          className="w-full bg-transparent px-2 py-1.5 text-xs outline-none"
                          style={{
                            color: cellStyle?.color || condColor || 'var(--text-primary)',
                            fontWeight: cellStyle?.bold || ri === 0 ? 700 : 400,
                            fontStyle: cellStyle?.italic ? 'italic' : 'normal',
                            textDecoration: cellStyle?.underline ? 'underline' : 'none',
                            textAlign: cellStyle?.align || 'left',
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bottom Sheet Tabs + Live Excel Stats Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-1.5 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
          {data.sheets.map((s, idx) => {
            const active = idx === data.activeSheet;
            return (
              <div
                key={idx}
                onClick={() => void persist({ ...data, activeSheet: idx }, false)}
                onDoubleClick={() => {
                  setRenamingSheetIdx(idx);
                  setRenameVal(s.name);
                }}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 cursor-pointer font-medium"
                style={{
                  backgroundColor: active ? 'var(--bg-primary)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  border: active ? '1px solid var(--border)' : '1px solid transparent',
                }}
              >
                {renamingSheetIdx === idx ? (
                  <input
                    autoFocus
                    type="text"
                    value={renameVal}
                    onChange={(e) => setRenameVal(e.target.value)}
                    onBlur={() => {
                      const clean = renameVal.trim();
                      if (clean) {
                        const nextSheets = data.sheets.map((sh, i) => (i === idx ? { ...sh, name: clean } : sh));
                        void persist({ ...data, sheets: nextSheets });
                      }
                      setRenamingSheetIdx(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    className="w-24 bg-transparent outline-none"
                  />
                ) : (
                  <span>{s.name}</span>
                )}
                {data.sheets.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSheet(idx);
                    }}
                    className="opacity-50 hover:opacity-100"
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={addSheet}
            title="Yeni Sayfa"
            className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            onClick={duplicateActiveSheet}
            title="Sayfayı Çoğalt"
            className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Copy size={12} />
          </button>
        </div>

        {/* Live Selection Summary (Sum / Avg / Count / Min / Max) */}
        <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <span className="flex items-center gap-1">
            <Sparkles size={11} style={{ color: 'var(--accent)' }} />
            Sayı: <strong>{selectionStats.count}</strong>
          </span>
          {selectionStats.numCount > 0 && (
            <>
              <span>Toplam: <strong style={{ color: 'var(--accent)' }}>{selectionStats.sum}</strong></span>
              <span>Ort: <strong>{selectionStats.avg}</strong></span>
              <span>Min: <strong>{selectionStats.min}</strong></span>
              <span>Mak: <strong>{selectionStats.max}</strong></span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
