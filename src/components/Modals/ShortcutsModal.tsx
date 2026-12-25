import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Search, Settings2, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import {
  formatShortcutParts,
  resolveShortcuts,
  SHORTCUT_CATEGORY_LABELS,
  SHORTCUT_DEFINITIONS,
  type ShortcutCategoryId,
} from '../../utils/shortcuts';

const CATEGORY_ORDER: ShortcutCategoryId[] = ['general', 'notes', 'layout', 'tabs', 'views'];

export const ShortcutsModal: React.FC = () => {
  const open = useAppStore((s) => s.shortcutsModalOpen);
  const setOpen = useAppStore((s) => s.setShortcutsModalOpen);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const appearance = useAppStore((s) => s.appearance);
  const lang = appearance.language;
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const activeShortcuts = useMemo(
    () => resolveShortcuts(appearance.shortcuts),
    [appearance.shortcuts]
  );

  if (!open) return null;

  const q = query.trim().toLowerCase();

  const title =
    lang === 'tr'
      ? 'Klavye Kısayolları Rehberi'
      : lang === 'de'
        ? 'Tastenkürzel-Übersicht'
        : 'Keyboard Shortcuts Guide';
  const searchPh =
    lang === 'tr'
      ? 'Kısayol veya işlem ara...'
      : lang === 'de'
        ? 'Tastenkürzel oder Aktion suchen...'
        : 'Search shortcut or action...';
  const customizeLabel =
    lang === 'tr'
      ? 'Tuşları Özelleştir'
      : lang === 'de'
        ? 'Tasten anpassen'
        : 'Customize Keys';
  const unassignedLabel =
    lang === 'tr' ? 'Atanmamış' : lang === 'de' ? 'Nicht belegt' : 'Unassigned';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Keyboard size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold">{title}</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {lang === 'tr'
                  ? 'Tüm kısayollar Ayarlar → Kısayollar sekmesinden dilediğin gibi değiştirilebilir.'
                  : lang === 'de'
                    ? 'Alle Kürzel lassen sich unter Einstellungen → Tastenkürzel frei belegen.'
                    : 'Every shortcut can be remapped anytime in Settings → Shortcuts.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setSettingsOpen(true, 'shortcuts');
              }}
              className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Settings2 size={13} />
              {customizeLabel}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="border-b px-5 py-2.5" style={{ borderColor: 'var(--border)' }}>
          <div
            className="flex items-center gap-2 rounded-xl border px-3 py-1.5"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
          >
            <Search size={14} style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPh}
              className="w-full bg-transparent text-xs outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>
        </div>

        {/* Grouped Grid */}
        <div className="grid grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {CATEGORY_ORDER.map((cat) => {
            const defs = SHORTCUT_DEFINITIONS.filter((d) => {
              if (d.category !== cat) return false;
              if (!q) return true;
              const combo = activeShortcuts[d.id] || '';
              return (
                d.labels[lang].toLowerCase().includes(q) ||
                combo.toLowerCase().includes(q) ||
                SHORTCUT_CATEGORY_LABELS[cat][lang].toLowerCase().includes(q)
              );
            });
            if (defs.length === 0) return null;
            return (
              <div
                key={cat}
                className="rounded-xl border p-3.5"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
              >
                <div
                  className="mb-2.5 text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--accent)' }}
                >
                  {SHORTCUT_CATEGORY_LABELS[cat][lang]}
                </div>
                <div className="space-y-2">
                  {defs.map((def) => {
                    const combo = activeShortcuts[def.id];
                    const parts = formatShortcutParts(combo);
                    return (
                      <div key={def.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                          {def.labels[lang]}
                        </span>
                        {parts.length > 0 ? (
                          <div className="flex shrink-0 items-center gap-1">
                            {parts.map((p, idx) => (
                              <kbd
                                key={idx}
                                className="rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold shadow-xs"
                                style={{
                                  backgroundColor: 'var(--bg-secondary)',
                                  borderColor: 'var(--border)',
                                  color: 'var(--text-primary)',
                                }}
                              >
                                {p}
                              </kbd>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[10px] italic" style={{ color: 'var(--text-muted)' }}>
                            {unassignedLabel}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
