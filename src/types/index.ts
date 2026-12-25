export type Language = 'tr' | 'en' | 'de';

export type NoteType =
  | 'note'
  | 'folder'
  | 'canvas'
  | 'pdf'
  | 'word'
  | 'spreadsheet'
  | 'presentation'
  | 'image'
  | 'video'
  | 'code';

export type NoteStatus = 'todo' | 'in-progress' | 'done';
export type NotePriority = 'low' | 'medium' | 'high';

export interface Workspace {
  id: string;
  name: string;
  icon: string;
  color: string;
  defaultThemeId?: string;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface Note {
  id: string;
  workspaceId: string;
  parentId: string | null;
  type: NoteType;
  title: string;
  icon: string;
  cover: string | null;
  content: string; // HTML (TipTap) or JSON payload for specialized docs
  plainText: string; // For fast full-text search & OCR text
  fileId?: string | null;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  tags: string[];
  status?: NoteStatus;
  priority?: NotePriority;
  dueDate?: string | null; // YYYY-MM-DD
  isFavorite: boolean;
  isPinned: boolean;
  isLocked: boolean;
  encryptedContent?: string | null; // AES-GCM encrypted JSON when locked
  order: number;
  version: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

export interface StoredFile {
  id: string;
  workspaceId: string;
  name: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: number;
  updatedAt: number;
}

export interface NoteSnapshot {
  id: string;
  noteId: string;
  title: string;
  content: string;
  createdAt: number;
}

export interface Habit {
  id: string;
  workspaceId: string;
  name: string;
  icon: string;
  color: string;
  completedDates: string[]; // YYYY-MM-DD[]
  createdAt: number;
}

export interface Flashcard {
  id: string;
  workspaceId: string;
  noteId?: string | null;
  front: string;
  back: string;
  interval: number; // days
  easeFactor: number; // SM-2 default 2.5
  repetitions: number;
  nextReviewAt: number; // timestamp
  createdAt: number;
}

export interface NoteTemplate {
  id: string;
  name: string;
  icon: string;
  description: string;
  content: string;
  isBuiltin?: boolean;
}

export interface ThemeColors {
  bgPrimary: string;
  bgSecondary: string;
  bgTertiary: string;
  bgHover: string;
  bgActive: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderSubtle: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  danger: string;
  success: string;
  warning: string;
  shadow: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  isCustom?: boolean;
  colors: ThemeColors;
}

export type FontFamily = 'sans' | 'serif' | 'mono';
export type PageWidth = 'narrow' | 'standard' | 'full';
export type UiDensity = 'comfortable' | 'compact';
export type SidebarPosition = 'left' | 'right';
export type CornerRadiusStyle = 'sharp' | 'rounded' | 'soft';

export interface UiLayoutConfig {
  sidebarPosition: SidebarPosition;
  sidebarWidth: number; // 220..360
  cornerRadius: CornerRadiusStyle;
  showStatusBar: boolean;
  showPomodoro: boolean;
  showQuickCapture: boolean;
  showReminders: boolean;
  showSidebarViews: boolean;
}

export interface AppearanceSettings {
  themeId: string;
  accentOverride: string | null;
  fontFamily: FontFamily;
  fontSize: number;
  lineHeight: number;
  pageWidth: PageWidth;
  density: UiDensity;
  customCss: string;
  language: Language;
  layout?: UiLayoutConfig;
  backupReminderDays?: number;
  lastBackupAt?: number | null;
  confirmBeforeDelete?: boolean;
  shortcuts?: Record<string, string>;
}

export interface TabItem {
  id: string;
  noteId: string;
}

export type MainViewMode =
  | 'editor'
  | 'trash'
  | 'graph'
  | 'database'
  | 'tasks'
  | 'habits'
  | 'flashcards'
  | 'search';

export type SidebarSection = 'all' | 'favorites' | 'trash' | 'tag';

export interface SpreadsheetCellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  bgColor?: string;
  align?: 'left' | 'center' | 'right';
  numFmt?: 'general' | 'number' | 'currency_try' | 'currency_usd' | 'percent';
}

export interface SpreadsheetSheet {
  name: string;
  rows: string[][];
  styles?: Record<string, SpreadsheetCellStyle>; // key: "r:c"
  colWidths?: Record<number, number>;
  freezeHeader?: boolean;
  condFormat?: 'none' | 'posNeg' | 'heat';
}

export interface SpreadsheetData {
  sheets: SpreadsheetSheet[];
  activeSheet: number;
}

export interface SlideTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSize?: number; // pt
  color?: string;
  fontFamily?: string;
}

export interface SlideTextParagraph {
  text: string;
  runs?: SlideTextRun[];
  bold?: boolean;
  italic?: boolean;
  fontSize?: number; // pt
  color?: string;
  align?: 'left' | 'center' | 'right';
  bullet?: boolean;
  bulletChar?: string;
  level?: number;
}

export interface SlideChartSeries {
  name: string;
  color: string;
  strokeColor?: string;
  dataLabelColor?: string;
  pointColors?: Record<number, string>;
  values: number[];
}

export interface SlideChartData {
  chartType: 'bar' | 'stackedBar' | 'horizontalBar' | 'line' | 'pie';
  title?: string;
  categories: string[];
  series: SlideChartSeries[];
  numFmt?: string;
  showDataLabels?: boolean;
  showStackedTotals?: boolean;
  yMin?: number;
  yMax?: number;
  yMajorUnit?: number;
  plotBgColor?: string;
  plotBorderColor?: string;
  gridlineColor?: string;
}

export interface SlideTableCell {
  text: string;
  bgColor?: string;
  textColor?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  colSpan?: number;
  rowSpan?: number;
  borderColor?: string;
}

export interface SlideElement {
  id: string;
  kind: 'text' | 'image' | 'table' | 'chart' | 'shape';
  x: number; // % 0..100
  y: number; // % 0..100
  w: number; // % 0..100
  h: number; // % 0..100
  rotation?: number; // degrees
  flipH?: boolean;
  flipV?: boolean;
  shapeType?: string;
  shapeAdjusts?: number[];
  paragraphs?: SlideTextParagraph[];
  fillColor?: string;
  fillGradient?: string;
  strokeColor?: string;
  strokeWidth?: number;
  borderRadius?: number;
  valign?: 'top' | 'middle' | 'bottom';
  src?: string;
  tableRows?: SlideTableCell[][];
  colWidths?: number[];
  chart?: SlideChartData;
}

export interface SlideItem {
  id: string;
  title: string;
  body: string;
  notes: string;
  bgColor: string;
  bgImage?: string;
  bgGradient?: string;
  textColor: string;
  imageDataUrl?: string;
  transition?: 'none' | 'fade' | 'slide' | 'zoom';
  elements?: SlideElement[];
}

export interface PresentationData {
  slides: SlideItem[];
  slideWidth?: number; // aspect ratio units (e.g. 960)
  slideHeight?: number; // aspect ratio units (e.g. 720 for 4:3, 540 for 16:9)
}

export interface PdfAnnotation {
  id: string;
  page: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface PdfStroke {
  id: string;
  page: number;
  tool: 'pen' | 'highlighter';
  color: string;
  width: number; // normalized relative to 1000px page width
  points: { x: number; y: number }[]; // 0..1 normalized
}

export interface PdfMetaData {
  annotations: PdfAnnotation[];
  strokes: PdfStroke[];
  rotations: Record<number, number>;
  deletedPages: number[];
  pageOrder?: number[]; // custom 1-indexed order
}

export interface ImageEditData {
  brightness: number;
  contrast: number;
  saturate: number;
  grayscale: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  caption: string;
}

export interface VideoBookmark {
  id: string;
  time: number;
  label: string;
}

export interface VideoMetaData {
  trimStart: number;
  trimEnd: number | null;
  bookmarks: VideoBookmark[];
  notes: string;
}

export interface CodeSandboxData {
  mode: 'web' | 'js';
  html: string;
  css: string;
  js: string;
}

export interface ReminderItem {
  id: string;
  workspaceId: string;
  noteId?: string | null;
  title: string;
  remindAt: number; // timestamp
  fired: boolean;
  createdAt: number;
}

export interface CanvasPoint {
  x: number;
  y: number;
  p?: number; // pressure 0..1
}

export type SamsungBrush =
  | 'fountain'
  | 'calligraphy'
  | 'pencil'
  | 'marker'
  | 'highlighter'
  | 'rect'
  | 'circle'
  | 'arrow'
  | 'line'
  | 'text';

export interface CanvasElement {
  id: string;
  tool: SamsungBrush | 'pen';
  color: string;
  strokeWidth: number;
  points?: CanvasPoint[];
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  text?: string;
}

export interface CanvasNoteCard {
  id: string;
  noteId: string;
  title: string;
  icon: string;
  snippet: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export interface CanvasCardLink {
  id: string;
  fromCardId: string;
  toCardId: string;
}

export interface FavoritePen {
  id: string;
  tool: SamsungBrush;
  color: string;
  strokeWidth: number;
}

export type PaperTemplate = 'dark' | 'blank' | 'lined' | 'grid' | 'dotted';

export interface CanvasData {
  elements: CanvasElement[];
  bgColor: string;
  template?: PaperTemplate;
  cards?: CanvasNoteCard[];
  links?: CanvasCardLink[];
  favoritePens?: FavoritePen[];
}
