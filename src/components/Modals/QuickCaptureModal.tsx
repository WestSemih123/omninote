import React, { useEffect, useState } from 'react';
import { Zap, X } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';

export const QuickCaptureModal: React.FC = () => {
  const open = useAppStore((s) => s.quickCaptureOpen);
  const setOpen = useAppStore((s) => s.setQuickCaptureOpen);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const setMainView = useAppStore((s) => s.setMainView);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !body.trim()) return;
    const now = Date.now();
    const id = crypto.randomUUID();
    const html = body
      .split('\n')
      .map((line) => `<p>${line}</p>`)
      .join('');
    await db.notes.add({
      id,
      workspaceId: activeWorkspaceId,
      parentId: null,
      type: 'note',
      title: title.trim() || `Hızlı Not (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
      icon: '⚡',
      cover: null,
      content: html,
      plainText: body,
      tags: ['inbox', 'hızlı'],
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    setTitle('');
    setBody('');
    setOpen(false);
    openNote(id, true);
    setMainView('editor');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-lg rounded-2xl border p-5 space-y-3 animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Zap size={16} style={{ color: 'var(--warning)' }} /> Hızlı Yakalama (Quick Capture)
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        <input
          autoFocus
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Başlık (opsiyonel)..."
          className="w-full rounded-xl border px-3 py-2 text-sm font-semibold outline-none"
          style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
        />

        <textarea
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Aklındaki fikri hemen yaz..."
          className="w-full rounded-xl border p-3 text-sm outline-none"
          style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
        />

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-xl px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            İptal
          </button>
          <button
            type="submit"
            className="rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            Kaydet
          </button>
        </div>
      </form>
    </div>
  );
};
