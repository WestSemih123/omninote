import type { AppearanceSettings, ThemePreset, UiLayoutConfig } from '../types';

export const BUILTIN_THEMES: ThemePreset[] = [
  // ── LIGHT THEMES (6) ──
  {
    id: 'pure-light',
    name: 'Pure Light',
    mode: 'light',
    colors: {
      bgPrimary: '#ffffff',
      bgSecondary: '#f8f9fb',
      bgTertiary: '#f1f3f7',
      bgHover: '#eceff5',
      bgActive: '#e4e8f7',
      textPrimary: '#111827',
      textSecondary: '#4b5563',
      textMuted: '#9ca3af',
      border: '#e5e7eb',
      borderSubtle: '#f1f3f5',
      accent: '#6366f1',
      accentSoft: 'rgba(99, 102, 241, 0.12)',
      accentText: '#ffffff',
      danger: '#ef4444',
      success: '#10b981',
      warning: '#f59e0b',
      shadow: '0 8px 30px rgba(15, 23, 42, 0.08)',
    },
  },
  {
    id: 'warm-paper',
    name: 'Warm Paper',
    mode: 'light',
    colors: {
      bgPrimary: '#fbf8f3',
      bgSecondary: '#f4efe6',
      bgTertiary: '#ebe3d5',
      bgHover: '#e7decf',
      bgActive: '#e2d5c1',
      textPrimary: '#2c251d',
      textSecondary: '#645749',
      textMuted: '#9b8d7d',
      border: '#e3d9c8',
      borderSubtle: '#efe8db',
      accent: '#c26d38',
      accentSoft: 'rgba(194, 109, 56, 0.14)',
      accentText: '#ffffff',
      danger: '#dc2626',
      success: '#15803d',
      warning: '#d97706',
      shadow: '0 8px 30px rgba(44, 37, 29, 0.08)',
    },
  },
  {
    id: 'nord-light',
    name: 'Nord Light',
    mode: 'light',
    colors: {
      bgPrimary: '#eceff4',
      bgSecondary: '#e5e9f0',
      bgTertiary: '#d8dee9',
      bgHover: '#d3dae6',
      bgActive: '#c8d2e3',
      textPrimary: '#2e3440',
      textSecondary: '#4c566a',
      textMuted: '#7b88a1',
      border: '#d0d7e3',
      borderSubtle: '#dfe4ee',
      accent: '#5e81ac',
      accentSoft: 'rgba(94, 129, 172, 0.16)',
      accentText: '#ffffff',
      danger: '#bf616a',
      success: '#8fbcbb',
      warning: '#d08770',
      shadow: '0 8px 30px rgba(46, 52, 64, 0.08)',
    },
  },
  {
    id: 'sakura-blossom',
    name: 'Sakura Blossom',
    mode: 'light',
    colors: {
      bgPrimary: '#fff9fb',
      bgSecondary: '#fdf1f5',
      bgTertiary: '#fae4ec',
      bgHover: '#f7d9e4',
      bgActive: '#f3cad9',
      textPrimary: '#331c26',
      textSecondary: '#6e4758',
      textMuted: '#a67f90',
      border: '#f0cedb',
      borderSubtle: '#f9e3ec',
      accent: '#db2777',
      accentSoft: 'rgba(219, 39, 119, 0.13)',
      accentText: '#ffffff',
      danger: '#e11d48',
      success: '#059669',
      warning: '#d97706',
      shadow: '0 8px 30px rgba(219, 39, 119, 0.08)',
    },
  },
  {
    id: 'matcha-garden',
    name: 'Matcha Garden',
    mode: 'light',
    colors: {
      bgPrimary: '#f7faf7',
      bgSecondary: '#eef5ee',
      bgTertiary: '#e2ede2',
      bgHover: '#d9e8da',
      bgActive: '#cde1ce',
      textPrimary: '#1a2e1e',
      textSecondary: '#44604a',
      textMuted: '#7b9981',
      border: '#cfe0d0',
      borderSubtle: '#e4efe4',
      accent: '#15803d',
      accentSoft: 'rgba(21, 128, 61, 0.14)',
      accentText: '#ffffff',
      danger: '#dc2626',
      success: '#16a34a',
      warning: '#ca8a04',
      shadow: '0 8px 30px rgba(21, 128, 61, 0.07)',
    },
  },
  {
    id: 'solarized-light',
    name: 'Solarized Light',
    mode: 'light',
    colors: {
      bgPrimary: '#fdf6e3',
      bgSecondary: '#eee8d5',
      bgTertiary: '#e4ddc8',
      bgHover: '#dfd7bf',
      bgActive: '#d6cdb3',
      textPrimary: '#073642',
      textSecondary: '#586e75',
      textMuted: '#93a1a1',
      border: '#d8d0b8',
      borderSubtle: '#eae3ce',
      accent: '#268bd2',
      accentSoft: 'rgba(38, 139, 210, 0.15)',
      accentText: '#ffffff',
      danger: '#dc322f',
      success: '#859900',
      warning: '#b58900',
      shadow: '0 8px 30px rgba(7, 54, 66, 0.08)',
    },
  },

  // ── DARK THEMES (8) ──
  {
    id: 'midnight-dark',
    name: 'Midnight Dark',
    mode: 'dark',
    colors: {
      bgPrimary: '#0f1117',
      bgSecondary: '#151821',
      bgTertiary: '#1c202c',
      bgHover: '#232838',
      bgActive: '#2a3047',
      textPrimary: '#f1f5f9',
      textSecondary: '#94a3b8',
      textMuted: '#64748b',
      border: '#252b3b',
      borderSubtle: '#1b202d',
      accent: '#818cf8',
      accentSoft: 'rgba(129, 140, 248, 0.16)',
      accentText: '#0f1117',
      danger: '#f87171',
      success: '#34d399',
      warning: '#fbbf24',
      shadow: '0 12px 36px rgba(0, 0, 0, 0.45)',
    },
  },
  {
    id: 'obsidian-charcoal',
    name: 'Obsidian Charcoal',
    mode: 'dark',
    colors: {
      bgPrimary: '#1a1a1d',
      bgSecondary: '#141416',
      bgTertiary: '#222226',
      bgHover: '#2a2a30',
      bgActive: '#342c44',
      textPrimary: '#e4e4e7',
      textSecondary: '#a1a1aa',
      textMuted: '#71717a',
      border: '#2c2c32',
      borderSubtle: '#222226',
      accent: '#a855f7',
      accentSoft: 'rgba(168, 85, 247, 0.18)',
      accentText: '#ffffff',
      danger: '#f87171',
      success: '#4ade80',
      warning: '#fbbf24',
      shadow: '0 12px 36px rgba(0, 0, 0, 0.5)',
    },
  },
  {
    id: 'nord-dark',
    name: 'Nord Dark',
    mode: 'dark',
    colors: {
      bgPrimary: '#242933',
      bgSecondary: '#1e222a',
      bgTertiary: '#2e3440',
      bgHover: '#373e4c',
      bgActive: '#3f495a',
      textPrimary: '#eceff4',
      textSecondary: '#b8c2d1',
      textMuted: '#7b88a1',
      border: '#3b4252',
      borderSubtle: '#2e3440',
      accent: '#88c0d0',
      accentSoft: 'rgba(136, 192, 208, 0.18)',
      accentText: '#1e222a',
      danger: '#bf616a',
      success: '#a3be8c',
      warning: '#ebcb8b',
      shadow: '0 12px 36px rgba(0, 0, 0, 0.4)',
    },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    mode: 'dark',
    colors: {
      bgPrimary: '#282a36',
      bgSecondary: '#21222c',
      bgTertiary: '#313444',
      bgHover: '#3a3d52',
      bgActive: '#44475a',
      textPrimary: '#f8f8f2',
      textSecondary: '#bd93f9',
      textMuted: '#6272a4',
      border: '#44475a',
      borderSubtle: '#323546',
      accent: '#ff79c6',
      accentSoft: 'rgba(255, 121, 198, 0.18)',
      accentText: '#21222c',
      danger: '#ff5555',
      success: '#50fa7b',
      warning: '#f1fa8c',
      shadow: '0 12px 36px rgba(0, 0, 0, 0.5)',
    },
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    mode: 'dark',
    colors: {
      bgPrimary: '#1e1e2e',
      bgSecondary: '#181825',
      bgTertiary: '#26263a',
      bgHover: '#313244',
      bgActive: '#3b3d54',
      textPrimary: '#cdd6f4',
      textSecondary: '#a6adc8',
      textMuted: '#6c7086',
      border: '#313244',
      borderSubtle: '#252536',
      accent: '#cba6f7',
      accentSoft: 'rgba(203, 166, 247, 0.18)',
      accentText: '#11111b',
      danger: '#f38ba8',
      success: '#a6e3a1',
      warning: '#f9e2af',
      shadow: '0 12px 36px rgba(0, 0, 0, 0.5)',
    },
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    mode: 'dark',
    colors: {
      bgPrimary: '#1a1b26',
      bgSecondary: '#16161e',
      bgTertiary: '#24283b',
      bgHover: '#292e42',
      bgActive: '#333a54',
      textPrimary: '#c0caf5',
      textSecondary: '#9aa5ce',
      textMuted: '#565f89',
      border: '#292e42',
      borderSubtle: '#1f2335',
      accent: '#7aa2f7',
      accentSoft: 'rgba(122, 162, 247, 0.18)',
      accentText: '#16161e',
      danger: '#f7768e',
      success: '#9ece6a',
      warning: '#e0af68',
      shadow: '0 12px 36px rgba(0, 0, 0, 0.5)',
    },
  },
  {
    id: 'forest-night',
    name: 'Forest Night',
    mode: 'dark',
    colors: {
      bgPrimary: '#0e1713',
      bgSecondary: '#0a120f',
      bgTertiary: '#15241d',
      bgHover: '#1c3027',
      bgActive: '#233d31',
      textPrimary: '#e6f4ec',
      textSecondary: '#9ec2b0',
      textMuted: '#5c8270',
      border: '#1f352b',
      borderSubtle: '#15251e',
      accent: '#34d399',
      accentSoft: 'rgba(52, 211, 153, 0.17)',
      accentText: '#0a120f',
      danger: '#f87171',
      success: '#4ade80',
      warning: '#fbbf24',
      shadow: '0 12px 36px rgba(0, 0, 0, 0.55)',
    },
  },
  {
    id: 'amoled-black',
    name: 'AMOLED Black',
    mode: 'dark',
    colors: {
      bgPrimary: '#000000',
      bgSecondary: '#09090b',
      bgTertiary: '#141417',
      bgHover: '#1d1d22',
      bgActive: '#262630',
      textPrimary: '#fafafa',
      textSecondary: '#a1a1aa',
      textMuted: '#63636e',
      border: '#222228',
      borderSubtle: '#141418',
      accent: '#38bdf8',
      accentSoft: 'rgba(56, 189, 248, 0.16)',
      accentText: '#000000',
      danger: '#f43f5e',
      success: '#22c55e',
      warning: '#f59e0b',
      shadow: '0 12px 36px rgba(0, 0, 0, 0.75)',
    },
  },
];

export const ACCENT_SWATCHES = [
  '#6366f1', // Indigo
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#0ea5e9', // Sky
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ef4444', // Rose/Red
  '#14b8a6', // Teal
  '#c26d38', // Terracotta
];

export const DEFAULT_LAYOUT: UiLayoutConfig = {
  sidebarPosition: 'left',
  sidebarWidth: 272,
  cornerRadius: 'rounded',
  showStatusBar: true,
  showPomodoro: true,
  showQuickCapture: true,
  showReminders: true,
  showSidebarViews: true,
};

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  themeId: 'midnight-dark',
  accentOverride: null,
  fontFamily: 'sans',
  fontSize: 16,
  lineHeight: 1.7,
  pageWidth: 'standard',
  density: 'comfortable',
  customCss: '',
  language: 'tr',
  layout: DEFAULT_LAYOUT,
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(99, 102, 241, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveTheme(
  themeId: string,
  customThemes: ThemePreset[] = []
): ThemePreset {
  if (themeId === 'system') {
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    return BUILTIN_THEMES.find((t) => t.id === (prefersDark ? 'midnight-dark' : 'pure-light'))!;
  }
  return (
    customThemes.find((t) => t.id === themeId) ??
    BUILTIN_THEMES.find((t) => t.id === themeId) ??
    BUILTIN_THEMES.find((t) => t.id === 'midnight-dark')!
  );
}

export function applyAppearanceToDocument(
  settings: AppearanceSettings,
  customThemes: ThemePreset[] = []
): void {
  const theme = resolveTheme(settings.themeId, customThemes);
  const root = document.documentElement;
  const c = theme.colors;
  const layout = { ...DEFAULT_LAYOUT, ...(settings.layout ?? {}) };

  const accent = settings.accentOverride || c.accent;
  const accentSoft = settings.accentOverride ? hexToRgba(settings.accentOverride, 0.16) : c.accentSoft;

  root.dataset.theme = theme.id;
  root.dataset.mode = theme.mode;
  root.dataset.density = settings.density;
  root.dataset.radius = layout.cornerRadius;
  root.style.colorScheme = theme.mode;

  root.style.setProperty('--bg-primary', c.bgPrimary);
  root.style.setProperty('--bg-secondary', c.bgSecondary);
  root.style.setProperty('--bg-tertiary', c.bgTertiary);
  root.style.setProperty('--bg-hover', c.bgHover);
  root.style.setProperty('--bg-active', c.bgActive);
  root.style.setProperty('--text-primary', c.textPrimary);
  root.style.setProperty('--text-secondary', c.textSecondary);
  root.style.setProperty('--text-muted', c.textMuted);
  root.style.setProperty('--border', c.border);
  root.style.setProperty('--border-subtle', c.borderSubtle);
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-soft', accentSoft);
  root.style.setProperty('--accent-text', c.accentText);
  root.style.setProperty('--danger', c.danger);
  root.style.setProperty('--success', c.success);
  root.style.setProperty('--warning', c.warning);
  root.style.setProperty('--shadow', c.shadow);

  const fontMap = {
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    serif: "'Newsreader', Georgia, Cambria, serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
  };
  root.style.setProperty('--editor-font', fontMap[settings.fontFamily]);
  root.style.setProperty('--editor-font-size', `${settings.fontSize}px`);
  root.style.setProperty('--editor-line-height', String(settings.lineHeight));

  const widthMap = {
    narrow: '680px',
    standard: '860px',
    full: '100%',
  };
  root.style.setProperty('--page-max-width', widthMap[settings.pageWidth]);

  // Apply custom CSS cleanly
  let styleEl = document.getElementById('omninote-custom-css') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'omninote-custom-css';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = settings.customCss || '';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', c.bgSecondary);
  }
}
