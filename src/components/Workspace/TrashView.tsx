import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { RotateCcw, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';

export const TrashView: React.FC = () => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const restoreFromTrash = useAppStore((s) => s.restoreFromTrash);
  const deleteForever = useAppStore((s) => s.deleteForever);
  const emptyTrash = useAppStore((s) => s.emptyTrash);
  const lang = useAppStore((s) => s.appearance.language);

  const trashed =
    useLiveQuery(
      () =>
        db.notes
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .filter((n) => n.deletedAt !== null)
          .reverse()
          .sortBy('deletedAt'),
      [activeWorkspaceId]
    ) ?? [];

  return (
    <div
      className="flex flex-1 flex-col overflow-y-auto p-8"
      style={{ backgroundColor: 'var(--bg-primary)' }}
    >
      <div className="page-container">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trash2 size={22} style={{ color: 'var(--danger)' }} />
            <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {t(lang, 'trash')}
            </h1>
          </div>

          {trashed.length > 0 && (
            <button
              type="button"
              onClick={() => void emptyTrash()}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
            >
              {t(lang, 'emptyTrash')}
            </button>
          )}
        </div>

        {trashed.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed py-16 text-center text-sm"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            {t(lang, 'trashEmpty')}
          </div>
        ) : (
          <div className="space-y-2">
            {trashed.map((note) => (
              <div
                key={note.id}
                className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-lg">{note.icon || '📄'}</span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {note.title || t(lang, 'untitled')}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {note.deletedAt ? new Date(note.deletedAt).toLocaleString() : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void restoreFromTrash(note.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    <RotateCcw size={13} /> {t(lang, 'restore')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteForever(note.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 size={13} /> {t(lang, 'deleteForever')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
