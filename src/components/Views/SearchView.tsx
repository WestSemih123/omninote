import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, Hash, FileText } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { NoteType } from '../../types';

function highlightText(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text.slice(0, 220);
  const q = query.trim();
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  const start = Math.max(0, idx - 60);
  const snippet = text.slice(start, start + 220);
  const parts = snippet.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
  return (
    <>
      {start > 0 ? '…' : ''}
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark
            key={i}
            className="rounded px-0.5 font-semibold"
            style={{ backgroundColor: 'rgba(250, 204, 21, 0.45)', color: 'inherit' }}
          >
            {part}
          </mark>
        ) : (
          part
        )
      )}
      {start + 220 < text.length ? '…' : ''}
    </>
  );
}

const TYPE_FILTERS: { id: 'all' | NoteType; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'note', label: 'Notlar' },
  { id: 'pdf', label: 'PDF' },
  { id: 'word', label: 'Word' },
  { id: 'spreadsheet', label: 'Excel' },
  { id: 'presentation', label: 'PowerPoint' },
  { id: 'image', label: 'Fotoğraf' },
  { id: 'video', label: 'Video' },
  { id: 'canvas', label: 'Canvas' },
  { id: 'code', label: 'Kod' },
];

export const SearchView: React.FC = () => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const setMainView = useAppStore((s) => s.setMainView);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | NoteType>('all');

  const notes =
    useLiveQuery(
      () =>
        db.notes
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .filter((n) => !n.deletedAt)
          .toArray(),
      [activeWorkspaceId]
    ) ?? [];

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (typeFilter !== 'all' && n.type !== typeFilter) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.plainText.toLowerCase().includes(q) ||
          n.tags.some((tg) => tg.toLowerCase().includes(q)) ||
          (n.fileName?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [notes, query, typeFilter]);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-8" style={{ backgroundColor: 'var(--bg-primary)' }}>
      <div className="page-container space-y-5">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Search size={22} style={{ color: 'var(--accent)' }} /> Gelişmiş Tam Metin Arama
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            Tüm notlar, OCR metinleri, ofis belgeleri ve etiketler içinde anında ara.
          </p>
        </div>

        <div
          className="flex items-center gap-3 rounded-2xl border px-4 py-3"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        >
          <Search size={18} style={{ color: 'var(--accent)' }} />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Kelime, #etiket veya dosya adı yaz..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            {results.length} sonuç
          </span>
        </div>

        {/* Type Filter Chips */}
        <div className="flex flex-wrap gap-1.5">
          {TYPE_FILTERS.map((f) => {
            const active = typeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className="rounded-xl px-3 py-1 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-secondary)',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Results */}
        <div className="space-y-2.5">
          {results.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed py-14 text-center text-sm"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              <FileText size={24} className="mx-auto mb-2 opacity-40" />
              Eşleşen sonuç bulunamadı.
            </div>
          ) : (
            results.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  openNote(n.id);
                  setMainView('editor');
                }}
                className="rounded-2xl border p-4 cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <span>{n.icon}</span>
                    <span>{highlightText(n.title || 'İsimsiz', query)}</span>
                  </div>
                  <span className="rounded-md px-2 py-0.5 text-[10px] uppercase font-semibold" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}>
                    {n.type}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {highlightText(n.plainText || 'İçerik önizlemesi yok', query)}
                </p>
                {n.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {n.tags.map((tg) => (
                      <span
                        key={tg}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px]"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <Hash size={9} /> {tg}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
