import React, { useEffect } from 'react';
import { X, LayoutTemplate } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { BUILTIN_TEMPLATES, renderTemplateVariables } from '../../utils/templates';

export const TemplatesModal: React.FC = () => {
  const open = useAppStore((s) => s.templatesModalOpen);
  const setOpen = useAppStore((s) => s.setTemplatesModalOpen);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const setMainView = useAppStore((s) => s.setMainView);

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

  const useTemplate = async (tplId: string) => {
    const tpl = BUILTIN_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const now = Date.now();
    const id = crypto.randomUUID();
    const html = renderTemplateVariables(tpl.content);
    const title = renderTemplateVariables(`${tpl.name} — {{tarih}}`);
    await db.notes.add({
      id,
      workspaceId: activeWorkspaceId,
      parentId: null,
      type: 'note',
      title,
      icon: tpl.icon,
      cover: null,
      content: html,
      plainText: html.replace(/<[^>]+>/g, ' '),
      tags: ['şablon'],
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    setOpen(false);
    openNote(id, true);
    setMainView('editor');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border p-6 space-y-4 animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <LayoutTemplate size={18} style={{ color: 'var(--accent)' }} />
            <h2 className="text-base font-bold">Şablon Galerisi</h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {BUILTIN_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => void useTemplate(tpl.id)}
              className="flex items-start gap-3 rounded-2xl border p-4 text-left transition-all hover:scale-[1.01] cursor-pointer"
              style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
            >
              <span className="text-2xl">{tpl.icon}</span>
              <div>
                <div className="text-sm font-bold">{tpl.name}</div>
                <div className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {tpl.description}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
