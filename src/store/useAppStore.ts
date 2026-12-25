import { create } from 'zustand';
import { db } from '../db/database';
import { DEFAULT_APPEARANCE } from '../themes/presets';
import { createBlankContentForType, importFilesIntoWorkspace } from '../utils/fileImporter';
import { BUILTIN_TEMPLATES, renderTemplateVariables } from '../utils/templates';
import type {
  AppearanceSettings,
  MainViewMode,
  NoteType,
  SidebarSection,
  TabItem,
} from '../types';

interface AppState {
  initialized: boolean;
  activeWorkspaceId: string;
  sidebarOpen: boolean;
  sidebarSection: SidebarSection;
  mainView: MainViewMode;
  activeTag: string | null;
  searchQuery: string;

  // Tabs & Split View
  tabs: TabItem[];
  activeTabId: string | null;
  splitNoteId: string | null;
  zenMode: boolean;

  // Modals
  commandPaletteOpen: boolean;
  settingsOpen: boolean;
  settingsTab: 'themes' | 'layout' | 'typography' | 'css' | 'shortcuts';
  workspaceModalOpen: boolean;
  tutorialOpen: boolean;
  backupModalOpen: boolean;
  templatesModalOpen: boolean;
  quickCaptureOpen: boolean;
  remindersModalOpen: boolean;
  aiModalOpen: boolean;
  shortcutsModalOpen: boolean;
  isRecordingShortcut: boolean;
  pendingDeleteNoteId: string | null;

  // Appearance
  appearance: AppearanceSettings;

  // Actions
  init: (
    workspaceId: string,
    initialNoteId: string,
    savedAppearance?: Partial<AppearanceSettings>,
    showTutorial?: boolean
  ) => void;
  setActiveWorkspace: (workspaceId: string) => Promise<void>;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setSidebarSection: (section: SidebarSection, tag?: string | null) => void;
  setMainView: (view: MainViewMode) => void;
  setSearchQuery: (q: string) => void;

  // Note & Tab actions
  openNote: (noteId: string, inNewTab?: boolean) => void;
  openInSplit: (noteId: string) => void;
  closeSplit: () => void;
  toggleSplitWithCurrent: () => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  nextTab: () => void;
  prevTab: () => void;
  setZenMode: (zen: boolean) => void;

  createNote: (opts?: { parentId?: string | null; type?: NoteType; title?: string }) => Promise<string>;
  openOrCreateDailyNote: () => Promise<string>;
  toggleFavoriteActiveNote: () => Promise<void>;
  togglePinActiveNote: () => Promise<void>;
  importFiles: (files: FileList | File[], parentId?: string | null) => Promise<void>;
  duplicateNote: (noteId: string) => Promise<string | null>;
  requestDeleteNote: (noteId: string) => Promise<void>;
  confirmDeleteNote: (dontAskAgain?: boolean) => Promise<void>;
  cancelDeleteNote: () => void;
  moveToTrash: (noteId: string) => Promise<void>;
  restoreFromTrash: (noteId: string) => Promise<void>;
  deleteForever: (noteId: string) => Promise<void>;
  emptyTrash: () => Promise<void>;

  // Modals
  setCommandPaletteOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean, tab?: 'themes' | 'layout' | 'typography' | 'css' | 'shortcuts') => void;
  setSettingsTab: (tab: 'themes' | 'layout' | 'typography' | 'css' | 'shortcuts') => void;
  setWorkspaceModalOpen: (open: boolean) => void;
  setTutorialOpen: (open: boolean) => void;
  setBackupModalOpen: (open: boolean) => void;
  setTemplatesModalOpen: (open: boolean) => void;
  setQuickCaptureOpen: (open: boolean) => void;
  setRemindersModalOpen: (open: boolean) => void;
  setAiModalOpen: (open: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  setIsRecordingShortcut: (recording: boolean) => void;

  // Appearance
  updateAppearance: (patch: Partial<AppearanceSettings>) => Promise<void>;
}

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  activeWorkspaceId: '',
  sidebarOpen: true,
  sidebarSection: 'all',
  mainView: 'editor',
  activeTag: null,
  searchQuery: '',

  tabs: [],
  activeTabId: null,
  splitNoteId: null,
  zenMode: false,

  commandPaletteOpen: false,
  settingsOpen: false,
  settingsTab: 'themes',
  workspaceModalOpen: false,
  tutorialOpen: false,
  backupModalOpen: false,
  templatesModalOpen: false,
  quickCaptureOpen: false,
  remindersModalOpen: false,
  aiModalOpen: false,
  shortcutsModalOpen: false,
  isRecordingShortcut: false,
  pendingDeleteNoteId: null,

  appearance: DEFAULT_APPEARANCE,

  init: (workspaceId, initialNoteId, savedAppearance, showTutorial = false) => {
    const firstTab: TabItem[] = initialNoteId
      ? [{ id: crypto.randomUUID(), noteId: initialNoteId }]
      : [];
    set({
      initialized: true,
      activeWorkspaceId: workspaceId,
      tabs: firstTab,
      activeTabId: firstTab[0]?.id ?? null,
      appearance: { ...DEFAULT_APPEARANCE, ...(savedAppearance ?? {}) },
      tutorialOpen: showTutorial,
    });
  },

  setActiveWorkspace: async (workspaceId) => {
    const firstNote = await db.notes
      .where('workspaceId')
      .equals(workspaceId)
      .filter((n) => !n.deletedAt)
      .first();
    const tabs: TabItem[] = firstNote ? [{ id: crypto.randomUUID(), noteId: firstNote.id }] : [];
    set({
      activeWorkspaceId: workspaceId,
      sidebarSection: 'all',
      activeTag: null,
      tabs,
      activeTabId: tabs[0]?.id ?? null,
      splitNoteId: null,
    });
    await db.settings.put({ key: 'lastWorkspaceId', value: workspaceId });
  },

  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarSection: (section, tag = null) =>
    set({
      sidebarSection: section,
      activeTag: section === 'tag' ? tag : null,
      mainView: section === 'trash' ? 'trash' : 'editor',
    }),
  setMainView: (view) =>
    set({
      mainView: view,
      sidebarSection: view === 'trash' ? 'trash' : 'all',
    }),
  setSearchQuery: (q) => set({ searchQuery: q }),

  openNote: (noteId, inNewTab = false) => {
    const { tabs, activeTabId, sidebarSection } = get();
    const existing = tabs.find((t) => t.noteId === noteId);
    if (existing) {
      set({
        activeTabId: existing.id,
        mainView: 'editor',
        sidebarSection: sidebarSection === 'trash' ? 'all' : sidebarSection,
      });
      return;
    }

    if (!inNewTab && activeTabId && tabs.length > 0) {
      const updated = tabs.map((t) => (t.id === activeTabId ? { ...t, noteId } : t));
      set({
        tabs: updated,
        mainView: 'editor',
        sidebarSection: sidebarSection === 'trash' ? 'all' : sidebarSection,
      });
      return;
    }

    const newTab: TabItem = { id: crypto.randomUUID(), noteId };
    set({
      tabs: [...tabs, newTab],
      activeTabId: newTab.id,
      mainView: 'editor',
      sidebarSection: sidebarSection === 'trash' ? 'all' : sidebarSection,
    });
  },

  openInSplit: (noteId) => set({ splitNoteId: noteId }),
  closeSplit: () => set({ splitNoteId: null }),
  toggleSplitWithCurrent: () => {
    const { splitNoteId, tabs, activeTabId } = get();
    if (splitNoteId) {
      set({ splitNoteId: null });
      return;
    }
    const activeTab = tabs.find((t) => t.id === activeTabId);
    const otherTab = tabs.find((t) => t.id !== activeTabId);
    const targetNoteId = otherTab?.noteId ?? activeTab?.noteId ?? null;
    set({ splitNoteId: targetNoteId });
  },

  closeTab: (tabId) => {
    const { tabs, activeTabId } = get();
    const idx = tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const nextTabs = tabs.filter((t) => t.id !== tabId);
    let nextActive = activeTabId;
    if (activeTabId === tabId) {
      nextActive = nextTabs[Math.max(0, idx - 1)]?.id ?? null;
    }
    set({ tabs: nextTabs, activeTabId: nextActive });
  },

  setActiveTab: (tabId) => set({ activeTabId: tabId }),
  nextTab: () => {
    const { tabs, activeTabId } = get();
    if (tabs.length < 2) return;
    const idx = tabs.findIndex((t) => t.id === activeTabId);
    const next = tabs[(idx + 1 + tabs.length) % tabs.length];
    if (next) set({ activeTabId: next.id, mainView: 'editor' });
  },
  prevTab: () => {
    const { tabs, activeTabId } = get();
    if (tabs.length < 2) return;
    const idx = tabs.findIndex((t) => t.id === activeTabId);
    const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
    if (prev) set({ activeTabId: prev.id, mainView: 'editor' });
  },
  setZenMode: (zen) => set({ zenMode: zen, sidebarOpen: zen ? false : true }),

  createNote: async (opts = {}) => {
    const { activeWorkspaceId, openNote } = get();
    const now = Date.now();
    const id = crypto.randomUUID();
    const type: NoteType = opts.type ?? 'note';
    const siblings = await db.notes
      .where('workspaceId')
      .equals(activeWorkspaceId)
      .filter((n) => n.parentId === (opts.parentId ?? null) && !n.deletedAt)
      .count();

    const preset = createBlankContentForType(type);

    await db.notes.add({
      id,
      workspaceId: activeWorkspaceId,
      parentId: opts.parentId ?? null,
      type,
      title: opts.title ?? '',
      icon: preset.icon,
      cover: null,
      content: preset.content,
      plainText: '',
      tags: preset.tags,
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: siblings,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    openNote(id, true);
    return id;
  },

  openOrCreateDailyNote: async () => {
    const { activeWorkspaceId, openNote, setMainView } = get();
    const today = new Date().toISOString().slice(0, 10);
    const title = `Günlük — ${today}`;
    const existing = await db.notes
      .where('workspaceId')
      .equals(activeWorkspaceId)
      .filter((n) => !n.deletedAt && n.title === title)
      .first();
    if (existing) {
      openNote(existing.id);
      setMainView('editor');
      return existing.id;
    }
    const dailyTpl = BUILTIN_TEMPLATES[0];
    const html = renderTemplateVariables(dailyTpl.content);
    const now = Date.now();
    const id = crypto.randomUUID();
    await db.notes.add({
      id,
      workspaceId: activeWorkspaceId,
      parentId: null,
      type: 'note',
      title,
      icon: '☀️',
      cover: null,
      content: html,
      plainText: html.replace(/<[^>]+>/g, ' '),
      tags: ['günlük'],
      dueDate: today,
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    openNote(id, true);
    setMainView('editor');
    return id;
  },

  toggleFavoriteActiveNote: async () => {
    const { tabs, activeTabId } = get();
    const noteId = tabs.find((t) => t.id === activeTabId)?.noteId;
    if (!noteId) return;
    const note = await db.notes.get(noteId);
    if (!note) return;
    await db.notes.update(noteId, { isFavorite: !note.isFavorite, updatedAt: Date.now() });
  },

  togglePinActiveNote: async () => {
    const { tabs, activeTabId } = get();
    const noteId = tabs.find((t) => t.id === activeTabId)?.noteId;
    if (!noteId) return;
    const note = await db.notes.get(noteId);
    if (!note) return;
    await db.notes.update(noteId, { isPinned: !note.isPinned, updatedAt: Date.now() });
  },

  importFiles: async (files, parentId = null) => {
    const { activeWorkspaceId, openNote } = get();
    const ids = await importFilesIntoWorkspace(files, activeWorkspaceId, parentId);
    for (const id of ids) {
      openNote(id, true);
    }
  },

  duplicateNote: async (noteId) => {
    const src = await db.notes.get(noteId);
    if (!src) return null;
    const now = Date.now();
    const id = crypto.randomUUID();
    await db.notes.add({
      ...src,
      id,
      title: `${src.title || 'Untitled'} (Copy)`,
      isPinned: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    get().openNote(id, true);
    return id;
  },

  requestDeleteNote: async (noteId) => {
    const confirmEnabled = get().appearance.confirmBeforeDelete !== false;
    if (confirmEnabled) {
      set({ pendingDeleteNoteId: noteId });
    } else {
      await get().moveToTrash(noteId);
    }
  },

  confirmDeleteNote: async (dontAskAgain = false) => {
    const noteId = get().pendingDeleteNoteId;
    set({ pendingDeleteNoteId: null });
    if (dontAskAgain) {
      await get().updateAppearance({ confirmBeforeDelete: false });
    }
    if (noteId) {
      await get().moveToTrash(noteId);
    }
  },

  cancelDeleteNote: () => set({ pendingDeleteNoteId: null }),

  moveToTrash: async (noteId) => {
    const now = Date.now();
    // Soft delete note and all descendants
    const allInWs = await db.notes
      .where('workspaceId')
      .equals(get().activeWorkspaceId)
      .toArray();
    const toDelete = new Set<string>([noteId]);
    let added = true;
    while (added) {
      added = false;
      for (const n of allInWs) {
        if (n.parentId && toDelete.has(n.parentId) && !toDelete.has(n.id)) {
          toDelete.add(n.id);
          added = true;
        }
      }
    }
    await db.transaction('rw', db.notes, async () => {
      for (const id of toDelete) {
        await db.notes.update(id, { deletedAt: now, updatedAt: now });
      }
    });

    // Clean up open tabs & split view
    const { tabs, activeTabId, splitNoteId } = get();
    const remainingTabs = tabs.filter((t) => !toDelete.has(t.noteId));
    const nextActive =
      remainingTabs.find((t) => t.id === activeTabId)?.id ?? remainingTabs[0]?.id ?? null;
    set({
      tabs: remainingTabs,
      activeTabId: nextActive,
      splitNoteId: splitNoteId && toDelete.has(splitNoteId) ? null : splitNoteId,
    });
  },

  restoreFromTrash: async (noteId) => {
    const note = await db.notes.get(noteId);
    if (!note) return;
    // If parent is deleted, detach to root
    let parentId = note.parentId;
    if (parentId) {
      const parent = await db.notes.get(parentId);
      if (!parent || parent.deletedAt) parentId = null;
    }
    await db.notes.update(noteId, {
      deletedAt: null,
      parentId,
      updatedAt: Date.now(),
    });
  },

  deleteForever: async (noteId) => {
    const note = await db.notes.get(noteId);
    if (note?.fileId) {
      await db.files.delete(note.fileId);
    }
    await db.notes.delete(noteId);
    await db.snapshots.where('noteId').equals(noteId).delete();
  },

  emptyTrash: async () => {
    const trashed = await db.notes
      .where('workspaceId')
      .equals(get().activeWorkspaceId)
      .filter((n) => n.deletedAt !== null)
      .toArray();
    const ids = trashed.map((n) => n.id);
    await db.notes.bulkDelete(ids);
  },

  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setSettingsOpen: (open, tab) =>
    set((s) => ({
      settingsOpen: open,
      settingsTab: tab ?? (open ? s.settingsTab : 'themes'),
      isRecordingShortcut: open ? s.isRecordingShortcut : false,
    })),
  setSettingsTab: (tab) => set({ settingsTab: tab, isRecordingShortcut: false }),
  setWorkspaceModalOpen: (open) => set({ workspaceModalOpen: open }),
  setTutorialOpen: (open) => set({ tutorialOpen: open }),
  setBackupModalOpen: (open) => set({ backupModalOpen: open }),
  setTemplatesModalOpen: (open) => set({ templatesModalOpen: open }),
  setQuickCaptureOpen: (open) => set({ quickCaptureOpen: open }),
  setRemindersModalOpen: (open) => set({ remindersModalOpen: open }),
  setAiModalOpen: (open) => set({ aiModalOpen: open }),
  setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),
  setIsRecordingShortcut: (recording) => set({ isRecordingShortcut: recording }),

  updateAppearance: async (patch) => {
    const next = { ...get().appearance, ...patch };
    set({ appearance: next });
    await db.settings.put({ key: 'appearance', value: next });
  },
}));
