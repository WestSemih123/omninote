import React, { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  X,
  Check,
  Monitor,
  Sun,
  Moon,
  Download,
  Upload,
  Trash2,
  Palette,
  Type,
  Code2,
  Globe,
  Keyboard,
  Layout,
  RotateCcw,
  Search,
  AlertTriangle,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { ACCENT_SWATCHES, BUILTIN_THEMES, DEFAULT_LAYOUT, resolveTheme } from '../../themes/presets';
import { t } from '../../i18n/translations';
import {
  DEFAULT_SHORTCUTS,
  eventToShortcutCombo,
  findShortcutConflict,
  formatShortcutLabel,
  formatShortcutParts,
  isValidGlobalCombo,
  resolveShortcuts,
  SHORTCUT_CATEGORY_LABELS,
  SHORTCUT_DEFINITIONS,
  type ShortcutActionId,
  type ShortcutCategoryId,
} from '../../utils/shortcuts';
import type {
  CornerRadiusStyle,
  FontFamily,
  Language,
  PageWidth,
  SidebarPosition,
  ThemePreset,
  UiDensity,
} from '../../types';

export const SettingsModal: React.FC = () => {
  const open = useAppStore((s) => s.settingsOpen);
  const setOpen = useAppStore((s) => s.setSettingsOpen);
  const activeTab = useAppStore((s) => s.settingsTab);
  const setActiveTab = useAppStore((s) => s.setSettingsTab);
  const setIsRecordingShortcut = useAppStore((s) => s.setIsRecordingShortcut);
  const appearance = useAppStore((s) => s.appearance);
  const updateAppearance = useAppStore((s) => s.updateAppearance);
  const lang = appearance.language;

  const customThemes = useLiveQuery(() => db.customThemes.toArray(), []) ?? [];
  const [customThemeName, setCustomThemeName] = useState('');
  const [shortcutSearch, setShortcutSearch] = useState('');
  const [shortcutCategory, setShortcutCategory] = useState<ShortcutCategoryId | 'all'>('all');
  const [recordingId, setRecordingId] = useState<ShortcutActionId | null>(null);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    targetId: ShortcutActionId;
    conflictId: ShortcutActionId;
    combo: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopRecording = () => {
    setRecordingId(null);
    setRecordError(null);
    setIsRecordingShortcut(false);
  };

  useEffect(() => {
    if (!open) {
      setRecordingId(null);
      setRecordError(null);
      setPendingConflict(null);
      setIsRecordingShortcut(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (recordingId) return;
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, recordingId, setOpen, setIsRecordingShortcut]);

  // Live key-combination recorder while recordingId is active
  useEffect(() => {
    if (!open || !recordingId) return;
    setIsRecordingShortcut(true);

    const onCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        stopRecording();
        return;
      }

      // Backspace/Delete alone clears/disables the shortcut
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        const resolved = resolveShortcuts(appearance.shortcuts);
        void updateAppearance({ shortcuts: { ...resolved, [recordingId]: '' } });
        setPendingConflict(null);
        stopRecording();
        return;
      }

      const combo = eventToShortcutCombo(e);
      if (!combo) return; // only modifier held so far

      if (!isValidGlobalCombo(combo)) {
        setRecordError(
          lang === 'tr'
            ? 'Ctrl, Alt veya F1–F12 içeren bir tuş kombinasyonu seç (ör. Alt+G veya Ctrl+Shift+M).'
            : lang === 'de'
              ? 'Bitte kombiniere mit Strg, Alt oder nutze F1–F12 (z. B. Alt+G).'
              : 'Use a combo with Ctrl, Alt, or F1–F12 (e.g. Alt+G or Ctrl+Shift+M).'
        );
        return;
      }

      const resolved = resolveShortcuts(appearance.shortcuts);
      const conflictId = findShortcutConflict(resolved, recordingId, combo);
      if (conflictId) {
        setPendingConflict({ targetId: recordingId, conflictId, combo });
        stopRecording();
        return;
      }

      void updateAppearance({ shortcuts: { ...resolved, [recordingId]: combo } });
      setPendingConflict(null);
      stopRecording();
    };

    window.addEventListener('keydown', onCapture, true);
    return () => {
      window.removeEventListener('keydown', onCapture, true);
    };
  }, [open, recordingId, appearance.shortcuts, lang, updateAppearance, setIsRecordingShortcut]);

  if (!open) return null;

  const lightThemes = BUILTIN_THEMES.filter((th) => th.mode === 'light');
  const darkThemes = BUILTIN_THEMES.filter((th) => th.mode === 'dark');

  const handleSaveCustomTheme = async () => {
    const clean = customThemeName.trim();
    if (!clean) return;
    const base = resolveTheme(appearance.themeId, customThemes);
    const id = `custom-${crypto.randomUUID().slice(0, 8)}`;
    const newTheme: ThemePreset = {
      id,
      name: clean,
      mode: base.mode,
      isCustom: true,
      colors: {
        ...base.colors,
        accent: appearance.accentOverride || base.colors.accent,
      },
    };
    await db.customThemes.add(newTheme);
    setCustomThemeName('');
    await updateAppearance({ themeId: id, accentOverride: null });
  };

  const handleExportTheme = () => {
    const current = resolveTheme(appearance.themeId, customThemes);
    const payload: ThemePreset = {
      ...current,
      colors: {
        ...current.colors,
        accent: appearance.accentOverride || current.colors.accent,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `omninote-theme-${current.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTheme = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ThemePreset;
      if (parsed && parsed.name && parsed.colors?.bgPrimary) {
        const imported: ThemePreset = {
          ...parsed,
          id: `custom-${crypto.randomUUID().slice(0, 8)}`,
          isCustom: true,
        };
        await db.customThemes.add(imported);
        await updateAppearance({ themeId: imported.id, accentOverride: null });
      }
    } catch {
      // Ignore malformed theme JSON
    }
    e.target.value = '';
  };

  const renderThemeCard = (theme: ThemePreset) => {
    const selected = appearance.themeId === theme.id;
    return (
      <div
        key={theme.id}
        onClick={() => void updateAppearance({ themeId: theme.id })}
        className="group relative flex flex-col overflow-hidden rounded-xl border p-2.5 transition-all cursor-pointer hover:scale-[1.01]"
        style={{
          backgroundColor: theme.colors.bgPrimary,
          borderColor: selected ? 'var(--accent)' : theme.colors.border,
          boxShadow: selected ? '0 0 0 2px var(--accent-soft)' : undefined,
        }}
      >
        {/* Mini UI Preview */}
        <div className="mb-2.5 flex h-14 overflow-hidden rounded-lg border" style={{ borderColor: theme.colors.border }}>
          <div className="w-1/3 p-1.5 space-y-1" style={{ backgroundColor: theme.colors.bgSecondary }}>
            <div className="h-1.5 w-8 rounded-full" style={{ backgroundColor: theme.colors.accent }} />
            <div className="h-1.5 w-10 rounded-full opacity-50" style={{ backgroundColor: theme.colors.textMuted }} />
            <div className="h-1.5 w-7 rounded-full opacity-35" style={{ backgroundColor: theme.colors.textMuted }} />
          </div>
          <div className="flex-1 p-2 space-y-1.5" style={{ backgroundColor: theme.colors.bgPrimary }}>
            <div className="h-2 w-14 rounded-full" style={{ backgroundColor: theme.colors.textPrimary }} />
            <div className="h-1.5 w-full rounded-full opacity-50" style={{ backgroundColor: theme.colors.textSecondary }} />
            <div className="h-1.5 w-2/3 rounded-full opacity-35" style={{ backgroundColor: theme.colors.textSecondary }} />
          </div>
        </div>

        <div className="flex items-center justify-between gap-1">
          <span className="truncate text-xs font-semibold" style={{ color: theme.colors.textPrimary }}>
            {theme.name}
          </span>
          <div className="flex items-center gap-1">
            {theme.isCustom && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void db.customThemes.delete(theme.id);
                  if (selected) void updateAppearance({ themeId: 'midnight-dark' });
                }}
                className="flex h-5 w-5 items-center justify-center rounded opacity-0 group-hover:opacity-100 hover:bg-black/20"
                style={{ color: theme.colors.danger }}
              >
                <Trash2 size={11} />
              </button>
            )}
            {selected && (
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full"
                style={{ backgroundColor: theme.colors.accent, color: theme.colors.accentText }}
              >
                <Check size={10} />
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex h-[82vh] max-h-[700px] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Palette size={19} style={{ color: 'var(--accent)' }} />
            <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              {t(lang, 'themeStudio')}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {/* 3-Way Language Switcher (TR | EN | DE) */}
            <div
              className="inline-flex items-center gap-0.5 rounded-lg border p-0.5 text-[11px] font-semibold"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-primary)' }}
            >
              <Globe size={12} className="mx-1 opacity-60" />
              {(['tr', 'en', 'de'] as Language[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => void updateAppearance({ language: code })}
                  className="rounded-md px-2 py-0.5 uppercase cursor-pointer"
                  style={{
                    backgroundColor: lang === code ? 'var(--accent)' : 'transparent',
                    color: lang === code ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {code}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Sub Tabs */}
        <div
          className="flex gap-1 border-b px-6 pt-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {(
            [
              { id: 'themes', label: t(lang, 'theme'), icon: <Palette size={14} /> },
              { id: 'layout', label: t(lang, 'layoutTab'), icon: <Layout size={14} /> },
              { id: 'typography', label: t(lang, 'typography'), icon: <Type size={14} /> },
              { id: 'css', label: t(lang, 'customCss'), icon: <Code2 size={14} /> },
              { id: 'shortcuts', label: t(lang, 'shortcutsTab'), icon: <Keyboard size={14} /> },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {tab.icon} {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'themes' && (
            <>
              {/* System Auto Option */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void updateAppearance({ themeId: 'system' })}
                  className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      appearance.themeId === 'system' ? 'var(--accent-soft)' : 'var(--bg-tertiary)',
                    borderColor:
                      appearance.themeId === 'system' ? 'var(--accent)' : 'var(--border)',
                    color:
                      appearance.themeId === 'system' ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <Monitor size={14} /> {t(lang, 'systemTheme')}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportTheme}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                  >
                    <Download size={13} /> {t(lang, 'exportTheme')}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                  >
                    <Upload size={13} /> {t(lang, 'importTheme')}
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={handleImportTheme}
                  />
                </div>
              </div>

              {/* Light Themes */}
              <div>
                <h3
                  className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Sun size={13} /> {t(lang, 'lightThemes')}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {lightThemes.map(renderThemeCard)}
                </div>
              </div>

              {/* Dark Themes */}
              <div>
                <h3
                  className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Moon size={13} /> {t(lang, 'darkThemes')}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {darkThemes.map(renderThemeCard)}
                </div>
              </div>

              {/* Custom Themes */}
              {customThemes.length > 0 && (
                <div>
                  <h3
                    className="mb-2.5 text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {t(lang, 'customThemes')}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {customThemes.map(renderThemeCard)}
                  </div>
                </div>
              )}

              {/* Accent Color Picker */}
              <div
                className="rounded-2xl border p-4 space-y-3"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {t(lang, 'accentColor')}
                  </span>
                  {appearance.accentOverride && (
                    <button
                      type="button"
                      onClick={() => void updateAppearance({ accentOverride: null })}
                      className="text-xs hover:underline cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      {t(lang, 'resetAccent')}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_SWATCHES.map((hex) => {
                    const selected = appearance.accentOverride === hex;
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => void updateAppearance({ accentOverride: hex })}
                        className="flex h-7 w-7 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer"
                        style={{
                          backgroundColor: hex,
                          boxShadow: selected ? `0 0 0 2px var(--bg-primary), 0 0 0 4px ${hex}` : undefined,
                        }}
                      >
                        {selected && <Check size={13} color="#fff" />}
                      </button>
                    );
                  })}
                  <input
                    type="color"
                    value={appearance.accentOverride || '#6366f1'}
                    onChange={(e) => void updateAppearance({ accentOverride: e.target.value })}
                    className="h-7 w-9 cursor-pointer rounded-lg border-0 bg-transparent"
                    title="Custom color"
                  />
                </div>
              </div>

              {/* Save as Custom Theme */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customThemeName}
                  onChange={(e) => setCustomThemeName(e.target.value)}
                  placeholder={t(lang, 'customThemeName')}
                  className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleSaveCustomTheme()}
                  disabled={!customThemeName.trim()}
                  className="rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                >
                  {t(lang, 'save')}
                </button>
              </div>
            </>
          )}

          {activeTab === 'layout' && (() => {
            const layout = { ...DEFAULT_LAYOUT, ...(appearance.layout ?? {}) };
            const patchLayout = (patch: Partial<typeof layout>) =>
              void updateAppearance({ layout: { ...layout, ...patch } });
            return (
              <div className="space-y-5">
                {/* Sidebar Position */}
                <div>
                  <label className="mb-2 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {t(lang, 'sidebarPosition')}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['left', 'right'] as SidebarPosition[]).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => patchLayout({ sidebarPosition: pos })}
                        className="rounded-xl border py-2 text-xs font-semibold cursor-pointer"
                        style={{
                          backgroundColor: layout.sidebarPosition === pos ? 'var(--accent-soft)' : 'var(--bg-primary)',
                          borderColor: layout.sidebarPosition === pos ? 'var(--accent)' : 'var(--border)',
                          color: layout.sidebarPosition === pos ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {t(lang, pos)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sidebar Width */}
                <div
                  className="rounded-xl border p-4"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                >
                  <div className="mb-2 flex justify-between text-xs font-semibold">
                    <span style={{ color: 'var(--text-secondary)' }}>{t(lang, 'sidebarWidth')}</span>
                    <span style={{ color: 'var(--accent)' }}>{layout.sidebarWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={220}
                    max={360}
                    step={8}
                    value={layout.sidebarWidth}
                    onChange={(e) => patchLayout({ sidebarWidth: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                {/* Corner Style */}
                <div>
                  <label className="mb-2 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {t(lang, 'cornerStyle')}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['sharp', 'rounded', 'soft'] as CornerRadiusStyle[]).map((rad) => (
                      <button
                        key={rad}
                        type="button"
                        onClick={() => patchLayout({ cornerRadius: rad })}
                        className="rounded-xl border py-2 text-xs font-semibold cursor-pointer"
                        style={{
                          backgroundColor: layout.cornerRadius === rad ? 'var(--accent-soft)' : 'var(--bg-primary)',
                          borderColor: layout.cornerRadius === rad ? 'var(--accent)' : 'var(--border)',
                          color: layout.cornerRadius === rad ? 'var(--accent)' : 'var(--text-secondary)',
                        }}
                      >
                        {t(lang, rad)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Visible UI Elements */}
                <div
                  className="rounded-2xl border p-4 space-y-2.5"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                >
                  <div className="text-xs font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    {t(lang, 'visibleModules')}
                  </div>
                  {(
                    [
                      { key: 'showStatusBar', label: t(lang, 'showStatusBar') },
                      { key: 'showPomodoro', label: t(lang, 'showPomodoro') },
                      { key: 'showQuickCapture', label: t(lang, 'showQuickCapture') },
                      { key: 'showReminders', label: t(lang, 'showReminders') },
                      { key: 'showSidebarViews', label: t(lang, 'showSidebarViews') },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-center justify-between text-xs cursor-pointer py-1"
                    >
                      <span style={{ color: 'var(--text-secondary)' }}>{item.label}</span>
                      <input
                        type="checkbox"
                        checked={layout[item.key]}
                        onChange={(e) => patchLayout({ [item.key]: e.target.checked })}
                        className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                {/* Delete Confirmation Preference */}
                <div
                  className="rounded-2xl border p-4 space-y-2"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {lang === 'tr'
                      ? 'Silme & Güvenlik Tercihleri'
                      : lang === 'de'
                        ? 'Lösch- & Sicherheitseinstellungen'
                        : 'Delete & Safety Preferences'}
                  </div>
                  <label className="flex items-start justify-between gap-3 text-xs cursor-pointer py-1">
                    <div>
                      <div className="font-medium" style={{ color: 'var(--text-primary)' }}>
                        {lang === 'tr'
                          ? 'Not silerken onay uyarısı göster ("Emin misiniz?")'
                          : lang === 'de'
                            ? 'Vor dem Löschen einer Notiz nachfragen'
                            : 'Ask for confirmation before deleting a note'}
                      </div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {lang === 'tr'
                          ? 'Notun üstüne tıklayıp Del tuşuna bastığında veya sil butonunu kullandığında onay penceresi açar.'
                          : lang === 'de'
                            ? 'Zeigt einen Bestätigungsdialog beim Drücken von Entf oder beim Klick auf Löschen.'
                            : 'Shows a confirmation dialog when pressing Del on a selected note or clicking Delete.'}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={appearance.confirmBeforeDelete !== false}
                      onChange={(e) =>
                        void updateAppearance({ confirmBeforeDelete: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)] cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            );
          })()}

          {activeTab === 'typography' && (
            <div className="space-y-5">
              {/* Font Family */}
              <div>
                <label className="mb-2 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {t(lang, 'fontFamily')}
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'sans', name: 'Sans (Inter)', sample: 'Aa', font: 'Inter, sans-serif' },
                      { id: 'serif', name: 'Serif (Newsreader)', sample: 'Aa', font: 'Newsreader, serif' },
                      { id: 'mono', name: 'Mono (JetBrains)', sample: 'Aa', font: 'JetBrains Mono, monospace' },
                    ] as { id: FontFamily; name: string; sample: string; font: string }[]
                  ).map((f) => {
                    const active = appearance.fontFamily === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => void updateAppearance({ fontFamily: f.id })}
                        className="rounded-xl border p-3 text-left transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-primary)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        <div className="text-2xl font-semibold" style={{ fontFamily: f.font, color: 'var(--text-primary)' }}>
                          {f.sample}
                        </div>
                        <div className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                          {f.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font Size & Line Height */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div
                  className="rounded-xl border p-4"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                >
                  <div className="mb-2 flex justify-between text-xs font-semibold">
                    <span style={{ color: 'var(--text-secondary)' }}>{t(lang, 'fontSize')}</span>
                    <span style={{ color: 'var(--accent)' }}>{appearance.fontSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={13}
                    max={21}
                    value={appearance.fontSize}
                    onChange={(e) => void updateAppearance({ fontSize: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>

                <div
                  className="rounded-xl border p-4"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                >
                  <div className="mb-2 flex justify-between text-xs font-semibold">
                    <span style={{ color: 'var(--text-secondary)' }}>{t(lang, 'lineHeight')}</span>
                    <span style={{ color: 'var(--accent)' }}>{appearance.lineHeight.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.4}
                    max={2.1}
                    step={0.1}
                    value={appearance.lineHeight}
                    onChange={(e) => void updateAppearance({ lineHeight: Number(e.target.value) })}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
              </div>

              {/* Page Width */}
              <div>
                <label className="mb-2 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {t(lang, 'pageWidth')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['narrow', 'standard', 'full'] as PageWidth[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => void updateAppearance({ pageWidth: w })}
                      className="rounded-xl border py-2 text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          appearance.pageWidth === w ? 'var(--accent-soft)' : 'var(--bg-primary)',
                        borderColor:
                          appearance.pageWidth === w ? 'var(--accent)' : 'var(--border)',
                        color:
                          appearance.pageWidth === w ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {t(lang, w)}
                    </button>
                  ))}
                </div>
              </div>

              {/* UI Density */}
              <div>
                <label className="mb-2 block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {t(lang, 'density')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['comfortable', 'compact'] as UiDensity[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => void updateAppearance({ density: d })}
                      className="rounded-xl border py-2 text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor:
                          appearance.density === d ? 'var(--accent-soft)' : 'var(--bg-primary)',
                        borderColor:
                          appearance.density === d ? 'var(--accent)' : 'var(--border)',
                        color:
                          appearance.density === d ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {t(lang, d)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'shortcuts' && (() => {
            const sc = resolveShortcuts(appearance.shortcuts);
            const categories: (ShortcutCategoryId | 'all')[] = [
              'all',
              'general',
              'notes',
              'layout',
              'tabs',
              'views',
            ];
            const q = shortcutSearch.trim().toLowerCase();
            const filtered = SHORTCUT_DEFINITIONS.filter((def) => {
              if (shortcutCategory !== 'all' && def.category !== shortcutCategory) return false;
              if (!q) return true;
              const combo = sc[def.id] || '';
              return (
                def.labels[lang].toLowerCase().includes(q) ||
                combo.toLowerCase().includes(q) ||
                formatShortcutLabel(combo).toLowerCase().includes(q) ||
                SHORTCUT_CATEGORY_LABELS[def.category][lang].toLowerCase().includes(q)
              );
            });

            const modifiedCount = SHORTCUT_DEFINITIONS.filter(
              (d) => sc[d.id] !== d.defaultCombo
            ).length;

            const conflictTargetDef = pendingConflict
              ? SHORTCUT_DEFINITIONS.find((d) => d.id === pendingConflict.targetId)
              : null;
            const conflictOtherDef = pendingConflict
              ? SHORTCUT_DEFINITIONS.find((d) => d.id === pendingConflict.conflictId)
              : null;

            return (
              <div className="space-y-4">
                {/* Top Help & Reset Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {lang === 'tr'
                      ? 'Herhangi bir kısayola tıkla ve istediğin tuş kombinasyonuna bas (Esc: iptal, Backspace: kaldır).'
                      : lang === 'de'
                        ? 'Klicke auf ein Tastenkürzel und drücke deine Wunschkombination (Esc: Abbruch, Backspace: löschen).'
                        : 'Click any shortcut and press your desired key combination (Esc: cancel, Backspace: clear).'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      stopRecording();
                      setPendingConflict(null);
                      void updateAppearance({ shortcuts: { ...DEFAULT_SHORTCUTS } });
                    }}
                    disabled={modifiedCount === 0}
                    className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed hover:bg-[var(--bg-hover)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                  >
                    <RotateCcw size={12} />
                    {lang === 'tr'
                      ? `Varsayılana Sıfırla${modifiedCount > 0 ? ` (${modifiedCount})` : ''}`
                      : lang === 'de'
                        ? `Zurücksetzen${modifiedCount > 0 ? ` (${modifiedCount})` : ''}`
                        : `Reset All${modifiedCount > 0 ? ` (${modifiedCount})` : ''}`}
                  </button>
                </div>

                {/* Search + Category Filter Pills */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div
                    className="flex flex-1 items-center gap-2 rounded-xl border px-3 py-1.5"
                    style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                  >
                    <Search size={13} style={{ color: 'var(--text-muted)' }} />
                    <input
                      type="text"
                      value={shortcutSearch}
                      onChange={(e) => setShortcutSearch(e.target.value)}
                      placeholder={
                        lang === 'tr'
                          ? 'İşlem veya tuş ara (ör. Alt+N, Zen, Tab)...'
                          : lang === 'de'
                            ? 'Aktion oder Taste suchen...'
                            : 'Search action or key (e.g. Alt+N, Zen, Tab)...'
                      }
                      className="w-full bg-transparent text-xs outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const active = shortcutCategory === cat;
                    const label =
                      cat === 'all'
                        ? lang === 'tr'
                          ? `Tümü (${SHORTCUT_DEFINITIONS.length})`
                          : lang === 'de'
                            ? `Alle (${SHORTCUT_DEFINITIONS.length})`
                            : `All (${SHORTCUT_DEFINITIONS.length})`
                        : SHORTCUT_CATEGORY_LABELS[cat][lang];
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setShortcutCategory(cat)}
                        className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--bg-primary)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                          color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {/* Recording Hint / Error */}
                {recordError && (
                  <div
                    className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-primary)',
                      borderColor: 'var(--warning)',
                      color: 'var(--warning)',
                    }}
                  >
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{recordError}</span>
                  </div>
                )}

                {/* Conflict Resolution Banner */}
                {pendingConflict && conflictTargetDef && conflictOtherDef && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-primary)',
                      borderColor: 'var(--warning)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle size={15} style={{ color: 'var(--warning)' }} className="shrink-0" />
                      <span>
                        <strong>{formatShortcutLabel(pendingConflict.combo)}</strong>{' '}
                        {lang === 'tr'
                          ? `zaten "${conflictOtherDef.labels[lang]}" için atanmış. "${conflictTargetDef.labels[lang]}" üzerine yazılsın mı?`
                          : lang === 'de'
                            ? `ist bereits "${conflictOtherDef.labels[lang]}" zugewiesen. Überschreiben?`
                            : `is already assigned to "${conflictOtherDef.labels[lang]}". Reassign to "${conflictTargetDef.labels[lang]}"?`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void updateAppearance({
                            shortcuts: {
                              ...sc,
                              [pendingConflict.conflictId]: '',
                              [pendingConflict.targetId]: pendingConflict.combo,
                            },
                          });
                          setPendingConflict(null);
                        }}
                        className="rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                      >
                        {lang === 'tr' ? 'Üzerine Yaz' : lang === 'de' ? 'Überschreiben' : 'Reassign'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingConflict(null)}
                        className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                      >
                        {t(lang, 'cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {/* Shortcut List */}
                <div className="space-y-1.5">
                  {filtered.map((def) => {
                    const combo = sc[def.id];
                    const parts = formatShortcutParts(combo);
                    const isRecording = recordingId === def.id;
                    const isModified = combo !== def.defaultCombo;
                    return (
                      <div
                        key={def.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs transition-colors"
                        style={{
                          backgroundColor: isRecording ? 'var(--accent-soft)' : 'var(--bg-primary)',
                          borderColor: isRecording ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold truncate">{def.labels[lang]}</span>
                            {isModified && (
                              <span
                                className="rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase"
                                style={{
                                  backgroundColor: 'var(--accent-soft)',
                                  color: 'var(--accent)',
                                }}
                              >
                                {lang === 'tr' ? 'Özel' : lang === 'de' ? 'Geändert' : 'Custom'}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {SHORTCUT_CATEGORY_LABELS[def.category][lang]}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setPendingConflict(null);
                              setRecordError(null);
                              if (isRecording) {
                                stopRecording();
                              } else {
                                setRecordingId(def.id);
                              }
                            }}
                            className="flex min-w-[116px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all cursor-pointer"
                            style={{
                              backgroundColor: isRecording ? 'var(--accent)' : 'var(--bg-secondary)',
                              borderColor: isRecording ? 'var(--accent)' : 'var(--border)',
                              color: isRecording ? 'var(--accent-text)' : 'var(--text-primary)',
                            }}
                          >
                            {isRecording ? (
                              <span className="animate-pulse">
                                {lang === 'tr'
                                  ? 'Tuşlara bas...'
                                  : lang === 'de'
                                    ? 'Tasten drücken...'
                                    : 'Press keys...'}
                              </span>
                            ) : parts.length > 0 ? (
                              parts.map((p, idx) => (
                                <kbd
                                  key={idx}
                                  className="rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold"
                                  style={{
                                    backgroundColor: 'var(--bg-primary)',
                                    borderColor: 'var(--border)',
                                    color: 'var(--accent)',
                                  }}
                                >
                                  {p}
                                </kbd>
                              ))
                            ) : (
                              <span className="italic" style={{ color: 'var(--text-muted)' }}>
                                {lang === 'tr' ? 'Atanmamış' : lang === 'de' ? 'Nicht belegt' : 'Unassigned'}
                              </span>
                            )}
                          </button>

                          {combo && !isRecording && (
                            <button
                              type="button"
                              title={lang === 'tr' ? 'Kısayolu Kaldır' : lang === 'de' ? 'Entfernen' : 'Clear shortcut'}
                              onClick={() => {
                                setPendingConflict(null);
                                void updateAppearance({ shortcuts: { ...sc, [def.id]: '' } });
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
                              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                            >
                              <X size={12} />
                            </button>
                          )}

                          {isModified && !isRecording && (
                            <button
                              type="button"
                              title={
                                lang === 'tr'
                                  ? `Varsayılana döndür (${formatShortcutLabel(def.defaultCombo)})`
                                  : lang === 'de'
                                    ? `Standard wiederherstellen (${formatShortcutLabel(def.defaultCombo)})`
                                    : `Reset to default (${formatShortcutLabel(def.defaultCombo)})`
                              }
                              onClick={() => {
                                setPendingConflict(null);
                                void updateAppearance({
                                  shortcuts: { ...sc, [def.id]: def.defaultCombo },
                                });
                              }}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border hover:bg-[var(--bg-hover)] cursor-pointer"
                              style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}
                            >
                              <RotateCcw size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {filtered.length === 0 && (
                    <div
                      className="rounded-xl border py-8 text-center text-xs"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                    >
                      {t(lang, 'noResults')}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {activeTab === 'css' && (
            <div className="space-y-3">
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {t(lang, 'customCssHint')}
              </p>
              <textarea
                rows={12}
                value={appearance.customCss}
                onChange={(e) => void updateAppearance({ customCss: e.target.value })}
                placeholder={`/* Örnek:\n.editor-surface {\n  letter-spacing: 0.01em;\n}\n*/`}
                className="w-full rounded-xl border p-3 font-mono text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-primary)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
