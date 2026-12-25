import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Upload } from 'lucide-react';
import { db, seedInitialDataIfEmpty } from './db/database';
import { useAppStore } from './store/useAppStore';
import { applyAppearanceToDocument, DEFAULT_LAYOUT } from './themes/presets';
import type { AppearanceSettings } from './types';
import { Sidebar } from './components/Sidebar/Sidebar';
import { TabBar } from './components/Workspace/TabBar';
import { NotePane } from './components/Workspace/NotePane';
import { EmptyState } from './components/Workspace/EmptyState';
import { TrashView } from './components/Workspace/TrashView';
import { CommandPalette } from './components/Modals/CommandPalette';
import { SettingsModal } from './components/Modals/SettingsModal';
import { WorkspaceModal } from './components/Modals/WorkspaceModal';
import { TutorialModal } from './components/Modals/TutorialModal';
import { SecurityBackupModal } from './components/Modals/SecurityBackupModal';
import { TemplatesModal } from './components/Modals/TemplatesModal';
import { QuickCaptureModal } from './components/Modals/QuickCaptureModal';
import { RemindersModal } from './components/Modals/RemindersModal';
import { AiAssistantModal } from './components/Modals/AiAssistantModal';
import { ShortcutsModal } from './components/Modals/ShortcutsModal';
import { DeleteConfirmModal } from './components/Modals/DeleteConfirmModal';
import { GraphView } from './components/Views/GraphView';
import { DatabaseViews } from './components/Views/DatabaseViews';
import { TasksView } from './components/Views/TasksView';
import { HabitsView } from './components/Views/HabitsView';
import { FlashcardsView } from './components/Views/FlashcardsView';
import { SearchView } from './components/Views/SearchView';
import {
  eventToShortcutCombo,
  isEditableTarget,
  resolveShortcuts,
  SHORTCUT_DEFINITIONS,
  type ShortcutActionId,
} from './utils/shortcuts';

export const App: React.FC = () => {
  const initialized = useAppStore((s) => s.initialized);
  const init = useAppStore((s) => s.init);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const mainView = useAppStore((s) => s.mainView);
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const splitNoteId = useAppStore((s) => s.splitNoteId);
  const closeSplit = useAppStore((s) => s.closeSplit);
  const zenMode = useAppStore((s) => s.zenMode);
  const appearance = useAppStore((s) => s.appearance);
  const importFiles = useAppStore((s) => s.importFiles);
  const [draggingFiles, setDraggingFiles] = useState(false);
  const [activeReminderToast, setActiveReminderToast] = useState<string | null>(null);
  const [shortcutToast, setShortcutToast] = useState<string | null>(null);

  const customThemes = useLiveQuery(() => db.customThemes.toArray(), []) ?? [];

  // Bootstrap IndexedDB & saved settings
  useEffect(() => {
    let active = true;
    (async () => {
      const { workspaceId, welcomeNoteId } = await seedInitialDataIfEmpty();
      const savedAppearanceRow = await db.settings.get('appearance');
      const lastWsRow = await db.settings.get('lastWorkspaceId');
      const tutorialDismissedRow = await db.settings.get('tutorialDismissed');

      let targetWs = workspaceId;
      let targetNote = welcomeNoteId;

      if (typeof lastWsRow?.value === 'string') {
        const ws = await db.workspaces.get(lastWsRow.value);
        if (ws && !ws.deletedAt) {
          targetWs = ws.id;
          const first = await db.notes
            .where('workspaceId')
            .equals(ws.id)
            .filter((n) => !n.deletedAt)
            .first();
          targetNote = first?.id ?? '';
        }
      }

      if (active) {
        const showTutorial = tutorialDismissedRow?.value !== true;
        init(
          targetWs,
          targetNote,
          savedAppearanceRow?.value as Partial<AppearanceSettings> | undefined,
          showTutorial
        );
      }
    })();
    return () => {
      active = false;
    };
  }, [init]);

  // Apply theme & appearance CSS variables
  useEffect(() => {
    applyAppearanceToDocument(appearance, customThemes);

    if (appearance.themeId === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => applyAppearanceToDocument(appearance, customThemes);
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [appearance, customThemes]);

  // Background Reminder Notification Checker
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const now = Date.now();
      const due = await db.reminders
        .filter((r) => !r.fired && r.remindAt <= now)
        .toArray();
      for (const r of due) {
        await db.reminders.update(r.id, { fired: true });
        setActiveReminderToast(r.title);
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('OmniNote Hatırlatıcı 🔔', { body: r.title });
        }
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, []);

  // Global keyboard shortcuts (32 customizable shortcuts via Settings)
  useEffect(() => {
    let toastTimer: number | undefined;
    const flashToast = (msg: string) => {
      setShortcutToast(msg);
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => setShortcutToast(null), 1600);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const st = useAppStore.getState();
      // Pause global shortcut execution while the user is recording a keybinding in Settings
      if (st.isRecordingShortcut) return;

      // Press Delete (no modifiers) outside editable fields/modals to delete the focused or active note
      if (
        e.key === 'Delete' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !isEditableTarget(e.target) &&
        !st.commandPaletteOpen &&
        !st.settingsOpen &&
        !st.workspaceModalOpen &&
        !st.tutorialOpen &&
        !st.backupModalOpen &&
        !st.templatesModalOpen &&
        !st.quickCaptureOpen &&
        !st.remindersModalOpen &&
        !st.aiModalOpen &&
        !st.shortcutsModalOpen &&
        !st.pendingDeleteNoteId
      ) {
        const focusedNoteEl =
          e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-note-id]') : null;
        const targetNoteId =
          focusedNoteEl?.dataset.noteId ||
          (st.mainView === 'editor'
            ? st.tabs.find((t) => t.id === st.activeTabId)?.noteId
            : undefined);
        if (targetNoteId) {
          e.preventDefault();
          e.stopPropagation();
          void st.requestDeleteNote(targetNoteId);
          return;
        }
      }

      const pressed = eventToShortcutCombo(e);
      if (!pressed) return;

      // Never hijack plain typing inside inputs/editors unless Mod, Alt, or F1-F12 is held
      const hasModifier = e.ctrlKey || e.metaKey || e.altKey || /^F([1-9]|1[0-2])$/.test(e.key);
      if (!hasModifier && isEditableTarget(e.target)) return;

      const activeMap = resolveShortcuts(st.appearance.shortcuts);
      let matched: ShortcutActionId | null = null;
      for (const def of SHORTCUT_DEFINITIONS) {
        if (activeMap[def.id] && activeMap[def.id] === pressed) {
          matched = def.id;
          break;
        }
      }
      if (!matched) return;

      e.preventDefault();
      e.stopPropagation();

      const lang = st.appearance.language;
      const activeTab = st.tabs.find((t) => t.id === st.activeTabId);

      switch (matched) {
        case 'commandPalette':
          st.setCommandPaletteOpen(!st.commandPaletteOpen);
          break;
        case 'fullSearch':
          st.setMainView('search');
          break;
        case 'quickCapture':
          st.setQuickCaptureOpen(!st.quickCaptureOpen);
          break;
        case 'openAiAssistant':
          st.setAiModalOpen(!st.aiModalOpen);
          break;
        case 'openTemplates':
          st.setTemplatesModalOpen(!st.templatesModalOpen);
          break;
        case 'openReminders':
          st.setRemindersModalOpen(!st.remindersModalOpen);
          break;
        case 'openBackup':
          st.setBackupModalOpen(!st.backupModalOpen);
          break;
        case 'openSettings':
          st.setSettingsOpen(!st.settingsOpen);
          break;
        case 'openShortcutsHelp':
          st.setShortcutsModalOpen(!st.shortcutsModalOpen);
          break;
        case 'newNote':
          void st.createNote({ type: 'note' });
          break;
        case 'newDailyNote':
          void st.openOrCreateDailyNote();
          break;
        case 'newCanvas':
          void st.createNote({
            type: 'canvas',
            title: lang === 'tr' ? 'Yeni Çizim' : lang === 'de' ? 'Neue Zeichnung' : 'New Canvas',
          });
          break;
        case 'newFolder':
          void st.createNote({
            type: 'folder',
            title: lang === 'tr' ? 'Yeni Klasör' : lang === 'de' ? 'Neuer Ordner' : 'New Folder',
          });
          break;
        case 'duplicateNote':
          if (activeTab?.noteId) {
            void st.duplicateNote(activeTab.noteId);
            flashToast(lang === 'tr' ? '📄 Not çoğaltıldı' : lang === 'de' ? '📄 Notiz dupliziert' : '📄 Note duplicated');
          }
          break;
        case 'toggleFavorite':
          if (activeTab?.noteId) {
            void st.toggleFavoriteActiveNote();
            flashToast(lang === 'tr' ? '⭐ Favori durumu güncellendi' : lang === 'de' ? '⭐ Favorit umgeschaltet' : '⭐ Toggled favorite');
          }
          break;
        case 'togglePin':
          if (activeTab?.noteId) {
            void st.togglePinActiveNote();
            flashToast(lang === 'tr' ? '📌 Sabitleme güncellendi' : lang === 'de' ? '📌 Anpinnen umgeschaltet' : '📌 Toggled pin');
          }
          break;
        case 'toggleSidebar':
          st.toggleSidebar();
          break;
        case 'toggleSplitView':
          st.toggleSplitWithCurrent();
          break;
        case 'toggleZenMode':
          st.setZenMode(!st.zenMode);
          break;
        case 'fontSizeUp': {
          const nextSize = Math.min(24, st.appearance.fontSize + 1);
          void st.updateAppearance({ fontSize: nextSize });
          flashToast(`Aa ${nextSize}px`);
          break;
        }
        case 'fontSizeDown': {
          const nextSize = Math.max(12, st.appearance.fontSize - 1);
          void st.updateAppearance({ fontSize: nextSize });
          flashToast(`Aa ${nextSize}px`);
          break;
        }
        case 'nextTab':
          st.nextTab();
          break;
        case 'prevTab':
          st.prevTab();
          break;
        case 'closeTab':
          if (st.activeTabId) st.closeTab(st.activeTabId);
          break;
        case 'viewEditor':
          st.setMainView('editor');
          break;
        case 'viewGraph':
          st.setMainView('graph');
          break;
        case 'viewDatabase':
          st.setMainView('database');
          break;
        case 'viewTasks':
          st.setMainView('tasks');
          break;
        case 'viewHabits':
          st.setMainView('habits');
          break;
        case 'viewFlashcards':
          st.setMainView('flashcards');
          break;
        case 'viewSearch':
          st.setMainView('search');
          break;
        case 'viewTrash':
          st.setMainView('trash');
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (toastTimer) window.clearTimeout(toastTimer);
    };
  }, []);

  const activeNoteId = tabs.find((tab) => tab.id === activeTabId)?.noteId ?? null;

  if (!initialized) {
    return (
      <div
        className="flex h-full items-center justify-center text-sm"
        style={{ backgroundColor: 'var(--bg-primary)', color: 'var(--text-muted)' }}
      >
        OmniNote...
      </div>
    );
  }

  const layout = { ...DEFAULT_LAYOUT, ...(appearance.layout ?? {}) };

  return (
    <div
      className="relative flex h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDraggingFiles(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingFiles(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingFiles(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          void importFiles(e.dataTransfer.files);
        }
      }}
    >
      {sidebarOpen && !zenMode && layout.sidebarPosition === 'left' && <Sidebar />}

      <main className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <TabBar />

        <div className="flex flex-1 min-h-0 overflow-hidden">
          {mainView === 'trash' ? (
            <TrashView />
          ) : mainView === 'search' ? (
            <SearchView />
          ) : mainView === 'graph' ? (
            <GraphView />
          ) : mainView === 'database' ? (
            <DatabaseViews />
          ) : mainView === 'tasks' ? (
            <TasksView />
          ) : mainView === 'habits' ? (
            <HabitsView />
          ) : mainView === 'flashcards' ? (
            <FlashcardsView />
          ) : activeNoteId ? (
            <NotePane noteId={activeNoteId} />
          ) : (
            <EmptyState />
          )}

          {splitNoteId && mainView === 'editor' && (
            <div
              className="flex flex-1 min-w-0 border-l"
              style={{ borderColor: 'var(--border)' }}
            >
              <NotePane noteId={splitNoteId} isSplitPane onCloseSplit={closeSplit} />
            </div>
          )}
        </div>
      </main>

      {sidebarOpen && !zenMode && layout.sidebarPosition === 'right' && <Sidebar />}

      {draggingFiles && (
        <div
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs"
        >
          <div
            className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed px-12 py-10 text-center"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--accent)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <Upload size={36} style={{ color: 'var(--accent)' }} />
            <div className="text-lg font-bold">Dosyaları Buraya Bırak</div>
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              PDF, Word (.doc/.docx/.odt/.rtf), Excel (.xls/.xlsx/.ods/.csv), PowerPoint (.ppt/.pptx/.odp), Fotoğraf, Video, .txt, .md
            </div>
          </div>
        </div>
      )}

      {activeReminderToast && (
        <div
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-2xl animate-scale-in"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--accent)',
            color: 'var(--text-primary)',
          }}
        >
          <span>🔔 Hatırlatıcı: {activeReminderToast}</span>
          <button
            type="button"
            onClick={() => setActiveReminderToast(null)}
            className="rounded-lg px-2 py-0.5 cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            Tamam
          </button>
        </div>
      )}

      {shortcutToast && (
        <div
          className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-xl animate-scale-in"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--accent)',
            color: 'var(--text-primary)',
          }}
        >
          {shortcutToast}
        </div>
      )}

      <CommandPalette />
      <SettingsModal />
      <WorkspaceModal />
      <TutorialModal />
      <SecurityBackupModal />
      <TemplatesModal />
      <QuickCaptureModal />
      <RemindersModal />
      <AiAssistantModal />
      <ShortcutsModal />
      <DeleteConfirmModal />
    </div>
  );
};

export default App;
