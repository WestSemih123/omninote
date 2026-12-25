import type { Language } from '../types';

export type ShortcutActionId =
  // General & Quick Access
  | 'commandPalette'
  | 'fullSearch'
  | 'quickCapture'
  | 'openAiAssistant'
  | 'openTemplates'
  | 'openReminders'
  | 'openBackup'
  | 'openSettings'
  | 'openShortcutsHelp'
  // Notes & Documents
  | 'newNote'
  | 'newDailyNote'
  | 'newCanvas'
  | 'newFolder'
  | 'duplicateNote'
  | 'toggleFavorite'
  | 'togglePin'
  // Layout & Workspace
  | 'toggleSidebar'
  | 'toggleSplitView'
  | 'toggleZenMode'
  | 'fontSizeUp'
  | 'fontSizeDown'
  // Tabs
  | 'nextTab'
  | 'prevTab'
  | 'closeTab'
  // Views & Modules
  | 'viewEditor'
  | 'viewGraph'
  | 'viewDatabase'
  | 'viewTasks'
  | 'viewHabits'
  | 'viewFlashcards'
  | 'viewSearch'
  | 'viewTrash';

export type ShortcutCategoryId = 'general' | 'notes' | 'layout' | 'tabs' | 'views';

export type ShortcutMap = Record<ShortcutActionId, string>;

export interface ShortcutDefinition {
  id: ShortcutActionId;
  category: ShortcutCategoryId;
  defaultCombo: string;
  labels: Record<Language, string>;
}

export const SHORTCUT_CATEGORY_LABELS: Record<ShortcutCategoryId, Record<Language, string>> = {
  general: {
    tr: 'Genel & Hızlı Erişim',
    en: 'General & Quick Access',
    de: 'Allgemein & Schnellzugriff',
  },
  notes: {
    tr: 'Not & Belge İşlemleri',
    en: 'Notes & Documents',
    de: 'Notizen & Dokumente',
  },
  layout: {
    tr: 'Görünüm & Arayüz',
    en: 'Layout & Workspace',
    de: 'Layout & Arbeitsbereich',
  },
  tabs: {
    tr: 'Sekme Gezinme',
    en: 'Tab Navigation',
    de: 'Tab-Navigation',
  },
  views: {
    tr: 'Modüller & Görünümler',
    en: 'Modules & Views',
    de: 'Module & Ansichten',
  },
};

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  // General
  {
    id: 'commandPalette',
    category: 'general',
    defaultCombo: 'Mod+K',
    labels: { tr: 'Komut Paleti', en: 'Command Palette', de: 'Befehlspalette' },
  },
  {
    id: 'fullSearch',
    category: 'general',
    defaultCombo: 'Mod+Shift+F',
    labels: { tr: 'Gelişmiş Arama Ekranı', en: 'Advanced Search', de: 'Erweiterte Suche' },
  },
  {
    id: 'quickCapture',
    category: 'general',
    defaultCombo: 'Alt+Q',
    labels: { tr: 'Hızlı Yakalama (Quick Capture)', en: 'Quick Capture', de: 'Schnellerfassung' },
  },
  {
    id: 'openAiAssistant',
    category: 'general',
    defaultCombo: 'Alt+A',
    labels: { tr: 'AI Asistanı', en: 'AI Assistant', de: 'KI-Assistent' },
  },
  {
    id: 'openTemplates',
    category: 'general',
    defaultCombo: 'Alt+T',
    labels: { tr: 'Şablon Galerisi', en: 'Templates Gallery', de: 'Vorlagengalerie' },
  },
  {
    id: 'openReminders',
    category: 'general',
    defaultCombo: 'Alt+R',
    labels: { tr: 'Hatırlatıcılar', en: 'Reminders', de: 'Erinnerungen' },
  },
  {
    id: 'openBackup',
    category: 'general',
    defaultCombo: 'Alt+B',
    labels: { tr: 'Şifreli Yedekleme (.nbx)', en: 'Encrypted Backup (.nbx)', de: 'Verschlüsseltes Backup (.nbx)' },
  },
  {
    id: 'openSettings',
    category: 'general',
    defaultCombo: 'Mod+,',
    labels: { tr: 'Ayarlar & Temalar', en: 'Settings & Themes', de: 'Einstellungen & Designs' },
  },
  {
    id: 'openShortcutsHelp',
    category: 'general',
    defaultCombo: 'Mod+/',
    labels: { tr: 'Klavye Kısayolları Rehberi', en: 'Keyboard Shortcuts Guide', de: 'Tastenkürzel-Übersicht' },
  },

  // Notes & Documents
  {
    id: 'newNote',
    category: 'notes',
    defaultCombo: 'Alt+N',
    labels: { tr: 'Yeni Not Oluştur', en: 'Create New Note', de: 'Neue Notiz erstellen' },
  },
  {
    id: 'newDailyNote',
    category: 'notes',
    defaultCombo: 'Alt+D',
    labels: { tr: 'Bugünün Günlük Notunu Aç', en: "Open Today's Daily Note", de: 'Heutige Tagesnotiz öffnen' },
  },
  {
    id: 'newCanvas',
    category: 'notes',
    defaultCombo: 'Alt+C',
    labels: { tr: 'Yeni Çizim Tuvali (Canvas)', en: 'New Drawing Canvas', de: 'Neue Zeichenfläche (Canvas)' },
  },
  {
    id: 'newFolder',
    category: 'notes',
    defaultCombo: 'Alt+Shift+N',
    labels: { tr: 'Yeni Klasör Oluştur', en: 'Create New Folder', de: 'Neuen Ordner erstellen' },
  },
  {
    id: 'duplicateNote',
    category: 'notes',
    defaultCombo: 'Mod+Shift+D',
    labels: { tr: 'Aktif Notu Çoğalt', en: 'Duplicate Active Note', de: 'Aktive Notiz duplizieren' },
  },
  {
    id: 'toggleFavorite',
    category: 'notes',
    defaultCombo: 'Alt+S',
    labels: { tr: 'Favorilere Ekle / Çıkar', en: 'Toggle Favorite', de: 'Favorit umschalten' },
  },
  {
    id: 'togglePin',
    category: 'notes',
    defaultCombo: 'Alt+P',
    labels: { tr: 'Notu Sabitle / Kaldır', en: 'Toggle Pin Note', de: 'Notiz anpinnen / lösen' },
  },

  // Layout & Workspace
  {
    id: 'toggleSidebar',
    category: 'layout',
    defaultCombo: 'Mod+\\',
    labels: { tr: 'Kenar Çubuğu Aç / Kapat', en: 'Toggle Sidebar', de: 'Seitenleiste umschalten' },
  },
  {
    id: 'toggleSplitView',
    category: 'layout',
    defaultCombo: 'Mod+Shift+\\',
    labels: { tr: 'Çift Panel (Bölünmüş Ekran)', en: 'Toggle Split View', de: 'Geteilte Ansicht' },
  },
  {
    id: 'toggleZenMode',
    category: 'layout',
    defaultCombo: 'Alt+Z',
    labels: { tr: 'Odak (Zen) Modu', en: 'Toggle Zen Mode', de: 'Fokusmodus (Zen)' },
  },
  {
    id: 'fontSizeUp',
    category: 'layout',
    defaultCombo: 'Alt+=',
    labels: { tr: 'Yazı Boyutunu Büyüt', en: 'Increase Font Size', de: 'Schriftgröße vergrößern' },
  },
  {
    id: 'fontSizeDown',
    category: 'layout',
    defaultCombo: 'Alt+-',
    labels: { tr: 'Yazı Boyutunu Küçült', en: 'Decrease Font Size', de: 'Schriftgröße verkleinern' },
  },

  // Tabs
  {
    id: 'nextTab',
    category: 'tabs',
    defaultCombo: 'Alt+]',
    labels: { tr: 'Sonraki Sekme', en: 'Next Tab', de: 'Nächster Tab' },
  },
  {
    id: 'prevTab',
    category: 'tabs',
    defaultCombo: 'Alt+[',
    labels: { tr: 'Önceki Sekme', en: 'Previous Tab', de: 'Vorheriger Tab' },
  },
  {
    id: 'closeTab',
    category: 'tabs',
    defaultCombo: 'Alt+W',
    labels: { tr: 'Aktif Sekmeyi Kapat', en: 'Close Active Tab', de: 'Aktiven Tab schließen' },
  },

  // Views & Modules
  {
    id: 'viewEditor',
    category: 'views',
    defaultCombo: 'Alt+1',
    labels: { tr: 'Not Editörü Görünümü', en: 'Note Editor View', de: 'Notizeditor-Ansicht' },
  },
  {
    id: 'viewGraph',
    category: 'views',
    defaultCombo: 'Alt+2',
    labels: { tr: 'Graph View (Bilgi Ağı)', en: 'Graph View', de: 'Graph-Ansicht' },
  },
  {
    id: 'viewDatabase',
    category: 'views',
    defaultCombo: 'Alt+3',
    labels: { tr: 'Panolar (Kanban / Tablo)', en: 'Boards (Kanban / Table)', de: 'Boards (Kanban / Tabelle)' },
  },
  {
    id: 'viewTasks',
    category: 'views',
    defaultCombo: 'Alt+4',
    labels: { tr: 'Merkezi Görevler', en: 'Central Tasks', de: 'Zentrale Aufgaben' },
  },
  {
    id: 'viewHabits',
    category: 'views',
    defaultCombo: 'Alt+5',
    labels: { tr: 'Günlük & Alışkanlıklar', en: 'Daily & Habits', de: 'Tagesbuch & Gewohnheiten' },
  },
  {
    id: 'viewFlashcards',
    category: 'views',
    defaultCombo: 'Alt+6',
    labels: { tr: 'Flashcards (Tekrar)', en: 'Flashcards', de: 'Lernkarten' },
  },
  {
    id: 'viewSearch',
    category: 'views',
    defaultCombo: 'Alt+7',
    labels: { tr: 'Gelişmiş Arama', en: 'Search View', de: 'Suchansicht' },
  },
  {
    id: 'viewTrash',
    category: 'views',
    defaultCombo: 'Alt+8',
    labels: { tr: 'Çöp Kutusu', en: 'Trash', de: 'Papierkorb' },
  },
];

export const DEFAULT_SHORTCUTS: ShortcutMap = SHORTCUT_DEFINITIONS.reduce((acc, def) => {
  acc[def.id] = def.defaultCombo;
  return acc;
}, {} as ShortcutMap);

// Legacy single-character migrations from older OmniNote versions
const LEGACY_PREFIX: Partial<Record<ShortcutActionId, string>> = {
  commandPalette: 'Mod+',
  quickCapture: 'Mod+Shift+',
  toggleSidebar: 'Mod+',
  openSettings: 'Mod+',
  fullSearch: 'Mod+Shift+',
};

export function resolveShortcuts(saved?: Partial<Record<string, string>>): ShortcutMap {
  const result: ShortcutMap = { ...DEFAULT_SHORTCUTS };
  if (!saved) return result;

  for (const def of SHORTCUT_DEFINITIONS) {
    const raw = saved[def.id];
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (trimmed === '') {
      // Explicitly disabled by user
      result[def.id] = '';
      continue;
    }
    // Migrate legacy 1-character shortcut values (e.g. 'k' -> 'Mod+K')
    if (trimmed.length === 1 && LEGACY_PREFIX[def.id]) {
      result[def.id] = `${LEGACY_PREFIX[def.id]}${trimmed.toUpperCase()}`;
    } else {
      result[def.id] = trimmed;
    }
  }
  return result;
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'OS', 'AltGraph']);

const CODE_TO_KEY: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  IntlBackslash: '\\',
  Slash: '/',
  Comma: ',',
  Period: '.',
  Minus: '-',
  Equal: '=',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
};

const DIRECT_PUNCTUATION = new Set([',', '.', '/', '\\', '[', ']', '-', '=', ';', "'", '`']);

function normalizeKeyFromEvent(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  if (e.key === 'Escape') return 'Escape';

  // Function keys F1..F12
  if (/^F([1-9]|1[0-2])$/.test(e.key)) {
    return e.key;
  }

  // Physical letters & digits (immune to Shift symbol changes & macOS Alt dead chars)
  const keyCodeMatch = /^Key([A-Z])$/.exec(e.code);
  if (keyCodeMatch) return keyCodeMatch[1];

  const digitCodeMatch = /^Digit([0-9])$/.exec(e.code);
  if (digitCodeMatch) return digitCodeMatch[1];

  // Respect direct punctuation on international layouts (e.g. Turkish Q `,` and `/`)
  if (DIRECT_PUNCTUATION.has(e.key)) {
    return e.key;
  }

  // Fallback to physical code for shifted punctuation (e.g. Shift+\ -> `|`, Shift+= -> `+`)
  if (CODE_TO_KEY[e.code]) {
    return CODE_TO_KEY[e.code];
  }

  if (e.key === ' ') return 'Space';
  if (e.key.length === 1) return e.key.toUpperCase();
  if (CODE_TO_KEY[e.key]) return CODE_TO_KEY[e.key];
  return null;
}

/**
 * Converts a live KeyboardEvent into a normalized portable chord string
 * such as "Mod+Shift+F", "Alt+N", "Mod+/", or "F2".
 * Returns null if only modifiers were pressed.
 */
export function eventToShortcutCombo(e: KeyboardEvent): string | null {
  const key = normalizeKeyFromEvent(e);
  if (!key) return null;

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Mod');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

/**
 * Checks whether a combo is safe to bind globally (requires Mod, Alt, or F1-F12
 * so plain typing letters cannot be accidentally hijacked).
 */
export function isValidGlobalCombo(combo: string): boolean {
  if (!combo) return false;
  const parts = combo.split('+');
  const key = parts[parts.length - 1];
  if (key === 'Escape') return false;
  if (/^F([1-9]|1[0-2])$/.test(key)) return true;
  return parts.includes('Mod') || parts.includes('Alt');
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

const KEY_DISPLAY_MAP: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Space: 'Space',
  Enter: '↵',
  Backspace: '⌫',
  Delete: 'Del',
};

/**
 * Returns individual keycap tokens for clean UI badges (e.g. ['Ctrl', 'Shift', 'F']).
 */
export function formatShortcutParts(combo: string): string[] {
  if (!combo) return [];
  const mac = isMacPlatform();
  return combo.split('+').map((part) => {
    if (part === 'Mod') return mac ? '⌘' : 'Ctrl';
    if (part === 'Alt') return mac ? '⌥' : 'Alt';
    if (part === 'Shift') return mac ? '⇧' : 'Shift';
    return KEY_DISPLAY_MAP[part] ?? part;
  });
}

export function formatShortcutLabel(combo: string): string {
  const parts = formatShortcutParts(combo);
  if (parts.length === 0) return '';
  return isMacPlatform() ? parts.join(' ') : parts.join('+');
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"], .ProseMirror'));
}

export function findShortcutConflict(
  shortcuts: ShortcutMap,
  targetId: ShortcutActionId,
  candidateCombo: string
): ShortcutActionId | null {
  if (!candidateCombo) return null;
  for (const def of SHORTCUT_DEFINITIONS) {
    if (def.id === targetId) continue;
    if (shortcuts[def.id] && shortcuts[def.id] === candidateCombo) {
      return def.id;
    }
  }
  return null;
}
