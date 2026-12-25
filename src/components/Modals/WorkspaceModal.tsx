import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';

const WS_ICONS = ['✨', '💼', '🎓', '🏠', '🚀', '📚', '🎨', '🧪', '⚡', '🌱'];

export const WorkspaceModal: React.FC = () => {
  const open = useAppStore((s) => s.workspaceModalOpen);
  const setOpen = useAppStore((s) => s.setWorkspaceModalOpen);
  const setActiveWorkspace = useAppStore((s) => s.setActiveWorkspace);
  const lang = useAppStore((s) => s.appearance.language);

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('💼');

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    const now = Date.now();
    const id = crypto.randomUUID();
    await db.workspaces.add({
      id,
      name: clean,
      icon,
      color: '#6366f1',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    setName('');
    setOpen(false);
    await setActiveWorkspace(id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6 animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
            {t(lang, 'newWorkspace')}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t(lang, 'workspaceIcon')}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WS_ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setIcon(em)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl text-lg transition-transform hover:scale-105 cursor-pointer"
                  style={{
                    backgroundColor: icon === em ? 'var(--accent-soft)' : 'var(--bg-tertiary)',
                    border: icon === em ? '1.5px solid var(--accent)' : '1.5px solid transparent',
                  }}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t(lang, 'workspaceName')}
            </label>
            <input
              autoFocus
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: İş, Okul, Projeler..."
              className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: 'var(--bg-primary)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-xl px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="rounded-xl px-4 py-2 text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              {t(lang, 'create')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
