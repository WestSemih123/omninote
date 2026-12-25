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
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { ACCENT_SWATCHES, BUILTIN_THEMES, DEFAULT_LAYOUT, resolveTheme } from '../../themes/presets';
import { t } from '../../i18n/translations';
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
  const appearance = useAppStore((s) => s.appearance);
  const updateAppearance = useAppStore((s) => s.updateAppearance);
  const lang = appearance.language;

  const customThemes = useLiveQuery(() => db.customThemes.toArray(), []) ?? [];
  const [activeTab, setActiveTab] = useState<'themes' | 'layout' | 'typography' | 'css' | 'shortcuts'>('themes');
  const [customThemeName, setCustomThemeName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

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
            const sc = {
              commandPalette: 'k',
              quickCapture: 'n',
              toggleSidebar: '\\',
              openSettings: ',',
              fullSearch: 'f',
              ...(appearance.shortcuts ?? {}),
            };
            const rows: { key: keyof typeof sc; label: string; prefix: string }[] = [
              { key: 'commandPalette', label: 'Komut Paleti', prefix: 'Ctrl + ' },
              { key: 'fullSearch', label: 'Gelişmiş Arama Ekranı', prefix: 'Ctrl + Shift + ' },
              { key: 'quickCapture', label: 'Hızlı Yakalama (Quick Capture)', prefix: 'Ctrl + Shift + ' },
              { key: 'toggleSidebar', label: 'Kenar Çubuğu Aç/Kapat', prefix: 'Ctrl + ' },
              { key: 'openSettings', label: 'Tema & Ayarlar Stüdyosu', prefix: 'Ctrl + ' },
            ];
            return (
              <div className="space-y-3">
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Tek tuş harfini değiştirerek klavye kısayollarını kendine göre özelleştirebilirsin.
                </p>
                {rows.map((r) => (
                  <div
                    key={r.key}
                    className="flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs"
                    style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                  >
                    <span className="font-semibold">{r.label}</span>
                    <div className="flex items-center gap-1.5">
                      <span style={{ color: 'var(--text-muted)' }}>{r.prefix}</span>
                      <input
                        type="text"
                        maxLength={1}
                        value={sc[r.key].toUpperCase()}
                        onChange={(e) => {
                          const ch = e.target.value.toLowerCase();
                          if (!ch) return;
                          void updateAppearance({
                            shortcuts: { ...sc, [r.key]: ch },
                          });
                        }}
                        className="w-10 rounded-lg border py-1 text-center font-mono font-bold uppercase outline-none"
                        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--accent)', color: 'var(--accent)' }}
                      />
                    </div>
                  </div>
                ))}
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
