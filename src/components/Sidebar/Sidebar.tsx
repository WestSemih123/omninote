import React, { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Search,
  Plus,
  FolderPlus,
  Star,
  Trash2,
  Hash,
  Settings,
  ChevronDown,
  FileText,
  Sparkles,
  PanelLeftClose,
  Upload,
  BookOpen,
  FileSpreadsheet,
  Presentation,
  FileType2,
  Network,
  Kanban,
  CheckSquare,
  Flame,
  Brain,
  LayoutTemplate,
  PenTool,
  Code2,
  ShieldCheck,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';
import { DEFAULT_LAYOUT } from '../../themes/presets';
import { ACCEPTED_IMPORT_EXTENSIONS } from '../../utils/fileImporter';
import { PageTreeItem } from './PageTreeItem';

export const Sidebar: React.FC = () => {
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [newDocMenuOpen, setNewDocMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useAppStore((s) => s.setActiveWorkspace);
  const sidebarSection = useAppStore((s) => s.sidebarSection);
  const mainView = useAppStore((s) => s.mainView);
  const activeTag = useAppStore((s) => s.activeTag);
  const setSidebarSection = useAppStore((s) => s.setSidebarSection);
  const setMainView = useAppStore((s) => s.setMainView);
  const createNote = useAppStore((s) => s.createNote);
  const importFiles = useAppStore((s) => s.importFiles);
  const openNote = useAppStore((s) => s.openNote);
  const requestDeleteNote = useAppStore((s) => s.requestDeleteNote);
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const setWorkspaceModalOpen = useAppStore((s) => s.setWorkspaceModalOpen);
  const setTutorialOpen = useAppStore((s) => s.setTutorialOpen);
  const setBackupModalOpen = useAppStore((s) => s.setBackupModalOpen);
  const setTemplatesModalOpen = useAppStore((s) => s.setTemplatesModalOpen);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const appearance = useAppStore((s) => s.appearance);
  const lang = appearance.language;
  const layout = { ...DEFAULT_LAYOUT, ...(appearance.layout ?? {}) };

  const activeNoteId = tabs.find((tab) => tab.id === activeTabId)?.noteId ?? null;

  const workspaces =
    useLiveQuery(() => db.workspaces.filter((w) => !w.deletedAt).toArray(), []) ?? [];

  const allWorkspaceNotes =
    useLiveQuery(
      () =>
        activeWorkspaceId
          ? db.notes.where('workspaceId').equals(activeWorkspaceId).toArray()
          : [],
      [activeWorkspaceId]
    ) ?? [];

  const activeNotes = useMemo(
    () => allWorkspaceNotes.filter((n) => !n.deletedAt),
    [allWorkspaceNotes]
  );

  const trashedCount = useMemo(
    () => allWorkspaceNotes.filter((n) => n.deletedAt !== null).length,
    [allWorkspaceNotes]
  );

  const favoriteNotes = useMemo(
    () => activeNotes.filter((n) => n.isFavorite),
    [activeNotes]
  );

  const rootNotes = useMemo(
    () =>
      activeNotes
        .filter((n) => !n.parentId)
        .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.order - b.order),
    [activeNotes]
  );

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of activeNotes) {
      for (const tag of n.tags) {
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [activeNotes]);

  const filteredByTag = useMemo(() => {
    if (sidebarSection !== 'tag' || !activeTag) return [];
    return activeNotes.filter((n) => n.tags.includes(activeTag));
  }, [activeNotes, sidebarSection, activeTag]);

  const currentWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);

  return (
    <aside
      className={`flex h-full shrink-0 flex-col select-none ${
        layout.sidebarPosition === 'right' ? 'border-l' : 'border-r'
      }`}
      style={{
        width: `${layout.sidebarWidth}px`,
        backgroundColor: 'var(--bg-secondary)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Workspace Switcher */}
      <div
        className="relative flex items-center justify-between gap-2 border-b px-3 py-2.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => setWsMenuOpen((v) => !v)}
          className="flex flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-hover)] min-w-0"
        >
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            {currentWorkspace?.icon || '✨'}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {currentWorkspace?.name || 'OmniNote'}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              OmniNote • {activeNotes.length} {t(lang, 'notes').toLowerCase()}
            </div>
          </div>
          <ChevronDown size={14} style={{ color: 'var(--text-muted)' }} />
        </button>

        <button
          type="button"
          onClick={toggleSidebar}
          title={t(lang, 'toggleSidebar')}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: 'var(--text-muted)' }}
        >
          <PanelLeftClose size={15} />
        </button>

        {wsMenuOpen && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setWsMenuOpen(false)} />
            <div
              className="absolute left-3 right-3 top-14 z-40 rounded-xl border p-1.5 animate-scale-in"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border)',
                boxShadow: 'var(--shadow)',
              }}
            >
              <div
                className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {t(lang, 'workspaces')}
              </div>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    setWsMenuOpen(false);
                    void setActiveWorkspace(ws.id);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: ws.id === activeWorkspaceId ? 'var(--bg-active)' : undefined,
                    color: 'var(--text-primary)',
                  }}
                >
                  <span>{ws.icon}</span>
                  <span className="flex-1 truncate font-medium">{ws.name}</span>
                </button>
              ))}
              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <button
                type="button"
                onClick={() => {
                  setWsMenuOpen(false);
                  setWorkspaceModalOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium hover:bg-[var(--bg-hover)]"
                style={{ color: 'var(--accent)' }}
              >
                <Plus size={14} /> {t(lang, 'newWorkspace')}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Quick Search & Create */}
      <div className="space-y-2 px-3 py-2.5">
        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          className="flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors hover:bg-[var(--bg-hover)]"
          style={{
            backgroundColor: 'var(--bg-tertiary)',
            borderColor: 'var(--border)',
            color: 'var(--text-muted)',
          }}
        >
          <Search size={13} />
          <span className="flex-1 text-left truncate">{t(lang, 'searchPlaceholder')}</span>
        </button>

        <div className="relative flex gap-1.5">
          <button
            type="button"
            onClick={() => void createNote({ type: 'note' })}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            <Plus size={14} /> {t(lang, 'newNote')}
          </button>
          <button
            type="button"
            onClick={() => setNewDocMenuOpen((v) => !v)}
            title="Yeni Ofis Belgesi / Klasör"
            className="flex items-center justify-center rounded-lg border px-2 py-1.5 transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{
              borderColor: 'var(--border)',
              color: 'var(--text-secondary)',
            }}
          >
            <ChevronDown size={14} />
          </button>

          {newDocMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setNewDocMenuOpen(false)} />
              <div
                className="absolute right-0 top-9 z-40 w-56 rounded-xl border p-1.5 text-xs animate-scale-in"
                style={{
                  backgroundColor: 'var(--bg-secondary)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow)',
                  color: 'var(--text-primary)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    void createNote({ type: 'folder', title: t(lang, 'newFolder') });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <FolderPlus size={13} /> {t(lang, 'newFolder')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    void createNote({ type: 'word', title: t(lang, 'newWord') });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <FileType2 size={13} /> {t(lang, 'newWord')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    void createNote({ type: 'spreadsheet', title: t(lang, 'newExcel') });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <FileSpreadsheet size={13} /> {t(lang, 'newExcel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    void createNote({ type: 'presentation', title: t(lang, 'newPpt') });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Presentation size={13} /> {t(lang, 'newPpt')}
                </button>
                <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
                <button
                  type="button"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    void createNote({ type: 'canvas', title: t(lang, 'newCanvas') });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <PenTool size={13} /> {t(lang, 'newCanvas')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    void createNote({ type: 'code', title: t(lang, 'newCode') });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Code2 size={13} /> {t(lang, 'newCode')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewDocMenuOpen(false);
                    setTemplatesModalOpen(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <LayoutTemplate size={13} /> {t(lang, 'fromTemplate')}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Universal File Import Button */}
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{
            borderColor: 'var(--accent)',
            color: 'var(--accent)',
            backgroundColor: 'var(--accent-soft)',
          }}
        >
          <Upload size={13} />
          <span className="truncate">{t(lang, 'importFiles')}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_IMPORT_EXTENSIONS}
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void importFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-4">
        {/* Views & Tools Quick Links */}
        {layout.showSidebarViews && (
        <div className="space-y-0.5">
          {(
            [
              { id: 'search', label: t(lang, 'navSearch'), icon: <Search size={13} /> },
              { id: 'database', label: t(lang, 'navBoards'), icon: <Kanban size={13} /> },
              { id: 'graph', label: t(lang, 'navGraph'), icon: <Network size={13} /> },
              { id: 'tasks', label: t(lang, 'navTasks'), icon: <CheckSquare size={13} /> },
              { id: 'habits', label: t(lang, 'navHabits'), icon: <Flame size={13} /> },
              { id: 'flashcards', label: t(lang, 'navFlashcards'), icon: <Brain size={13} /> },
            ] as const
          ).map((item) => {
            const active = mainView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setMainView(item.id)}
                className="tree-item flex w-full items-center gap-2 rounded-lg px-2.5 text-left font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
        )}

        {/* Favorites */}
        {favoriteNotes.length > 0 && (
          <div>
            <div
              className="mb-1 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <Star size={11} /> {t(lang, 'favorites')}
            </div>
            <div className="space-y-0.5">
              {favoriteNotes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  data-note-id={n.id}
                  onClick={(e) => openNote(n.id, e.ctrlKey || e.metaKey)}
                  onKeyDown={(e) => {
                    if (e.key === 'Delete' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
                      e.preventDefault();
                      e.stopPropagation();
                      void requestDeleteNote(n.id);
                    }
                  }}
                  className="tree-item flex w-full items-center gap-2 rounded-lg px-2.5 text-left transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
                  style={{
                    backgroundColor: activeNoteId === n.id ? 'var(--bg-active)' : 'transparent',
                    color: activeNoteId === n.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <span className="text-sm">{n.icon || '📄'}</span>
                  <span className="flex-1 truncate font-medium">
                    {n.title || t(lang, 'untitled')}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Active Tag Filter */}
        {sidebarSection === 'tag' && activeTag && (
          <div>
            <div className="mb-1 flex items-center justify-between px-2">
              <span
                className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--accent)' }}
              >
                <Hash size={11} /> {activeTag}
              </span>
              <button
                type="button"
                onClick={() => setSidebarSection('all')}
                className="text-[11px] hover:underline"
                style={{ color: 'var(--text-muted)' }}
              >
                {t(lang, 'close')}
              </button>
            </div>
            <div className="space-y-0.5">
              {filteredByTag.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  data-note-id={n.id}
                  onClick={() => openNote(n.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Delete' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
                      e.preventDefault();
                      e.stopPropagation();
                      void requestDeleteNote(n.id);
                    }
                  }}
                  className="tree-item flex w-full items-center gap-2 rounded-lg px-2.5 text-left hover:bg-[var(--bg-hover)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>{n.icon || '📄'}</span>
                  <span className="truncate">{n.title || t(lang, 'untitled')}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Page Tree */}
        <div>
          <div
            className="mb-1 flex items-center justify-between px-2 text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="flex items-center gap-1.5">
              <FileText size={11} /> {t(lang, 'allNotes')}
            </span>
          </div>
          {rootNotes.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {t(lang, 'noNotesYet')}
            </div>
          ) : (
            <div className="space-y-0.5">
              {rootNotes.map((note) => (
                <PageTreeItem
                  key={note.id}
                  note={note}
                  allNotes={activeNotes}
                  depth={0}
                  activeNoteId={activeNoteId}
                />
              ))}
            </div>
          )}
        </div>

        {/* Tags */}
        {tagCounts.length > 0 && (
          <div>
            <div
              className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <Hash size={11} /> {t(lang, 'tags')}
            </div>
            <div className="flex flex-wrap gap-1 px-2">
              {tagCounts.map(([tag, count]) => {
                const selected = sidebarSection === 'tag' && activeTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setSidebarSection(selected ? 'all' : 'tag', selected ? null : tag)
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: selected ? 'var(--accent)' : 'var(--bg-tertiary)',
                      color: selected ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    #{tag}
                    <span className="opacity-65">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Footer */}
      <div
        className="border-t p-2 space-y-0.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() =>
            setSidebarSection(sidebarSection === 'trash' ? 'all' : 'trash')
          }
          className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{
            backgroundColor: sidebarSection === 'trash' ? 'var(--bg-active)' : undefined,
            color: sidebarSection === 'trash' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
        >
          <span className="flex items-center gap-2">
            <Trash2 size={14} /> {t(lang, 'trash')}
          </span>
          {trashedCount > 0 && (
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px]"
              style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}
            >
              {trashedCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setBackupModalOpen(true)}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ShieldCheck size={14} style={{ color: 'var(--success)' }} />
          <span className="flex-1 text-left">{t(lang, 'encryptedBackup')}</span>
        </button>

        <button
          type="button"
          onClick={() => setTutorialOpen(true)}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <BookOpen size={14} />
          <span className="flex-1 text-left">{t(lang, 'quickTutorial')}</span>
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Settings size={14} />
          <span className="flex-1 text-left">{t(lang, 'settings')}</span>
          <Sparkles size={12} style={{ color: 'var(--accent)' }} />
        </button>
      </div>
    </aside>
  );
};
