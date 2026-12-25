import React from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  X,
  Plus,
  Columns2,
  Maximize2,
  Minimize2,
  PanelLeftOpen,
  Palette,
  Command,
  Zap,
  ShieldCheck,
  Bell,
  Sparkles,
  Keyboard,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';
import { DEFAULT_LAYOUT } from '../../themes/presets';
import { formatShortcutLabel, resolveShortcuts } from '../../utils/shortcuts';
import { PomodoroWidget } from './PomodoroWidget';

export const TabBar: React.FC = () => {
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const closeTab = useAppStore((s) => s.closeTab);
  const createNote = useAppStore((s) => s.createNote);
  const splitNoteId = useAppStore((s) => s.splitNoteId);
  const toggleSplitWithCurrent = useAppStore((s) => s.toggleSplitWithCurrent);
  const zenMode = useAppStore((s) => s.zenMode);
  const setZenMode = useAppStore((s) => s.setZenMode);
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setQuickCaptureOpen = useAppStore((s) => s.setQuickCaptureOpen);
  const setBackupModalOpen = useAppStore((s) => s.setBackupModalOpen);
  const setRemindersModalOpen = useAppStore((s) => s.setRemindersModalOpen);
  const setAiModalOpen = useAppStore((s) => s.setAiModalOpen);
  const setShortcutsModalOpen = useAppStore((s) => s.setShortcutsModalOpen);
  const setMainView = useAppStore((s) => s.setMainView);
  const appearance = useAppStore((s) => s.appearance);
  const lang = appearance.language;
  const layout = { ...DEFAULT_LAYOUT, ...(appearance.layout ?? {}) };
  const sc = resolveShortcuts(appearance.shortcuts);
  const hint = (combo: string) => (combo ? ` (${formatShortcutLabel(combo)})` : '');

  const noteIds = tabs.map((tab) => tab.noteId);
  const tabNotes =
    useLiveQuery(
      () => (noteIds.length > 0 ? db.notes.where('id').anyOf(noteIds).toArray() : []),
      [noteIds.join(',')]
    ) ?? [];

  const noteMap = new Map(tabNotes.map((n) => [n.id, n]));

  return (
    <header
      className="flex h-11 shrink-0 items-center justify-between gap-2 border-b px-2 select-none"
      style={{
        backgroundColor: 'var(--bg-secondary)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex flex-1 items-center gap-1 overflow-x-auto min-w-0">
        {!sidebarOpen && !zenMode && (
          <button
            type="button"
            onClick={toggleSidebar}
            title={t(lang, 'toggleSidebar')}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <PanelLeftOpen size={15} />
          </button>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const note = noteMap.get(tab.noteId);
            const isActive = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setMainView('editor');
                }}
                className="group flex h-8 max-w-48 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium cursor-pointer transition-colors shrink-0"
                style={{
                  backgroundColor: isActive ? 'var(--bg-primary)' : 'transparent',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                  border: isActive ? '1px solid var(--border)' : '1px solid transparent',
                }}
              >
                <span className="text-xs leading-none">{note?.icon || '📄'}</span>
                <span className="truncate">{note?.title || t(lang, 'untitled')}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.id);
                  }}
                  className="ml-0.5 flex h-4 w-4 items-center justify-center rounded opacity-0 group-hover:opacity-100 hover:bg-[var(--bg-hover)]"
                >
                  <X size={11} />
                </button>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => void createNote({ type: 'note' })}
            title={`${t(lang, 'newNote')}${hint(sc.newNote)}`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      {/* Right Toolbar */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setAiModalOpen(true)}
          title={`AI Asistanı (Gemini / OpenAI)${hint(sc.openAiAssistant)}`}
          className="flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <Sparkles size={13} />
          <span className="hidden md:inline">AI</span>
        </button>

        {layout.showPomodoro && <PomodoroWidget />}

        {layout.showReminders && (
          <button
            type="button"
            onClick={() => setRemindersModalOpen(true)}
            title={`${t(lang, 'showReminders')}${hint(sc.openReminders)}`}
            className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Bell size={14} />
          </button>
        )}

        {layout.showQuickCapture && (
          <button
            type="button"
            onClick={() => setQuickCaptureOpen(true)}
            title={`${t(lang, 'showQuickCapture')}${hint(sc.quickCapture)}`}
            className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--warning)' }}
          >
            <Zap size={14} />
          </button>
        )}

        <button
          type="button"
          onClick={() => setBackupModalOpen(true)}
          title={`${t(lang, 'encryptedBackup')}${hint(sc.openBackup)}`}
          className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: 'var(--success)' }}
        >
          <ShieldCheck size={15} />
        </button>

        <button
          type="button"
          onClick={() => setShortcutsModalOpen(true)}
          title={`${t(lang, 'shortcutsTab')}${hint(sc.openShortcutsHelp)}`}
          className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Keyboard size={15} />
        </button>

        <button
          type="button"
          onClick={() => setCommandPaletteOpen(true)}
          title={`${t(lang, 'commandPalette')}${hint(sc.commandPalette)}`}
          className="flex h-7 items-center gap-1 rounded-lg px-2 text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Command size={13} />
          {sc.commandPalette && (
            <span className="hidden sm:inline">{formatShortcutLabel(sc.commandPalette)}</span>
          )}
        </button>

        <button
          type="button"
          onClick={toggleSplitWithCurrent}
          title={`${splitNoteId ? t(lang, 'closeSplit') : t(lang, 'splitView')}${hint(sc.toggleSplitView)}`}
          className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer"
          style={{
            backgroundColor: splitNoteId ? 'var(--accent-soft)' : 'transparent',
            color: splitNoteId ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          <Columns2 size={15} />
        </button>

        <button
          type="button"
          onClick={() => setZenMode(!zenMode)}
          title={`${zenMode ? t(lang, 'exitZen') : t(lang, 'zenMode')}${hint(sc.toggleZenMode)}`}
          className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer"
          style={{
            backgroundColor: zenMode ? 'var(--accent-soft)' : 'transparent',
            color: zenMode ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          {zenMode ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          title={t(lang, 'themeStudio')}
          className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
          style={{ color: 'var(--accent)' }}
        >
          <Palette size={15} />
        </button>
      </div>
    </header>
  );
};
