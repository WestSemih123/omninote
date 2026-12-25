import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckSquare, Square, ExternalLink } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';

interface ExtractedTask {
  noteId: string;
  noteTitle: string;
  noteIcon: string;
  index: number;
  text: string;
  checked: boolean;
}

export const TasksView: React.FC = () => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const setMainView = useAppStore((s) => s.setMainView);
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('open');

  const notes =
    useLiveQuery(
      () =>
        db.notes
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .filter((n) => !n.deletedAt && n.type === 'note')
          .toArray(),
      [activeWorkspaceId]
    ) ?? [];

  const tasks = useMemo<ExtractedTask[]>(() => {
    const out: ExtractedTask[] = [];
    const parser = new DOMParser();
    for (const n of notes) {
      if (!n.content.includes('data-checked') && !n.content.includes('taskList')) continue;
      const doc = parser.parseFromString(n.content, 'text/html');
      const items = Array.from(doc.querySelectorAll('ul[data-type="taskList"] li, li[data-checked]'));
      items.forEach((li, idx) => {
        const checked = li.getAttribute('data-checked') === 'true';
        const text = li.textContent?.trim() ?? '';
        if (text) {
          out.push({
            noteId: n.id,
            noteTitle: n.title || 'İsimsiz Not',
            noteIcon: n.icon || '📄',
            index: idx,
            text,
            checked,
          });
        }
      });
    }
    return out;
  }, [notes]);

  const toggleTask = async (task: ExtractedTask) => {
    const note = await db.notes.get(task.noteId);
    if (!note) return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(note.content, 'text/html');
    const items = doc.querySelectorAll('ul[data-type="taskList"] li, li[data-checked]');
    const target = items[task.index];
    if (target) {
      const next = task.checked ? 'false' : 'true';
      target.setAttribute('data-checked', next);
      await db.notes.update(note.id, {
        content: doc.body.innerHTML,
        updatedAt: Date.now(),
      });
    }
  };

  const visible = tasks.filter((tk) =>
    filter === 'all' ? true : filter === 'open' ? !tk.checked : tk.checked
  );

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-8" style={{ backgroundColor: 'var(--bg-primary)' }}>
      <div className="page-container">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <CheckSquare size={22} style={{ color: 'var(--accent)' }} /> Merkezi Görevler
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Tüm notlarının içindeki yapılacaklar listeleri otomatik burada toplanır.
            </p>
          </div>

          <div className="flex gap-1 rounded-xl border p-1 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-secondary)' }}>
            {(
              [
                { id: 'open', label: 'Açık' },
                { id: 'done', label: 'Tamamlanan' },
                { id: 'all', label: 'Tümü' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className="rounded-lg px-3 py-1 font-semibold cursor-pointer"
                style={{
                  backgroundColor: filter === f.id ? 'var(--accent-soft)' : 'transparent',
                  color: filter === f.id ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed py-14 text-center text-sm"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            Bu filtrede görev yok. Herhangi bir notta <code>/</code> yazıp "Yapılacaklar Listesi" eklediğinde burada görünür!
          </div>
        ) : (
          <div className="space-y-2">
            {visible.map((task, i) => (
              <div
                key={`${task.noteId}-${task.index}-${i}`}
                className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => void toggleTask(task)}
                  className="flex flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  {task.checked ? (
                    <CheckSquare size={17} style={{ color: 'var(--success)' }} />
                  ) : (
                    <Square size={17} style={{ color: 'var(--text-muted)' }} />
                  )}
                  <span
                    className={`text-sm ${task.checked ? 'line-through opacity-55' : ''}`}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {task.text}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    openNote(task.noteId);
                    setMainView('editor');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>{task.noteIcon}</span>
                  <span className="max-w-36 truncate">{task.noteTitle}</span>
                  <ExternalLink size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
