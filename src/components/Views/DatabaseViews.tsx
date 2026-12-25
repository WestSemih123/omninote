import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Kanban, Table2, Calendar, LayoutGrid, Plus } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { Note, NotePriority, NoteStatus } from '../../types';

type SubView = 'kanban' | 'table' | 'calendar' | 'gallery';

const COLUMNS: { id: NoteStatus; label: string; color: string }[] = [
  { id: 'todo', label: 'Yapılacak', color: '#f59e0b' },
  { id: 'in-progress', label: 'Devam Ediyor', color: '#3b82f6' },
  { id: 'done', label: 'Tamamlandı', color: '#10b981' },
];

export const DatabaseViews: React.FC = () => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const setMainView = useAppStore((s) => s.setMainView);
  const createNote = useAppStore((s) => s.createNote);

  const [subView, setSubView] = useState<SubView>('kanban');

  const notes =
    useLiveQuery(
      () =>
        db.notes
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .filter((n) => !n.deletedAt && n.type !== 'folder')
          .toArray(),
      [activeWorkspaceId]
    ) ?? [];

  const updateNoteField = async (id: string, patch: Partial<Note>) => {
    await db.notes.update(id, { ...patch, updatedAt: Date.now() });
  };

  const openAndEdit = (id: string) => {
    openNote(id);
    setMainView('editor');
  };

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  return (
    <div className="flex flex-1 flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-primary)' }}>
      {/* Header Switcher */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-6 py-3"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'kanban', label: 'Kanban', icon: <Kanban size={14} /> },
              { id: 'table', label: 'Tablo', icon: <Table2 size={14} /> },
              { id: 'calendar', label: 'Takvim', icon: <Calendar size={14} /> },
              { id: 'gallery', label: 'Galeri', icon: <LayoutGrid size={14} /> },
            ] as { id: SubView; label: string; icon: React.ReactNode }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: subView === tab.id ? 'var(--accent-soft)' : 'transparent',
                color: subView === tab.id ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={async () => {
            const id = await createNote({ type: 'note', title: 'Yeni Kart' });
            await db.notes.update(id, { status: 'todo' });
          }}
          className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
        >
          <Plus size={14} /> Yeni Kayıt
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto p-6">
        {subView === 'kanban' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 h-full">
            {COLUMNS.map((col) => {
              const colNotes = notes.filter((n) => (n.status ?? 'todo') === col.id);
              return (
                <div
                  key={col.id}
                  className="flex flex-col rounded-2xl border p-3"
                  style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const noteId = e.dataTransfer.getData('text/plain');
                    if (noteId) void updateNoteField(noteId, { status: col.id });
                  }}
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                      {col.label}
                    </span>
                    <span className="rounded-full px-2 py-0.5 text-[11px]" style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}>
                      {colNotes.length}
                    </span>
                  </div>

                  <div className="space-y-2 overflow-y-auto">
                    {colNotes.map((n) => (
                      <div
                        key={n.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData('text/plain', n.id)}
                        onClick={() => openAndEdit(n.id)}
                        className="rounded-xl border p-3 cursor-pointer transition-transform hover:-translate-y-0.5"
                        style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                      >
                        <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
                          <span>{n.icon}</span>
                          <span className="truncate">{n.title || 'İsimsiz'}</span>
                        </div>
                        <p className="line-clamp-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          {n.plainText || 'İçerik yok'}
                        </p>
                        {n.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {n.tags.slice(0, 3).map((tg) => (
                              <span
                                key={tg}
                                className="rounded px-1.5 py-0.5 text-[10px]"
                                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                              >
                                #{tg}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {subView === 'table' && (
          <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border)' }}>
            <table className="w-full text-left text-xs">
              <thead style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-muted)' }}>
                <tr>
                  <th className="px-4 py-3">Başlık</th>
                  <th className="px-4 py-3">Durum</th>
                  <th className="px-4 py-3">Öncelik</th>
                  <th className="px-4 py-3">Tarih</th>
                  <th className="px-4 py-3">Etiketler</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((n) => (
                  <tr
                    key={n.id}
                    className="border-t hover:bg-[var(--bg-hover)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td
                      onClick={() => openAndEdit(n.id)}
                      className="px-4 py-2.5 font-semibold cursor-pointer"
                    >
                      {n.icon} {n.title || 'İsimsiz'}
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={n.status ?? 'todo'}
                        onChange={(e) => void updateNoteField(n.id, { status: e.target.value as NoteStatus })}
                        className="rounded-lg border px-2 py-1 text-xs outline-none"
                        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                      >
                        <option value="todo">Yapılacak</option>
                        <option value="in-progress">Devam Ediyor</option>
                        <option value="done">Tamamlandı</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={n.priority ?? 'medium'}
                        onChange={(e) => void updateNoteField(n.id, { priority: e.target.value as NotePriority })}
                        className="rounded-lg border px-2 py-1 text-xs outline-none"
                        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                      >
                        <option value="low">Düşük</option>
                        <option value="medium">Orta</option>
                        <option value="high">Yüksek</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <input
                        type="date"
                        value={n.dueDate ?? ''}
                        onChange={(e) => void updateNoteField(n.id, { dueDate: e.target.value || null })}
                        className="rounded-lg border px-2 py-1 text-xs outline-none"
                        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      {n.tags.map((tg) => `#${tg}`).join(' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {subView === 'calendar' && (
          <div>
            <h2 className="mb-4 text-base font-bold">
              {now.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })}
            </h2>
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const dayNotes = notes.filter(
                  (n) =>
                    n.dueDate === dateStr ||
                    new Date(n.updatedAt).toISOString().slice(0, 10) === dateStr
                );
                const isToday = day === now.getDate();
                return (
                  <div
                    key={day}
                    className="min-h-24 rounded-xl border p-2"
                    style={{
                      backgroundColor: 'var(--bg-secondary)',
                      borderColor: isToday ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    <div
                      className="mb-1 text-xs font-bold"
                      style={{ color: isToday ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      {day}
                    </div>
                    <div className="space-y-1">
                      {dayNotes.slice(0, 3).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => openAndEdit(n.id)}
                          className="block w-full truncate rounded px-1.5 py-0.5 text-left text-[10px] font-medium cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {n.icon} {n.title || 'İsimsiz'}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subView === 'gallery' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {notes.map((n) => (
              <div
                key={n.id}
                onClick={() => openAndEdit(n.id)}
                className="overflow-hidden rounded-2xl border cursor-pointer transition-transform hover:-translate-y-0.5"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                <div
                  className="h-24 w-full"
                  style={{
                    background:
                      n.cover || 'linear-gradient(135deg, var(--accent-soft), var(--bg-tertiary))',
                  }}
                />
                <div className="p-4">
                  <div className="mb-1 flex items-center gap-2 font-bold text-sm">
                    <span>{n.icon}</span>
                    <span className="truncate">{n.title || 'İsimsiz'}</span>
                  </div>
                  <p className="line-clamp-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {n.plainText || 'İçerik yok'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
