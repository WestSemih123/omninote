import React from 'react';
import { Plus, Command, Palette, Sparkles } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';

export const EmptyState: React.FC = () => {
  const createNote = useAppStore((s) => s.createNote);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const lang = useAppStore((s) => s.appearance.language);

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center px-6 text-center"
      style={{ backgroundColor: 'var(--bg-primary)' }}
    >
      <div
        className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl"
        style={{
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--accent)',
        }}
      >
        <Sparkles size={30} />
      </div>

      <h1 className="mb-2 text-2xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
        OmniNote
      </h1>
      <p className="mb-6 max-w-md text-sm" style={{ color: 'var(--text-secondary)' }}>
        {t(lang, 'selectNoteHint')}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          onClick={() => void createNote({ type: 'note' })}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 cursor-pointer"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
        >
          <Plus size={16} /> {t(lang, 'newNote')}
        </button>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
        >
          <Command size={15} /> {t(lang, 'commandPalette')}
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
        >
          <Palette size={15} /> {t(lang, 'themeStudio')}
        </button>
      </div>
    </div>
  );
};
