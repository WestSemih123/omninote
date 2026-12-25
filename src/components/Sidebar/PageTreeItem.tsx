import React, { useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Plus,
  MoreHorizontal,
  Star,
  Pin,
  Copy,
  Trash2,
  Columns2,
} from 'lucide-react';
import type { Note } from '../../types';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';
import { db } from '../../db/database';

interface PageTreeItemProps {
  note: Note;
  allNotes: Note[];
  depth: number;
  activeNoteId: string | null;
}

export const PageTreeItem: React.FC<PageTreeItemProps> = ({
  note,
  allNotes,
  depth,
  activeNoteId,
}) => {
  const [expanded, setExpanded] = useState(depth < 1);
  const [menuOpen, setMenuOpen] = useState(false);

  const openNote = useAppStore((s) => s.openNote);
  const openInSplit = useAppStore((s) => s.openInSplit);
  const createNote = useAppStore((s) => s.createNote);
  const duplicateNote = useAppStore((s) => s.duplicateNote);
  const requestDeleteNote = useAppStore((s) => s.requestDeleteNote);
  const lang = useAppStore((s) => s.appearance.language);

  const children = allNotes
    .filter((n) => n.parentId === note.id)
    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.order - b.order);

  const isActive = activeNoteId === note.id;

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    await db.notes.update(note.id, { isFavorite: !note.isFavorite, updatedAt: Date.now() });
  };

  const handleTogglePin = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    await db.notes.update(note.id, { isPinned: !note.isPinned, updatedAt: Date.now() });
  };

  const handleAddSubpage = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    setExpanded(true);
    await createNote({ parentId: note.id, type: 'note' });
  };

  return (
    <div className="select-none">
      <div
        role="treeitem"
        tabIndex={0}
        data-note-id={note.id}
        className="tree-item group relative flex items-center gap-1 rounded-lg px-2 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
        style={{
          paddingLeft: `${8 + depth * 14}px`,
          backgroundColor: isActive ? 'var(--bg-active)' : 'transparent',
          color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
        }}
        onMouseEnter={(e) => {
          if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
        }}
        onMouseLeave={(e) => {
          if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
        }}
        onClick={(e) => {
          e.currentTarget.focus();
          openNote(note.id, e.ctrlKey || e.metaKey);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Delete' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
            e.preventDefault();
            e.stopPropagation();
            void requestDeleteNote(note.id);
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openNote(note.id, e.ctrlKey || e.metaKey);
          }
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10"
          style={{
            opacity: children.length > 0 || note.type === 'folder' ? 0.8 : 0.25,
          }}
          aria-label="Toggle children"
        >
          {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>

        <span className="shrink-0 text-sm leading-none">{note.icon || '📄'}</span>

        <span className="flex-1 truncate font-medium">
          {note.title || t(lang, 'untitled')}
        </span>

        {note.isPinned && (
          <Pin size={11} className="shrink-0 opacity-60" style={{ color: 'var(--accent)' }} />
        )}

        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={handleAddSubpage}
            title={t(lang, 'newSubpage')}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <Plus size={13} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <MoreHorizontal size={13} />
          </button>
        </div>

        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(false);
              }}
            />
            <div
              className="absolute right-2 top-8 z-40 w-48 rounded-xl border p-1.5 text-xs animate-scale-in"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow)',
                color: 'var(--text-primary)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={handleAddSubpage}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)]"
              >
                <Plus size={13} /> {t(lang, 'newSubpage')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openInSplit(note.id);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)]"
              >
                <Columns2 size={13} /> {t(lang, 'openInSplit')}
              </button>
              <button
                type="button"
                onClick={handleToggleFavorite}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)]"
              >
                <Star size={13} /> {note.isFavorite ? t(lang, 'unfavorite') : t(lang, 'favorite')}
              </button>
              <button
                type="button"
                onClick={handleTogglePin}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)]"
              >
                <Pin size={13} /> {note.isPinned ? t(lang, 'unpin') : t(lang, 'pin')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void duplicateNote(note.id);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)]"
              >
                <Copy size={13} /> {t(lang, 'duplicate')}
              </button>
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  void requestDeleteNote(note.id);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 size={13} /> {t(lang, 'moveToTrash')}
              </button>
            </div>
          </>
        )}
      </div>

      {expanded && children.length > 0 && (
        <div className="mt-0.5">
          {children.map((child) => (
            <PageTreeItem
              key={child.id}
              note={child}
              allNotes={allNotes}
              depth={depth + 1}
              activeNoteId={activeNoteId}
            />
          ))}
        </div>
      )}
    </div>
  );
};
