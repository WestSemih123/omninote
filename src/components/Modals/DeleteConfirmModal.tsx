import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';

export const DeleteConfirmModal: React.FC = () => {
  const noteId = useAppStore((s) => s.pendingDeleteNoteId);
  const confirmDeleteNote = useAppStore((s) => s.confirmDeleteNote);
  const cancelDeleteNote = useAppStore((s) => s.cancelDeleteNote);
  const lang = useAppStore((s) => s.appearance.language);
  const [dontAskAgain, setDontAskAgain] = useState(false);

  const note = useLiveQuery(() => (noteId ? db.notes.get(noteId) : undefined), [noteId]);

  const childCount =
    useLiveQuery(async () => {
      if (!noteId || !note) return 0;
      const allInWs = await db.notes
        .where('workspaceId')
        .equals(note.workspaceId)
        .filter((n) => !n.deletedAt)
        .toArray();
      const descendants = new Set<string>([noteId]);
      let added = true;
      while (added) {
        added = false;
        for (const n of allInWs) {
          if (n.parentId && descendants.has(n.parentId) && !descendants.has(n.id)) {
            descendants.add(n.id);
            added = true;
          }
        }
      }
      return Math.max(0, descendants.size - 1);
    }, [noteId, note?.workspaceId]) ?? 0;

  useEffect(() => {
    if (!noteId) return;
    setDontAskAgain(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelDeleteNote();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        void confirmDeleteNote(dontAskAgain);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [noteId, dontAskAgain, cancelDeleteNote, confirmDeleteNote]);

  if (!noteId || !note) return null;

  const noteTitle = note.title?.trim() || t(lang, 'untitled');

  const heading =
    lang === 'tr'
      ? 'Notu silmek istediğinize emin misiniz?'
      : lang === 'de'
        ? 'Möchtest du diese Notiz wirklich löschen?'
        : 'Are you sure you want to delete this note?';

  const description =
    lang === 'tr'
      ? 'Not Çöp Kutusuna taşınacak. İstediğin zaman Çöp Kutusundan geri yükleyebilirsin.'
      : lang === 'de'
        ? 'Die Notiz wird in den Papierkorb verschoben und kann jederzeit wiederhergestellt werden.'
        : 'The note will be moved to Trash. You can restore it anytime from Trash.';

  const childWarning =
    childCount > 0
      ? lang === 'tr'
        ? `Bu notun altındaki ${childCount} alt sayfa da çöp kutusuna taşınacak.`
        : lang === 'de'
          ? `${childCount} Unterseite(n) werden ebenfalls in den Papierkorb verschoben.`
          : `${childCount} subpage(s) inside this note will also be moved to Trash.`
      : null;

  const dontAskLabel =
    lang === 'tr'
      ? 'Bir daha sorma (Ayarlar → Arayüz Düzeni bölümünden tekrar açabilirsin)'
      : lang === 'de'
        ? 'Nicht mehr fragen (unter Einstellungen wieder aktivierbar)'
        : "Don't ask again (can be re-enabled in Settings → Layout)";

  const confirmBtn =
    lang === 'tr' ? 'Evet, Sil' : lang === 'de' ? 'Ja, löschen' : 'Yes, Delete';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs animate-fade-in"
      onClick={cancelDeleteNote}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-5 shadow-2xl animate-scale-in space-y-4"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'color-mix(in srgb, var(--danger) 15%, transparent)', color: 'var(--danger)' }}
            >
              <AlertTriangle size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {heading}
              </h3>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={cancelDeleteNote}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Target note preview pill */}
        <div
          className="flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs"
          style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
        >
          <span className="text-base leading-none">{note.icon || '📄'}</span>
          <span className="flex-1 truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
            {noteTitle}
          </span>
        </div>

        {childWarning && (
          <div
            className="rounded-xl border px-3 py-2 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--bg-primary)',
              borderColor: 'var(--warning)',
              color: 'var(--warning)',
            }}
          >
            {childWarning}
          </div>
        )}

        <label className="flex items-center gap-2 text-[11px] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={dontAskAgain}
            onChange={(e) => setDontAskAgain(e.target.checked)}
            className="h-3.5 w-3.5 accent-[var(--accent)] cursor-pointer"
          />
          <span style={{ color: 'var(--text-secondary)' }}>{dontAskLabel}</span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={cancelDeleteNote}
            className="rounded-xl border px-3.5 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => void confirmDeleteNote(dontAskAgain)}
            className="flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
            style={{ backgroundColor: 'var(--danger)' }}
          >
            <Trash2 size={13} />
            {confirmBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
