import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Plus, Download, Trash2, Rows3, Columns3, BarChart3, X } from 'lucide-react';
import { db } from '../../db/database';
import type { Note, SpreadsheetData } from '../../types';

interface SpreadsheetEditorProps {
  note: Note;
}

function colLetter(idx: number): string {
  let s = '';
  let n = idx;
  while (n >= 0) {
    s = String.fromCharCode((n % 26) + 65) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

function parseCellRef(ref: string): { r: number; c: number } | null {
  const m = ref.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  let c = 0;
  for (let i = 0; i < m[1].length; i++) {
    c = c * 26 + (m[1].charCodeAt(i) - 64);
  }
  return { r: parseInt(m[2], 10) - 1, c: c - 1 };
}

function evalCell(raw: string, rows: string[][], depth = 0): string {
  if (!raw.startsWith('=') || depth > 8) return raw;
  const expr = raw.slice(1).trim();

  const getNum = (r: number, c: number): number => {
    const val = rows[r]?.[c] ?? '';
    const resolved = val.startsWith('=') ? evalCell(val, rows, depth + 1) : val;
    const n = parseFloat(resolved.replace(',', '.'));
    return Number.isNaN(n) ? 0 : n;
  };

  // Range functions: SUM(A1:A5), AVERAGE(...), MIN(...), MAX(...), COUNT(...)
  const fnMatch = expr.match(/^(SUM|AVERAGE|AVG|MIN|MAX|COUNT)\(([A-Z]+\d+):([A-Z]+\d+)\)$/i);
  if (fnMatch) {
    const fn = fnMatch[1].toUpperCase();
    const start = parseCellRef(fnMatch[2]);
    const end = parseCellRef(fnMatch[3]);
    if (!start || !end) return '#REF!';
    const nums: number[] = [];
    for (let r = Math.min(start.r, end.r); r <= Math.max(start.r, end.r); r++) {
      for (let c = Math.min(start.c, end.c); c <= Math.max(start.c, end.c); c++) {
        const rawCell = rows[r]?.[c] ?? '';
        if (rawCell !== '') nums.push(getNum(r, c));
      }
    }
    if (fn === 'COUNT') return String(nums.length);
    if (nums.length === 0) return '0';
    if (fn === 'SUM') return String(Number(nums.reduce((a, b) => a + b, 0).toFixed(4)));
    if (fn === 'AVERAGE' || fn === 'AVG')
      return String(Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(4)));
    if (fn === 'MIN') return String(Math.min(...nums));
    if (fn === 'MAX') return String(Math.max(...nums));
  }

  // Basic arithmetic with cell references (e.g. =B2*C2 + 10)
  try {
    const replaced = expr.replace(/\b([A-Z]+\d+)\b/gi, (match) => {
      const ref = parseCellRef(match);
      if (!ref) return '0';
      return String(getNum(ref.r, ref.c));
    });
    if (/^[0-9+\-*/().\s]+$/.test(replaced)) {
      const result = Function(`"use strict"; return (${replaced});`)() as number;
      if (typeof result === 'number' && Number.isFinite(result)) {
        return String(Number(result.toFixed(4)));
      }
    }
  } catch {
    return '#ERR';
  }
  return raw;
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

export const SpreadsheetEditor: React.FC<SpreadsheetEditorProps> = ({ note }) => {
  const [data, setData] = useState<SpreadsheetData>(() => parseData(note.content));
  const [selected, setSelected] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [chartOpen, setChartOpen] = useState(false);
  const [chartType, setChartType] = useState<'bar' | 'line' | 'pie'>('bar');

  useEffect(() => {
    setData(parseData(note.content));
    setSelected({ r: 0, c: 0 });
  }, [note.id]);

  const sheet = data.sheets[data.activeSheet] ?? data.sheets[0];

  const persist = async (next: SpreadsheetData) => {
    setData(next);
    const plain = next.sheets.map((s) => s.rows.flat().join(' ')).join(' ').slice(0, 5000);
    await db.notes.update(note.id, {
      content: JSON.stringify(next),
      plainText: plain,
      updatedAt: Date.now(),
    });
  };

  const updateCell = (r: number, c: number, value: string) => {
    const nextSheets = data.sheets.map((s, idx) => {
      if (idx !== data.activeSheet) return s;
      const nextRows = s.rows.map((row, ri) =>
        ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row
      );
      return { ...s, rows: nextRows };
    });
    void persist({ ...data, sheets: nextSheets });
  };

  const addRow = () => {
    const cols = sheet.rows[0]?.length ?? 6;
    const nextSheets = data.sheets.map((s, idx) =>
      idx === data.activeSheet ? { ...s, rows: [...s.rows, Array(cols).fill('')] } : s
    );
    void persist({ ...data, sheets: nextSheets });
  };

  const addCol = () => {
    const nextSheets = data.sheets.map((s, idx) =>
      idx === data.activeSheet ? { ...s, rows: s.rows.map((row) => [...row, '']) } : s
    );
    void persist({ ...data, sheets: nextSheets });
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

  const deleteSheet = (idx: number) => {
    if (data.sheets.length <= 1) return;
    const nextSheets = data.sheets.filter((_, i) => i !== idx);
    void persist({
      sheets: nextSheets,
      activeSheet: Math.min(data.activeSheet, nextSheets.length - 1),
    });
  };

  const exportFile = (format: 'xlsx' | 'csv') => {
    const wb = XLSX.utils.book_new();
    for (const s of data.sheets) {
      const evaluated = s.rows.map((row) => row.map((cell) => evalCell(cell, s.rows)));
      const ws = XLSX.utils.aoa_to_sheet(evaluated);
      XLSX.utils.book_append_sheet(wb, ws, s.name);
    }
    XLSX.writeFile(wb, `${note.title || 'spreadsheet'}.${format}`);
  };

  const selectedRawValue = sheet.rows[selected.r]?.[selected.c] ?? '';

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
            onClick={addRow}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Rows3 size={13} /> + Satır
          </button>
          <button
            type="button"
            onClick={addCol}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Columns3 size={13} /> + Sütun
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setChartOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{
              borderColor: chartOpen ? 'var(--accent)' : 'var(--border)',
              color: chartOpen ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <BarChart3 size={13} /> Grafik
          </button>
          <button
            type="button"
            onClick={() => exportFile('csv')}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Download size={13} /> CSV
          </button>
          <button
            type="button"
            onClick={() => exportFile('xlsx')}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Download size={13} /> Excel (.xlsx) İndir
          </button>
        </div>
      </div>

      {/* Formula Bar */}
      <div
        className="flex items-center gap-2 border-b px-4 py-1.5 text-xs"
        style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border-subtle)' }}
      >
        <span
          className="min-w-12 rounded-md px-2 py-0.5 text-center font-mono font-semibold"
          style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--accent)' }}
        >
          {colLetter(selected.c)}
          {selected.r + 1}
        </span>
        <span className="font-mono opacity-50">fx</span>
        <input
          type="text"
          value={selectedRawValue}
          onChange={(e) => updateCell(selected.r, selected.c, e.target.value)}
          placeholder="Değer veya formül yaz (ör: =SUM(B2:B5), =B2*C2)"
          className="flex-1 bg-transparent font-mono text-xs outline-none"
          style={{ color: 'var(--text-primary)' }}
        />
      </div>

      {/* Auto Chart Panel */}
      {chartOpen && (() => {
        const points = sheet.rows
          .slice(1)
          .map((row) => {
            const label = row[0]?.trim();
            const valStr = evalCell(row[1] || row[3] || '', sheet.rows);
            const val = parseFloat(valStr.replace(',', '.'));
            return label && !Number.isNaN(val) ? { label, val } : null;
          })
          .filter((x): x is { label: string; val: number } => x !== null)
          .slice(0, 12);

        const maxVal = Math.max(1, ...points.map((p) => Math.abs(p.val)));
        const totalVal = Math.max(1, points.reduce((s, p) => s + Math.abs(p.val), 0));
        const palette = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#0ea5e9', '#8b5cf6', '#ef4444'];

        let cumulativeAngle = 0;

        return (
          <div
            className="border-b p-4 space-y-3"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 font-bold">
                <BarChart3 size={14} style={{ color: 'var(--accent)' }} /> Otomatik Grafik (A Sütunu: Etiket, B/D Sütunu: Değer)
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
              <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Grafik için A sütununa isim, B sütununa sayısal değer gir.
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
                          <rect
                            x={x}
                            y={180 - h}
                            width={bw}
                            height={h}
                            rx={6}
                            fill={palette[i % palette.length]}
                          />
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

      {/* Grid */}
      <div className="flex-1 overflow-auto">
        <table className="border-collapse text-xs">
          <thead>
            <tr>
              <th
                className="sticky left-0 top-0 z-20 w-10 border px-2 py-1.5 text-center font-mono"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-muted)',
                }}
              >
                #
              </th>
              {(sheet.rows[0] ?? []).map((_, ci) => (
                <th
                  key={ci}
                  className="sticky top-0 z-10 min-w-32 border px-2 py-1.5 text-center font-mono font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {colLetter(ci)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((row, ri) => (
              <tr key={ri}>
                <td
                  className="sticky left-0 z-10 border px-2 py-1 text-center font-mono"
                  style={{
                    backgroundColor: 'var(--bg-secondary)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {ri + 1}
                </td>
                {row.map((cell, ci) => {
                  const isSel = selected.r === ri && selected.c === ci;
                  const display = isSel ? cell : evalCell(cell, sheet.rows);
                  return (
                    <td
                      key={ci}
                      onClick={() => setSelected({ r: ri, c: ci })}
                      className="border p-0"
                      style={{
                        borderColor: isSel ? 'var(--accent)' : 'var(--border)',
                        backgroundColor: ri === 0 ? 'var(--bg-tertiary)' : 'var(--bg-primary)',
                        boxShadow: isSel ? 'inset 0 0 0 1.5px var(--accent)' : undefined,
                      }}
                    >
                      <input
                        type="text"
                        value={display}
                        onFocus={() => setSelected({ r: ri, c: ci })}
                        onChange={(e) => updateCell(ri, ci, e.target.value)}
                        className={`w-full bg-transparent px-2 py-1.5 outline-none ${ri === 0 ? 'font-semibold' : ''}`}
                        style={{ color: 'var(--text-primary)' }}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom Sheet Tabs */}
      <div
        className="flex items-center gap-1 border-t px-3 py-1.5 text-xs overflow-x-auto"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        {data.sheets.map((s, idx) => {
          const active = idx === data.activeSheet;
          return (
            <div
              key={idx}
              onClick={() => void persist({ ...data, activeSheet: idx })}
              className="group flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--bg-primary)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--text-secondary)',
                border: active ? '1px solid var(--border)' : '1px solid transparent',
              }}
            >
              <span>{s.name}</span>
              {data.sheets.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteSheet(idx);
                  }}
                  className="opacity-0 group-hover:opacity-100 hover:text-[var(--danger)]"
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
          className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          title="Yeni Sayfa"
        >
          <Plus size={13} />
        </button>
      </div>
    </div>
  );
};
