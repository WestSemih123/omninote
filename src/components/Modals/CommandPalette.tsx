import React, { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Search,
  Plus,
  FolderPlus,
  Palette,
  Columns2,
  Maximize2,
  Globe,
  Sparkles,
  FileText,
  BookOpen,
  FileType2,
  FileSpreadsheet,
  Presentation,
  Keyboard,
  Calendar,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { BUILTIN_THEMES } from '../../themes/presets';
import { t } from '../../i18n/translations';
import { formatShortcutLabel, resolveShortcuts } from '../../utils/shortcuts';

interface PaletteItem {
  id: string;
  group: 'notes' | 'commands' | 'themes';
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  action: () => void;
}

export const CommandPalette: React.FC = () => {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const createNote = useAppStore((s) => s.createNote);
  const toggleSplitWithCurrent = useAppStore((s) => s.toggleSplitWithCurrent);
  const zenMode = useAppStore((s) => s.zenMode);
  const setZenMode = useAppStore((s) => s.setZenMode);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const setWorkspaceModalOpen = useAppStore((s) => s.setWorkspaceModalOpen);
  const setTutorialOpen = useAppStore((s) => s.setTutorialOpen);
  const setAiModalOpen = useAppStore((s) => s.setAiModalOpen);
  const setShortcutsModalOpen = useAppStore((s) => s.setShortcutsModalOpen);
  const openOrCreateDailyNote = useAppStore((s) => s.openOrCreateDailyNote);
  const appearance = useAppStore((s) => s.appearance);
  const updateAppearance = useAppStore((s) => s.updateAppearance);
  const lang = appearance.language;
  const sc = useMemo(() => resolveShortcuts(appearance.shortcuts), [appearance.shortcuts]);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  const notes =
    useLiveQuery(
      () =>
        activeWorkspaceId
          ? db.notes
              .where('workspaceId')
              .equals(activeWorkspaceId)
              .filter((n) => !n.deletedAt)
              .toArray()
          : [],
      [activeWorkspaceId]
    ) ?? [];

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const noteItems: PaletteItem[] = notes
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.plainText.toLowerCase().includes(q) ||
          n.tags.some((tg) => tg.toLowerCase().includes(q))
      )
      .slice(0, 8)
      .map((n) => ({
        id: `note-${n.id}`,
        group: 'notes',
        label: n.title || t(lang, 'untitled'),
        subtitle: n.tags.length > 0 ? n.tags.map((tg) => `#${tg}`).join(' ') : undefined,
        icon: <span className="text-sm">{n.icon || '📄'}</span>,
        action: () => {
          openNote(n.id);
          setOpen(false);
        },
      }));

    const allCommands: PaletteItem[] = [
      {
        id: 'cmd-new-note',
        group: 'commands',
        label: t(lang, 'newNote'),
        subtitle: formatShortcutLabel(sc.newNote) || undefined,
        icon: <Plus size={14} />,
        action: () => {
          setOpen(false);
          void createNote({ type: 'note' });
        },
      },
      {
        id: 'cmd-daily-note',
        group: 'commands',
        label:
          lang === 'tr'
            ? 'Bugünün Günlük Notunu Aç'
            : lang === 'de'
              ? 'Heutige Tagesnotiz öffnen'
              : "Open Today's Daily Note",
        subtitle: formatShortcutLabel(sc.newDailyNote) || undefined,
        icon: <Calendar size={14} />,
        action: () => {
          setOpen(false);
          void openOrCreateDailyNote();
        },
      },
      {
        id: 'cmd-new-folder',
        group: 'commands',
        label: t(lang, 'newFolder'),
        subtitle: formatShortcutLabel(sc.newFolder) || undefined,
        icon: <FolderPlus size={14} />,
        action: () => {
          setOpen(false);
          void createNote({ type: 'folder', title: t(lang, 'newFolder') });
        },
      },
      {
        id: 'cmd-new-word',
        group: 'commands',
        label: lang === 'tr' ? 'Yeni Word Belgesi (.docx)' : 'New Word Document (.docx)',
        icon: <FileType2 size={14} />,
        action: () => {
          setOpen(false);
          void createNote({ type: 'word', title: 'Yeni Word Belgesi' });
        },
      },
      {
        id: 'cmd-new-excel',
        group: 'commands',
        label: lang === 'tr' ? 'Yeni Excel Tablosu (.xlsx)' : 'New Excel Spreadsheet (.xlsx)',
        icon: <FileSpreadsheet size={14} />,
        action: () => {
          setOpen(false);
          void createNote({ type: 'spreadsheet', title: 'Yeni Excel Tablosu' });
        },
      },
      {
        id: 'cmd-new-ppt',
        group: 'commands',
        label: lang === 'tr' ? 'Yeni PowerPoint Sunumu (.pptx)' : 'New PowerPoint Presentation (.pptx)',
        icon: <Presentation size={14} />,
        action: () => {
          setOpen(false);
          void createNote({ type: 'presentation', title: 'Yeni Sunum' });
        },
      },
      {
        id: 'cmd-ai',
        group: 'commands',
        label: lang === 'tr' ? 'AI Asistanını Aç (Gemini / OpenAI)' : lang === 'de' ? 'KI-Assistent öffnen' : 'Open AI Assistant',
        subtitle: formatShortcutLabel(sc.openAiAssistant) || undefined,
        icon: <Sparkles size={14} />,
        action: () => {
          setOpen(false);
          setAiModalOpen(true);
        },
      },
      {
        id: 'cmd-shortcuts-guide',
        group: 'commands',
        label:
          lang === 'tr'
            ? 'Klavye Kısayolları Rehberi'
            : lang === 'de'
              ? 'Tastenkürzel-Übersicht'
              : 'Keyboard Shortcuts Guide',
        subtitle: formatShortcutLabel(sc.openShortcutsHelp) || undefined,
        icon: <Keyboard size={14} />,
        action: () => {
          setOpen(false);
          setShortcutsModalOpen(true);
        },
      },
      {
        id: 'cmd-shortcuts-customize',
        group: 'commands',
        label:
          lang === 'tr'
            ? 'Klavye Kısayollarını Özelleştir (Tuş Ata)'
            : lang === 'de'
              ? 'Tastenkürzel anpassen'
              : 'Customize Keyboard Shortcuts',
        icon: <Keyboard size={14} />,
        action: () => {
          setOpen(false);
          setSettingsOpen(true, 'shortcuts');
        },
      },
      {
        id: 'cmd-tutorial',
        group: 'commands',
        label: lang === 'tr' ? 'Başlangıç Rehberini Aç (Tutorial)' : 'Open Quick Tutorial',
        icon: <BookOpen size={14} />,
        action: () => {
          setOpen(false);
          setTutorialOpen(true);
        },
      },
      {
        id: 'cmd-split',
        group: 'commands',
        label: t(lang, 'splitView'),
        subtitle: formatShortcutLabel(sc.toggleSplitView) || undefined,
        icon: <Columns2 size={14} />,
        action: () => {
          toggleSplitWithCurrent();
          setOpen(false);
        },
      },
      {
        id: 'cmd-zen',
        group: 'commands',
        label: zenMode ? t(lang, 'exitZen') : t(lang, 'zenMode'),
        subtitle: formatShortcutLabel(sc.toggleZenMode) || undefined,
        icon: <Maximize2 size={14} />,
        action: () => {
          setZenMode(!zenMode);
          setOpen(false);
        },
      },
      {
        id: 'cmd-settings',
        group: 'commands',
        label: t(lang, 'themeStudio'),
        subtitle: formatShortcutLabel(sc.openSettings) || undefined,
        icon: <Palette size={14} />,
        action: () => {
          setOpen(false);
          setSettingsOpen(true);
        },
      },
      {
        id: 'cmd-workspace',
        group: 'commands',
        label: t(lang, 'newWorkspace'),
        icon: <Sparkles size={14} />,
        action: () => {
          setOpen(false);
          setWorkspaceModalOpen(true);
        },
      },
      {
        id: 'cmd-lang',
        group: 'commands',
        label:
          lang === 'tr'
            ? 'Language → English (EN)'
            : lang === 'en'
              ? 'Sprache → Deutsch (DE)'
              : 'Dil → Türkçe (TR)',
        icon: <Globe size={14} />,
        action: () => {
          const next = lang === 'tr' ? 'en' : lang === 'en' ? 'de' : 'tr';
          void updateAppearance({ language: next });
          setOpen(false);
        },
      },
    ];
    const commandItems = allCommands.filter((c) => !q || c.label.toLowerCase().includes(q));

    const themeItems: PaletteItem[] = BUILTIN_THEMES.filter(
      (th) => !q || th.name.toLowerCase().includes(q) || 'tema theme'.includes(q)
    ).map((th) => ({
      id: `theme-${th.id}`,
      group: 'themes',
      label: `${t(lang, 'theme')}: ${th.name}`,
      icon: (
        <span
          className="h-3.5 w-3.5 rounded-full border"
          style={{
            backgroundColor: th.colors.bgPrimary,
            borderColor: th.colors.accent,
            boxShadow: `inset 0 0 0 3px ${th.colors.accent}`,
          }}
        />
      ),
      action: () => {
        void updateAppearance({ themeId: th.id, accentOverride: null });
        setOpen(false);
      },
    }));

    return [...noteItems, ...commandItems, ...themeItems];
  }, [
    notes,
    query,
    lang,
    zenMode,
    openNote,
    setOpen,
    createNote,
    toggleSplitWithCurrent,
    setZenMode,
    setSettingsOpen,
    setWorkspaceModalOpen,
    setTutorialOpen,
    setAiModalOpen,
    setShortcutsModalOpen,
    openOrCreateDailyNote,
    sc,
    updateAppearance,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].action();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div
          className="flex items-center gap-3 border-b px-4 py-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <Search size={17} style={{ color: 'var(--accent)' }} />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'commandPlaceholder')}
            className="flex-1 bg-transparent text-sm outline-none placeholder:opacity-50"
            style={{ color: 'var(--text-primary)' }}
          />
          <kbd
            className="rounded-md border px-1.5 py-0.5 text-[10px]"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              <FileText size={20} className="mx-auto mb-2 opacity-40" />
              {t(lang, 'noResults')}
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === selectedIndex;
              const prevGroup = idx > 0 ? items[idx - 1].group : null;
              const showGroupHeader = item.group !== prevGroup;
              const groupLabel =
                item.group === 'notes'
                  ? t(lang, 'notes')
                  : item.group === 'commands'
                    ? t(lang, 'commands')
                    : t(lang, 'quickThemes');

              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div
                      className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {groupLabel}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={item.action}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-active)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                      {item.icon}
                    </span>
                    <span className="flex-1 truncate font-medium">{item.label}</span>
                    {item.subtitle && (
                      <span className="text-[11px] opacity-60">{item.subtitle}</span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
