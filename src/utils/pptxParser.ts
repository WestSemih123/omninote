import JSZip from 'jszip';
import { convertMetafileToSvgDataUrl, convertMetafileToDataUrl } from 'emf-converter';
import type {
  PresentationData,
  SlideChartData,
  SlideChartSeries,
  SlideElement,
  SlideItem,
  SlideTableCell,
  SlideTextParagraph,
  SlideTextRun,
} from '../types';

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const DEFAULT_CHART_PALETTE = [
  '#b80000',
  '#7f7f7f',
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
];

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function guessImageMime(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/jpeg';
}

function resolveZipPath(baseFilePath: string, relativeTarget: string): string {
  if (relativeTarget.startsWith('/')) return relativeTarget.slice(1);
  const baseParts = baseFilePath.split('/');
  baseParts.pop();
  for (const seg of relativeTarget.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') baseParts.pop();
    else baseParts.push(seg);
  }
  return baseParts.join('/');
}

function getRelsPath(xmlPath: string): string {
  const parts = xmlPath.split('/');
  const file = parts.pop() ?? '';
  return [...parts, '_rels', `${file}.rels`].join('/');
}

type RelMap = Map<string, { target: string; type: string }>;

async function parseRelsMap(zip: JSZip, xmlPath: string, parser: DOMParser): Promise<RelMap> {
  const map: RelMap = new Map();
  const relsPath = getRelsPath(xmlPath);
  const f = zip.files[relsPath];
  if (!f) return map;
  const xml = await f.async('string');
  const doc = parser.parseFromString(xml, 'application/xml');
  const rels = Array.from(doc.getElementsByTagName('Relationship'));
  for (const r of rels) {
    const id = r.getAttribute('Id');
    const target = r.getAttribute('Target');
    const type = r.getAttribute('Type') ?? '';
    if (id && target) {
      map.set(id, { target: resolveZipPath(xmlPath, target), type });
    }
  }
  return map;
}

type ThemeColorMap = Record<string, string>;

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  if (c.length !== 6) return [0, 0, 0];
  return [
    parseInt(c.slice(0, 2), 16),
    parseInt(c.slice(2, 4), 16),
    parseInt(c.slice(4, 6), 16),
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, h) * 255),
    clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function srgbToLinear(c: number): number {
  const s = Math.max(0, Math.min(1, c / 255));
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToSrgb(lin: number): number {
  const l = Math.max(0, Math.min(1, lin));
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(255, s * 255)));
}

function applyColorTransforms(baseHex: string, clrNode: Element): string {
  let [r, g, b] = hexToRgb(baseHex);
  const children = Array.from(clrNode.children);
  if (children.length === 0) return baseHex;

  for (const ch of children) {
    const val = parseInt(ch.getAttribute('val') ?? '0', 10) / 100000;
    if (ch.localName === 'tint') {
      // OOXML ECMA-376: tint operates in linear scRGB space before sRGB encoding
      r = linearToSrgb(srgbToLinear(r) * val + (1 - val));
      g = linearToSrgb(srgbToLinear(g) * val + (1 - val));
      b = linearToSrgb(srgbToLinear(b) * val + (1 - val));
    } else if (ch.localName === 'shade') {
      r = linearToSrgb(srgbToLinear(r) * val);
      g = linearToSrgb(srgbToLinear(g) * val);
      b = linearToSrgb(srgbToLinear(b) * val);
    } else if (ch.localName === 'lumMod') {
      const [h, s, l] = rgbToHsl(r, g, b);
      [r, g, b] = hslToRgb(h, s, Math.max(0, Math.min(1, l * val)));
    } else if (ch.localName === 'lumOff') {
      const [h, s, l] = rgbToHsl(r, g, b);
      [r, g, b] = hslToRgb(h, s, Math.max(0, Math.min(1, l + val)));
    } else if (ch.localName === 'satMod') {
      const [h, s, l] = rgbToHsl(r, g, b);
      [r, g, b] = hslToRgb(h, Math.max(0, Math.min(1, s * val)), l);
    } else if (ch.localName === 'satOff') {
      const [h, s, l] = rgbToHsl(r, g, b);
      [r, g, b] = hslToRgb(h, Math.max(0, Math.min(1, s + val)), l);
    }
  }
  return rgbToHex(r, g, b);
}

const PRESET_COLOR_MAP: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  darkred: '#8b0000',
  crimson: '#dc143c',
  firebrick: '#b22222',
  maroon: '#800000',
  brown: '#a52a2a',
  coral: '#ff7f50',
  tomato: '#ff6347',
  orange: '#ffa500',
  darkorange: '#ff8c00',
  gold: '#ffd700',
  yellow: '#ffff00',
  olive: '#808000',
  green: '#008000',
  darkgreen: '#006400',
  lime: '#00ff00',
  limegreen: '#32cd32',
  forestgreen: '#228b22',
  teal: '#008080',
  cyan: '#00ffff',
  aqua: '#00ffff',
  deepskyblue: '#00bfff',
  skyblue: '#87ceeb',
  steelblue: '#4682b4',
  royalblue: '#4169e1',
  blue: '#0000ff',
  mediumblue: '#0000cd',
  darkblue: '#00008b',
  navy: '#000080',
  indigo: '#4b0082',
  purple: '#800080',
  violet: '#ee82ee',
  magenta: '#ff00ff',
  pink: '#ffc0cb',
  deeppink: '#ff1493',
  gray: '#808080',
  grey: '#808080',
  dkgray: '#a9a9a9',
  darkgray: '#a9a9a9',
  darkgrey: '#a9a9a9',
  dimgray: '#696969',
  dimgrey: '#696969',
  ltgray: '#d3d3d3',
  lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3',
  silver: '#c0c0c0',
  slategray: '#708090',
  slategrey: '#708090',
  dkslategray: '#2f4f4f',
};

function isDarkHex(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

async function parseThemeColors(
  zip: JSZip,
  parser: DOMParser,
  preferredThemePath?: string
): Promise<ThemeColorMap> {
  const colors: ThemeColorMap = {
    dk1: '#000000',
    lt1: '#ffffff',
    dk2: '#1f2937',
    lt2: '#f3f4f6',
    tx1: '#000000',
    tx2: '#374151',
    bg1: '#ffffff',
    bg2: '#f3f4f6',
    accent1: '#b80000',
    accent2: '#4f46e5',
    accent3: '#10b981',
    accent4: '#f59e0b',
    accent5: '#0ea5e9',
    accent6: '#8b5cf6',
    hlink: '#2563eb',
    folHlink: '#7c3aed',
  };

  const themeFile =
    (preferredThemePath && zip.files[preferredThemePath] ? preferredThemePath : undefined) ||
    (zip.files['ppt/theme/theme1.xml'] ? 'ppt/theme/theme1.xml' : undefined) ||
    Object.keys(zip.files).find((p) => /^ppt\/theme\/theme\d+\.xml$/i.test(p));
  if (!themeFile) return colors;

  try {
    const xml = await zip.files[themeFile].async('string');
    const doc = parser.parseFromString(xml, 'application/xml');
    const clrScheme = doc.getElementsByTagNameNS('*', 'clrScheme')[0];
    if (!clrScheme) return colors;
    for (const child of Array.from(clrScheme.children)) {
      const name = child.localName;
      const srgb = child.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val');
      const sys = child.getElementsByTagNameNS('*', 'sysClr')[0]?.getAttribute('lastClr');
      const hex = srgb || sys;
      if (hex) colors[name] = `#${hex}`;
    }
    colors.tx1 = colors.dk1;
    colors.tx2 = colors.dk2;
    colors.bg1 = colors.lt1;
    colors.bg2 = colors.lt2;
  } catch {
    // keep defaults
  }
  return colors;
}

function applyColorMap(baseTheme: ThemeColorMap, doc: Document | null): ThemeColorMap {
  if (!doc) return baseTheme;
  const mapEl =
    doc.getElementsByTagNameNS('*', 'overrideClrMapping')[0] ||
    doc.getElementsByTagNameNS('*', 'clrMap')[0];
  if (!mapEl) return baseTheme;

  const resolved: ThemeColorMap = { ...baseTheme };
  const keys = ['bg1', 'tx1', 'bg2', 'tx2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
  for (const k of keys) {
    const mapped = mapEl.getAttribute(k);
    if (mapped && baseTheme[mapped]) {
      resolved[k] = baseTheme[mapped];
    }
  }
  return resolved;
}

function extractColorFromNode(node: Element | null | undefined, theme: ThemeColorMap): string | undefined {
  if (!node) return undefined;
  const srgbEl = node.localName === 'srgbClr' ? node : node.getElementsByTagNameNS('*', 'srgbClr')[0];
  if (srgbEl) {
    const val = srgbEl.getAttribute('val');
    if (val) return applyColorTransforms(`#${val}`, srgbEl);
  }
  const schemeEl = node.localName === 'schemeClr' ? node : node.getElementsByTagNameNS('*', 'schemeClr')[0];
  if (schemeEl) {
    const val = schemeEl.getAttribute('val');
    if (val && theme[val]) return applyColorTransforms(theme[val], schemeEl);
  }
  const sysEl = node.localName === 'sysClr' ? node : node.getElementsByTagNameNS('*', 'sysClr')[0];
  if (sysEl) {
    const last = sysEl.getAttribute('lastClr');
    if (last) return applyColorTransforms(`#${last}`, sysEl);
  }
  const prstEl = node.localName === 'prstClr' ? node : node.getElementsByTagNameNS('*', 'prstClr')[0];
  if (prstEl) {
    const val = (prstEl.getAttribute('val') ?? '').toLowerCase();
    const mapped = PRESET_COLOR_MAP[val];
    if (mapped) return applyColorTransforms(mapped, prstEl);
  }
  const scrgbEl = node.localName === 'scrgbClr' ? node : node.getElementsByTagNameNS('*', 'scrgbClr')[0];
  if (scrgbEl) {
    const r = Math.round((parseInt(scrgbEl.getAttribute('r') ?? '0', 10) / 100000) * 255);
    const g = Math.round((parseInt(scrgbEl.getAttribute('g') ?? '0', 10) / 100000) * 255);
    const b = Math.round((parseInt(scrgbEl.getAttribute('b') ?? '0', 10) / 100000) * 255);
    return applyColorTransforms(rgbToHex(r, g, b), scrgbEl);
  }
  const hslEl = node.localName === 'hslClr' ? node : node.getElementsByTagNameNS('*', 'hslClr')[0];
  if (hslEl) {
    const h = (parseInt(hslEl.getAttribute('hue') ?? '0', 10) / 60000) / 360;
    const s = parseInt(hslEl.getAttribute('sat') ?? '0', 10) / 100000;
    const l = parseInt(hslEl.getAttribute('lum') ?? '0', 10) / 100000;
    const [r, g, b] = hslToRgb(h, s, l);
    return applyColorTransforms(rgbToHex(r, g, b), hslEl);
  }
  return undefined;
}

function getDirectChild(parent: Element | null | undefined, localName: string): Element | undefined {
  if (!parent) return undefined;
  return Array.from(parent.children).find((c) => c.localName === localName);
}

function extractFillColorFromSpPr(
  spPr: Element | null | undefined,
  theme: ThemeColorMap
): string | undefined {
  if (!spPr) return undefined;
  if (getDirectChild(spPr, 'noFill')) return undefined;
  const solidFill = getDirectChild(spPr, 'solidFill');
  if (solidFill) return extractColorFromNode(solidFill, theme);
  const gradFill = getDirectChild(spPr, 'gradFill');
  if (gradFill) {
    const stops = Array.from(gradFill.getElementsByTagNameNS('*', 'gs'));
    const midStop = stops[Math.floor(stops.length / 2)] || stops[0];
    if (midStop) return extractColorFromNode(midStop, theme);
  }
  const pattFill = getDirectChild(spPr, 'pattFill');
  if (pattFill) {
    const fgClr = getDirectChild(pattFill, 'fgClr');
    if (fgClr) return extractColorFromNode(fgClr, theme);
  }
  return undefined;
}

function extractStrokeColorFromSpPr(
  spPr: Element | null | undefined,
  theme: ThemeColorMap
): string | undefined {
  if (!spPr) return undefined;
  const ln = getDirectChild(spPr, 'ln');
  if (!ln || getDirectChild(ln, 'noFill')) return undefined;
  const solidFill = getDirectChild(ln, 'solidFill');
  return solidFill ? extractColorFromNode(solidFill, theme) : undefined;
}

function deriveOfficePaletteColor(basePalette: string[], colorIndex: number): string {
  const safePalette = basePalette.length > 0 ? basePalette : DEFAULT_CHART_PALETTE;
  const idx = Math.max(0, colorIndex);
  const base = safePalette[idx % safePalette.length];
  const cycle = Math.floor(idx / safePalette.length);
  if (cycle === 0) return base;
  const [r, g, b] = hexToRgb(base);
  const [h, s, l] = rgbToHsl(r, g, b);
  // PowerPoint/Excel cycles darker then lighter variants when series exceed 6 accents
  const adjustedL =
    cycle % 2 === 1 ? Math.max(0.18, l * 0.72) : Math.min(0.86, l + (1 - l) * 0.42);
  const [nr, ng, nb] = hslToRgb(h, s, adjustedL);
  return rgbToHex(nr, ng, nb);
}

function getRelAttr(el: Element | null | undefined, name: 'embed' | 'id' | 'link'): string | null {
  if (!el) return null;
  return el.getAttributeNS(REL_NS, name) || el.getAttribute(`r:${name}`) || el.getAttribute(name);
}

function detectImageKind(bytes: Uint8Array, path: string): { isMetafile: boolean; mime: string } {
  // Check actual magic bytes first so mismatched extensions in PPTX never break images!
  if (bytes.length >= 8) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return { isMetafile: false, mime: 'image/png' };
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { isMetafile: false, mime: 'image/jpeg' };
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return { isMetafile: false, mime: 'image/gif' };
    }
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
      return { isMetafile: false, mime: 'image/bmp' };
    }
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes.length >= 12 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return { isMetafile: false, mime: 'image/webp' };
    }
    // SVG / XML text header
    const head = new TextDecoder('utf-8', { fatal: false })
      .decode(bytes.subarray(0, Math.min(200, bytes.length)))
      .trimStart();
    if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
      return { isMetafile: false, mime: 'image/svg+xml' };
    }
    // EMF (01 00 00 00) / WMF placeable (D7 CD C6 9A) / standard WMF (01 00 09 00) / gzip EMZ/WMZ (1F 8B)
    if (
      (bytes[0] === 0x01 && bytes[1] === 0x00 && bytes[2] === 0x00 && bytes[3] === 0x00) ||
      (bytes[0] === 0xd7 && bytes[1] === 0xcd && bytes[2] === 0xc6 && bytes[3] === 0x9a) ||
      (bytes[0] === 0x01 && bytes[1] === 0x00 && bytes[2] === 0x09 && bytes[3] === 0x00) ||
      (bytes[0] === 0x1f && bytes[1] === 0x8b)
    ) {
      return { isMetafile: true, mime: 'image/x-emf' };
    }
  }
  const lower = path.toLowerCase();
  if (/\.(emf|wmf|emz|wmz)$/i.test(lower)) return { isMetafile: true, mime: 'image/x-emf' };
  return { isMetafile: false, mime: guessImageMime(path) };
}

async function readImageFromRel(zip: JSZip, rels: RelMap, relId: string | null): Promise<string | undefined> {
  if (!relId) return undefined;
  const rel = rels.get(relId);
  if (!rel) return undefined;
  const mediaFile = zip.files[rel.target];
  if (!mediaFile) return undefined;
  const bytes = await mediaFile.async('uint8array');
  const detected = detectImageKind(bytes, rel.target);
  if (detected.isMetafile) {
    try {
      const svgUrl = await convertMetafileToSvgDataUrl(bytes);
      if (svgUrl) return svgUrl;
    } catch {
      try {
        const pngUrl = await convertMetafileToDataUrl(bytes);
        if (pngUrl) return pngUrl;
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
  return `data:${detected.mime};base64,${uint8ToBase64(bytes)}`;
}

interface ParsedBg {
  bgColor?: string;
  bgGradient?: string;
  bgImage?: string;
}

function buildCssGradient(
  gradFill: Element,
  theme: ThemeColorMap
): { fallbackColor?: string; gradient?: string } {
  const gsNodes = Array.from(gradFill.getElementsByTagNameNS('*', 'gs')).sort(
    (a, b) => parseInt(a.getAttribute('pos') ?? '0', 10) - parseInt(b.getAttribute('pos') ?? '0', 10)
  );
  const stops = gsNodes
    .map((gs) => {
      const pos = Math.round(parseInt(gs.getAttribute('pos') ?? '0', 10) / 1000);
      const col = extractColorFromNode(gs, theme);
      return col ? { pos, col, text: `${col} ${pos}%` } : null;
    })
    .filter((s): s is { pos: number; col: string; text: string } => s !== null);

  if (stops.length < 2) {
    return stops[0] ? { fallbackColor: stops[0].col } : {};
  }

  const fallbackColor = stops[stops.length - 1].col || stops[0].col;
  const pathEl = getDirectChild(gradFill, 'path');
  if (pathEl) {
    const fillToRect = getDirectChild(pathEl, 'fillToRect');
    const l = parseInt(fillToRect?.getAttribute('l') ?? '50000', 10);
    const t = parseInt(fillToRect?.getAttribute('t') ?? '50000', 10);
    const r = parseInt(fillToRect?.getAttribute('r') ?? '0', 10);
    const b = parseInt(fillToRect?.getAttribute('b') ?? '0', 10);
    // Center of fillToRect in % (when only l/t are given like l=100000, t=100000 -> corner 100%, 100%)
    const cx = fillToRect?.hasAttribute('r') ? Math.round((l + (100000 - r)) / 2000) : Math.round(l / 1000);
    const cy = fillToRect?.hasAttribute('b') ? Math.round((t + (100000 - b)) / 2000) : Math.round(t / 1000);
    return {
      fallbackColor,
      gradient: `radial-gradient(ellipse farthest-corner at ${cx}% ${cy}%, ${stops.map((s) => s.text).join(', ')})`,
    };
  }

  const linEl = getDirectChild(gradFill, 'lin');
  // OOXML ang: 0 = left-to-right (CSS 90deg), 5400000 (90deg) = top-to-bottom (CSS 180deg)
  const ooxmlDeg = linEl ? parseInt(linEl.getAttribute('ang') ?? '5400000', 10) / 60000 : 90;
  const cssDeg = Math.round((ooxmlDeg + 90) % 360);
  return {
    fallbackColor,
    gradient: `linear-gradient(${cssDeg}deg, ${stops.map((s) => s.text).join(', ')})`,
  };
}

async function extractBackground(
  zip: JSZip,
  doc: Document | null,
  rels: RelMap,
  theme: ThemeColorMap
): Promise<ParsedBg> {
  if (!doc) return {};
  const bg = doc.getElementsByTagNameNS('*', 'bg')[0];
  if (!bg) return {};

  const blipFill = bg.getElementsByTagNameNS('*', 'blipFill')[0];
  if (blipFill) {
    const blip = blipFill.getElementsByTagNameNS('*', 'blip')[0];
    const src = await readImageFromRel(zip, rels, getRelAttr(blip, 'embed'));
    if (src) return { bgImage: src };
  }

  const gradFill = bg.getElementsByTagNameNS('*', 'gradFill')[0];
  if (gradFill) {
    const { fallbackColor, gradient } = buildCssGradient(gradFill, theme);
    if (gradient) {
      return { bgColor: fallbackColor, bgGradient: gradient };
    }
    if (fallbackColor) return { bgColor: fallbackColor };
  }

  const solid = bg.getElementsByTagNameNS('*', 'solidFill')[0];
  if (solid) {
    const col = extractColorFromNode(solid, theme);
    if (col) return { bgColor: col };
  }

  const bgRef = bg.getElementsByTagNameNS('*', 'bgRef')[0];
  if (bgRef) {
    const col = extractColorFromNode(bgRef, theme);
    if (col) return { bgColor: col };
  }

  return {};
}

interface RawBox {
  x: number;
  y: number;
  cx: number;
  cy: number;
  rot?: number;
  flipH?: boolean;
  flipV?: boolean;
}

function getDirectXfrm(node: Element): RawBox | null {
  // Prefer direct spPr/xfrm or xfrm child so group shapes don't grab a descendant's xfrm
  const spPr = Array.from(node.children).find((c) => c.localName === 'spPr' || c.localName === 'grpSpPr');
  const xfrm =
    (spPr ? Array.from(spPr.children).find((c) => c.localName === 'xfrm') : undefined) ||
    Array.from(node.children).find((c) => c.localName === 'xfrm');
  if (!xfrm) return null;

  const off = Array.from(xfrm.children).find((c) => c.localName === 'off');
  const ext = Array.from(xfrm.children).find((c) => c.localName === 'ext');
  if (!off || !ext) return null;

  const x = parseInt(off.getAttribute('x') ?? '0', 10);
  const y = parseInt(off.getAttribute('y') ?? '0', 10);
  const cx = parseInt(ext.getAttribute('cx') ?? '0', 10);
  const cy = parseInt(ext.getAttribute('cy') ?? '0', 10);
  if (cx <= 0 && cy <= 0) return null;
  const rotAttr = xfrm.getAttribute('rot');
  const rot = rotAttr ? Math.round(parseInt(rotAttr, 10) / 60000) : undefined;
  const flipH = xfrm.getAttribute('flipH') === '1' || undefined;
  const flipV = xfrm.getAttribute('flipV') === '1' || undefined;
  return { x, y, cx, cy, rot, flipH, flipV };
}

interface PlaceholderInfo {
  box?: RawBox;
  fontSize?: number;
  bold?: boolean;
  color?: string;
  align?: 'left' | 'center' | 'right';
  bullet?: boolean;
  bulletChar?: string;
}

type PlaceholderMap = Map<string, PlaceholderInfo>;

function phKey(type: string | null, idx: string | null): string[] {
  const keys: string[] = [];
  if (type && idx) keys.push(`${type}:${idx}`);
  if (idx) keys.push(`idx:${idx}`);
  if (type) keys.push(`type:${type}`);
  return keys;
}

function extractLevelStyle(
  lstStyle: Element | null | undefined,
  level: number,
  theme: ThemeColorMap
): Omit<PlaceholderInfo, 'box'> {
  if (!lstStyle) return {};
  const tag = `lvl${Math.min(9, Math.max(1, level + 1))}pPr`;
  const lvl =
    lstStyle.getElementsByTagNameNS('*', tag)[0] ||
    lstStyle.getElementsByTagNameNS('*', 'defPPr')[0];
  if (!lvl) return {};

  const defRPr = lvl.getElementsByTagNameNS('*', 'defRPr')[0];
  const sz = defRPr?.getAttribute('sz');
  const boldAttr = defRPr?.getAttribute('b');
  const color = extractColorFromNode(defRPr?.getElementsByTagNameNS('*', 'solidFill')[0], theme);
  const algn = lvl.getAttribute('algn');
  const align = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'l' ? 'left' : undefined;
  const buNone = lvl.getElementsByTagNameNS('*', 'buNone').length > 0;
  const buCharEl = lvl.getElementsByTagNameNS('*', 'buChar')[0];
  const buAuto = lvl.getElementsByTagNameNS('*', 'buAutoNum').length > 0;

  return {
    fontSize: sz ? Math.round(parseInt(sz, 10) / 100) : undefined,
    bold: boldAttr === '1' ? true : boldAttr === '0' ? false : undefined,
    color,
    align,
    bullet: buNone ? false : buCharEl || buAuto ? true : undefined,
    bulletChar: buCharEl?.getAttribute('char') ?? undefined,
  };
}

function collectPlaceholders(doc: Document | null, theme: ThemeColorMap, into: PlaceholderMap): void {
  if (!doc) return;
  const shapes = Array.from(doc.getElementsByTagNameNS('*', 'sp'));
  for (const sp of shapes) {
    const ph = sp.getElementsByTagNameNS('*', 'ph')[0];
    if (!ph) continue;
    const type = ph.getAttribute('type');
    const idx = ph.getAttribute('idx');
    const box = getDirectXfrm(sp) ?? undefined;
    const lstStyle = sp.getElementsByTagNameNS('*', 'lstStyle')[0];
    const style = extractLevelStyle(lstStyle, 0, theme);

    for (const k of phKey(type, idx)) {
      const prev = into.get(k) ?? {};
      into.set(k, {
        box: prev.box ?? box,
        fontSize: prev.fontSize ?? style.fontSize,
        bold: prev.bold ?? style.bold,
        color: prev.color ?? style.color,
        align: prev.align ?? style.align,
        bullet: prev.bullet ?? style.bullet,
        bulletChar: prev.bulletChar ?? style.bulletChar,
      });
    }
  }
}

interface MasterTextStyles {
  titleStyle: Omit<PlaceholderInfo, 'box'>;
  bodyStyle: Omit<PlaceholderInfo, 'box'>;
  otherStyle: Omit<PlaceholderInfo, 'box'>;
}

function parseMasterTextStyles(masterDoc: Document | null, theme: ThemeColorMap): MasterTextStyles {
  if (!masterDoc) return { titleStyle: {}, bodyStyle: {}, otherStyle: {} };
  const txStyles = masterDoc.getElementsByTagNameNS('*', 'txStyles')[0];
  if (!txStyles) return { titleStyle: {}, bodyStyle: {}, otherStyle: {} };
  return {
    titleStyle: extractLevelStyle(txStyles.getElementsByTagNameNS('*', 'titleStyle')[0], 0, theme),
    bodyStyle: extractLevelStyle(txStyles.getElementsByTagNameNS('*', 'bodyStyle')[0], 0, theme),
    otherStyle: extractLevelStyle(txStyles.getElementsByTagNameNS('*', 'otherStyle')[0], 0, theme),
  };
}

// Parse Table Styles from ppt/tableStyles.xml
interface TableStylePalette {
  headerBg?: string;
  headerText?: string;
  band1Bg?: string;
  band2Bg?: string;
  wholeBg?: string;
  textColor?: string;
}

async function parseTableStyles(
  zip: JSZip,
  parser: DOMParser,
  theme: ThemeColorMap
): Promise<Map<string, TableStylePalette>> {
  const map = new Map<string, TableStylePalette>();
  const f = zip.files['ppt/tableStyles.xml'];
  if (!f) return map;
  try {
    const doc = parser.parseFromString(await f.async('string'), 'application/xml');
    const styles = Array.from(doc.getElementsByTagNameNS('*', 'tblStyle'));
    for (const st of styles) {
      const id = st.getAttribute('styleId');
      if (!id) continue;
      const getPartBg = (tag: string) =>
        extractColorFromNode(st.getElementsByTagNameNS('*', tag)[0]?.getElementsByTagNameNS('*', 'fill')[0], theme);
      const getPartTx = (tag: string) =>
        extractColorFromNode(st.getElementsByTagNameNS('*', tag)[0]?.getElementsByTagNameNS('*', 'tcTxStyle')[0], theme);
      map.set(id, {
        headerBg: getPartBg('firstRow'),
        headerText: getPartTx('firstRow'),
        band1Bg: getPartBg('band1H'),
        band2Bg: getPartBg('band2H'),
        wholeBg: getPartBg('wholeTbl'),
        textColor: getPartTx('wholeTbl'),
      });
    }
  } catch {
    // ignore
  }
  return map;
}

async function parseChartColorStyle(
  zip: JSZip,
  chartPath: string,
  parser: DOMParser,
  theme: ThemeColorMap
): Promise<string[]> {
  try {
    const rels = await parseRelsMap(zip, chartPath, parser);
    for (const rel of rels.values()) {
      if (rel.type.includes('chartColorStyle') && zip.files[rel.target]) {
        const xml = await zip.files[rel.target].async('string');
        const doc = parser.parseFromString(xml, 'application/xml');
        const csRoot = doc.documentElement;
        const colors: string[] = [];
        for (const ch of Array.from(csRoot.children)) {
          if (
            ch.localName === 'srgbClr' ||
            ch.localName === 'schemeClr' ||
            ch.localName === 'prstClr' ||
            ch.localName === 'scrgbClr' ||
            ch.localName === 'sysClr'
          ) {
            const col = extractColorFromNode(ch, theme);
            if (col) colors.push(col);
          }
        }
        if (colors.length > 0) return colors;
      }
    }
  } catch {
    // ignore missing or malformed color style
  }
  return [];
}

async function parseChartXml(
  zip: JSZip,
  chartPath: string,
  parser: DOMParser,
  theme: ThemeColorMap
): Promise<SlideChartData | null> {
  const file = zip.files[chartPath];
  if (!file) return null;
  try {
    const xml = await file.async('string');
    const doc = parser.parseFromString(xml, 'application/xml');

    // Respect optional <c:clrMapOvr> inside chart.xml and optional Office 2013+ colors*.xml
    const chartTheme = applyColorMap(theme, doc);
    const colorStylePalette = await parseChartColorStyle(zip, chartPath, parser, chartTheme);
    const accentPalette =
      colorStylePalette.length > 0
        ? colorStylePalette
        : [
            chartTheme.accent1,
            chartTheme.accent2,
            chartTheme.accent3,
            chartTheme.accent4,
            chartTheme.accent5,
            chartTheme.accent6,
          ].filter(Boolean);

    const titleNode = doc.getElementsByTagNameNS('*', 'title')[0];
    const title = titleNode
      ? Array.from(titleNode.getElementsByTagNameNS('*', 't'))
          .map((t) => t.textContent ?? '')
          .join('')
          .trim()
      : undefined;

    let chartType: SlideChartData['chartType'] = 'bar';
    const barChart = doc.getElementsByTagNameNS('*', 'barChart')[0];
    const bar3DChart = doc.getElementsByTagNameNS('*', 'bar3DChart')[0];
    const activeBar = barChart || bar3DChart;

    if (
      doc.getElementsByTagNameNS('*', 'pieChart').length > 0 ||
      doc.getElementsByTagNameNS('*', 'pie3DChart').length > 0
    ) {
      chartType = 'pie';
    } else if (
      !activeBar &&
      (doc.getElementsByTagNameNS('*', 'lineChart').length > 0 ||
        doc.getElementsByTagNameNS('*', 'areaChart').length > 0)
    ) {
      chartType = 'line';
    } else if (activeBar) {
      const barDir = activeBar.getElementsByTagNameNS('*', 'barDir')[0]?.getAttribute('val');
      const grouping = activeBar.getElementsByTagNameNS('*', 'grouping')[0]?.getAttribute('val');
      if (barDir === 'bar') {
        chartType = 'horizontalBar';
      } else if (grouping === 'stacked' || grouping === 'percentStacked') {
        chartType = 'stackedBar';
      } else {
        chartType = 'bar';
      }
    }

    // Read plotArea background/border & Y-axis scaling / gridline color / number format
    const plotArea = doc.getElementsByTagNameNS('*', 'plotArea')[0];
    const plotSpPr = getDirectChild(plotArea, 'spPr');
    const plotBgColor = extractFillColorFromSpPr(plotSpPr, chartTheme);
    const plotBorderColor = extractStrokeColorFromSpPr(plotSpPr, chartTheme);

    const valAx = doc.getElementsByTagNameNS('*', 'valAx')[0];
    const gridSpPr = getDirectChild(valAx?.getElementsByTagNameNS('*', 'majorGridlines')[0], 'spPr');
    const gridlineColor = extractStrokeColorFromSpPr(gridSpPr, chartTheme);

    const numFmt =
      valAx?.getElementsByTagNameNS('*', 'numFmt')[0]?.getAttribute('formatCode') ||
      doc.getElementsByTagNameNS('*', 'numFmt')[0]?.getAttribute('formatCode') ||
      undefined;
    const minStr = valAx?.getElementsByTagNameNS('*', 'min')[0]?.getAttribute('val');
    const maxStr = valAx?.getElementsByTagNameNS('*', 'max')[0]?.getAttribute('val');
    const unitStr = valAx?.getElementsByTagNameNS('*', 'majorUnit')[0]?.getAttribute('val');
    const yMin = minStr ? parseFloat(minStr) : undefined;
    const yMax = maxStr ? parseFloat(maxStr) : undefined;
    const yMajorUnit = unitStr ? parseFloat(unitStr) : undefined;

    const dLbls = doc.getElementsByTagNameNS('*', 'dLbls')[0];
    const showDataLabels = dLbls
      ? dLbls.getElementsByTagNameNS('*', 'showVal')[0]?.getAttribute('val') !== '0'
      : true;

    const serNodes = Array.from(doc.getElementsByTagNameNS('*', 'ser'));
    let categories: string[] = [];
    const parsedSeries: { order: number; ser: SlideChartSeries }[] = [];

    serNodes.forEach((ser, loopIdx) => {
      const idxEl = getDirectChild(ser, 'idx');
      const orderEl = getDirectChild(ser, 'order');
      const colorIdx = idxEl ? parseInt(idxEl.getAttribute('val') ?? String(loopIdx), 10) : loopIdx;
      const orderVal = orderEl ? parseInt(orderEl.getAttribute('val') ?? String(loopIdx), 10) : loopIdx;

      const txNode = getDirectChild(ser, 'tx');
      const name =
        txNode?.getElementsByTagNameNS('*', 'v')[0]?.textContent?.trim() ||
        `Series ${loopIdx + 1}`;

      // IMPORTANT: Inspect ONLY the direct <c:spPr> child of <c:ser>, and ONLY direct fill (not <a:ln> border)!
      const directSpPr = getDirectChild(ser, 'spPr');
      const explicitFill = extractFillColorFromSpPr(directSpPr, chartTheme);
      const strokeColor = extractStrokeColorFromSpPr(directSpPr, chartTheme);
      const color =
        explicitFill ||
        deriveOfficePaletteColor(
          accentPalette.length > 0 ? accentPalette : DEFAULT_CHART_PALETTE,
          Number.isNaN(colorIdx) ? loopIdx : colorIdx
        );

      // Extract per-point <c:dPt> color overrides (e.g. highlighted or negative bars / pie slices)
      const pointColors: Record<number, string> = {};
      for (const ch of Array.from(ser.children)) {
        if (ch.localName === 'dPt') {
          const ptIdxStr = getDirectChild(ch, 'idx')?.getAttribute('val');
          const ptSpPr = getDirectChild(ch, 'spPr');
          const ptCol = extractFillColorFromSpPr(ptSpPr, chartTheme);
          if (ptIdxStr !== null && ptIdxStr !== undefined && ptCol) {
            const ptIdx = parseInt(ptIdxStr, 10);
            if (!Number.isNaN(ptIdx)) pointColors[ptIdx] = ptCol;
          }
        }
      }

      // Extract series data label text color if specified
      const serDLbls = getDirectChild(ser, 'dLbls');
      const dLblDefRPr = serDLbls?.getElementsByTagNameNS('*', 'defRPr')[0];
      const dataLabelColor = extractColorFromNode(
        dLblDefRPr ? getDirectChild(dLblDefRPr, 'solidFill') : undefined,
        chartTheme
      );

      // Support both standard c:strRef/c:numRef AND multi-level c:multiLvlStrRef (e.g. "2012\n(Proj)")
      if (categories.length === 0) {
        const catNode = getDirectChild(ser, 'cat');
        if (catNode) {
          const lvls = Array.from(catNode.getElementsByTagNameNS('*', 'lvl'));
          if (lvls.length > 0) {
            const perLevel = lvls.map((lvl) => {
              const map = new Map<number, string>();
              for (const pt of Array.from(lvl.getElementsByTagNameNS('*', 'pt'))) {
                const pi = parseInt(pt.getAttribute('idx') ?? '0', 10);
                const pv = pt.getElementsByTagNameNS('*', 'v')[0]?.textContent?.trim() ?? '';
                map.set(pi, pv);
              }
              return map;
            });
            const maxIdx = Math.max(0, ...perLevel.flatMap((m) => Array.from(m.keys())));
            const merged: string[] = [];
            for (let k = 0; k <= maxIdx; k++) {
              const parts = perLevel
                .map((m) => m.get(k) ?? '')
                .filter(Boolean)
                .reverse();
              merged.push(parts.join('\n'));
            }
            categories = merged;
          } else {
            const pts = Array.from(catNode.getElementsByTagNameNS('*', 'pt')).sort(
              (a, b) =>
                parseInt(a.getAttribute('idx') ?? '0', 10) -
                parseInt(b.getAttribute('idx') ?? '0', 10)
            );
            categories = pts.map(
              (pt) => pt.getElementsByTagNameNS('*', 'v')[0]?.textContent?.trim() ?? ''
            );
          }
        }
      }

      const valNode = getDirectChild(ser, 'val');
      const values: number[] = [];
      if (valNode) {
        const pts = Array.from(valNode.getElementsByTagNameNS('*', 'pt'));
        const maxIdx = Math.max(
          categories.length - 1,
          ...pts.map((pt) => parseInt(pt.getAttribute('idx') ?? '0', 10))
        );
        for (let k = 0; k <= maxIdx; k++) values.push(0);
        for (const pt of pts) {
          const i = parseInt(pt.getAttribute('idx') ?? '0', 10);
          const v = parseFloat(pt.getElementsByTagNameNS('*', 'v')[0]?.textContent ?? '0');
          if (!Number.isNaN(v)) values[i] = v;
        }
      }

      if (values.length > 0) {
        parsedSeries.push({
          order: Number.isNaN(orderVal) ? loopIdx : orderVal,
          ser: {
            name,
            color,
            strokeColor,
            dataLabelColor,
            pointColors: Object.keys(pointColors).length > 0 ? pointColors : undefined,
            values,
          },
        });
      }
    });

    parsedSeries.sort((a, b) => a.order - b.order);
    const series = parsedSeries.map((p) => p.ser);

    if (series.length === 0) return null;
    if (categories.length === 0) {
      categories = series[0].values.map((_, i) => String(i + 1));
    }

    return {
      chartType,
      title,
      categories,
      series,
      numFmt,
      showDataLabels,
      showStackedTotals: chartType === 'stackedBar',
      yMin,
      yMax,
      yMajorUnit,
      plotBgColor,
      plotBorderColor,
      gridlineColor,
    };
  } catch {
    return null;
  }
}

function parseTableNode(
  tbl: Element,
  theme: ThemeColorMap,
  defaultTextColor: string,
  tableStyles: Map<string, TableStylePalette>
): { rows: SlideTableCell[][]; colWidths?: number[] } {
  const tblPr = tbl.getElementsByTagNameNS('*', 'tblPr')[0];
  const styleId = tblPr?.getElementsByTagNameNS('*', 'tableStyleId')[0]?.textContent?.trim() ?? '';
  const palette = tableStyles.get(styleId);
  const firstRowEnabled = tblPr?.getAttribute('firstRow') !== '0';
  const bandRowEnabled = tblPr?.getAttribute('bandRow') !== '0';

  // Column widths from a:tblGrid/a:gridCol/@w
  const gridCols = Array.from(tbl.getElementsByTagNameNS('*', 'gridCol')).map((c) =>
    parseInt(c.getAttribute('w') ?? '1', 10)
  );
  const totalGridW = gridCols.reduce((a, b) => a + b, 0);
  const colWidths =
    totalGridW > 0 ? gridCols.map((w) => Number(((w / totalGridW) * 100).toFixed(2))) : undefined;

  const rows: SlideTableCell[][] = [];
  const trNodes = Array.from(tbl.getElementsByTagNameNS('*', 'tr'));

  trNodes.forEach((tr, ri) => {
    const row: SlideTableCell[] = [];
    const tcNodes = Array.from(tr.getElementsByTagNameNS('*', 'tc'));
    for (const tc of tcNodes) {
      if (tc.getAttribute('hMerge') === '1' || tc.getAttribute('vMerge') === '1') {
        continue;
      }
      const colSpan = parseInt(tc.getAttribute('gridSpan') ?? '1', 10) || 1;
      const rowSpan = parseInt(tc.getAttribute('rowSpan') ?? '1', 10) || 1;

      const text = Array.from(tc.getElementsByTagNameNS('*', 't'))
        .map((t) => t.textContent ?? '')
        .join('')
        .trim();

      const tcPr = tc.getElementsByTagNameNS('*', 'tcPr')[0];
      const inlineBg = extractColorFromNode(
        tcPr?.getElementsByTagNameNS('*', 'solidFill')[0],
        theme
      );

      let bgColor = inlineBg;
      if (!bgColor) {
        if (ri === 0 && firstRowEnabled) {
          bgColor = palette?.headerBg || theme.accent1 || '#b80000';
        } else if (bandRowEnabled) {
          bgColor = ri % 2 === 1 ? palette?.band1Bg || '#e8cccc' : palette?.band2Bg || '#f4e6e6';
        } else {
          bgColor = palette?.wholeBg || '#ffffff';
        }
      }

      const rPr = tc.getElementsByTagNameNS('*', 'rPr')[0];
      const inlineTx = extractColorFromNode(
        rPr?.getElementsByTagNameNS('*', 'solidFill')[0],
        theme
      );
      const textColor =
        inlineTx ||
        (ri === 0 && firstRowEnabled
          ? palette?.headerText || (isDarkHex(bgColor) ? '#ffffff' : '#111827')
          : isDarkHex(bgColor)
            ? '#ffffff'
            : palette?.textColor || defaultTextColor);

      const pPr = tc.getElementsByTagNameNS('*', 'pPr')[0];
      const algn = pPr?.getAttribute('algn');
      const align: 'left' | 'center' | 'right' =
        algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left';
      const bold = rPr?.getAttribute('b') === '1' || (ri === 0 && firstRowEnabled);

      row.push({ text, bgColor, textColor, bold, align, colSpan, rowSpan });
    }
    if (row.length > 0) rows.push(row);
  });

  return { rows, colWidths };
}

interface CoordTransform {
  // Maps raw EMU coords in current coordinate space -> slide % (0..100)
  toPercent: (box: RawBox) => {
    x: number;
    y: number;
    w: number;
    h: number;
    rotation?: number;
    flipH?: boolean;
    flipV?: boolean;
  };
}

function makeRootTransform(slideCx: number, slideCy: number): CoordTransform {
  return {
    toPercent: (b) => ({
      x: (b.x / slideCx) * 100,
      y: (b.y / slideCy) * 100,
      w: (b.cx / slideCx) * 100,
      h: (b.cy / slideCy) * 100,
      rotation: b.rot,
      flipH: b.flipH,
      flipV: b.flipV,
    }),
  };
}

function makeGroupTransform(
  parent: CoordTransform,
  grpBox: RawBox,
  chOffX: number,
  chOffY: number,
  chExtCx: number,
  chExtCy: number
): CoordTransform {
  const gPct = parent.toPercent(grpBox);
  const safeCx = Math.max(1, chExtCx);
  const safeCy = Math.max(1, chExtCy);
  return {
    toPercent: (b) => ({
      x: gPct.x + ((b.x - chOffX) / safeCx) * gPct.w,
      y: gPct.y + ((b.y - chOffY) / safeCy) * gPct.h,
      w: (b.cx / safeCx) * gPct.w,
      h: (b.cy / safeCy) * gPct.h,
      rotation: b.rot,
      flipH: b.flipH,
      flipV: b.flipV,
    }),
  };
}

function lookupPlaceholder(
  phEl: Element | null | undefined,
  placeholders: PlaceholderMap
): PlaceholderInfo | undefined {
  if (!phEl) return undefined;
  const type = phEl.getAttribute('type');
  const idx = phEl.getAttribute('idx');
  for (const k of phKey(type, idx)) {
    if (placeholders.has(k)) return placeholders.get(k);
  }
  return undefined;
}

async function walkContainerNodes(
  nodes: Element[],
  zip: JSZip,
  rels: RelMap,
  transform: CoordTransform,
  theme: ThemeColorMap,
  defaultTextColor: string,
  placeholders: PlaceholderMap,
  masterStyles: MasterTextStyles,
  tableStyles: Map<string, TableStylePalette>,
  parser: DOMParser,
  skipPlaceholders: boolean
): Promise<SlideElement[]> {
  const elements: SlideElement[] = [];

  for (const child of nodes) {
    const tag = child.localName;

    // 0. AlternateContent (mc:AlternateContent -> Choice / Fallback — often wraps Charts & OLE!)
    if (tag === 'AlternateContent') {
      const choice = Array.from(child.children).find((c) => c.localName === 'Choice');
      const fallback = Array.from(child.children).find((c) => c.localName === 'Fallback');
      let parsed: SlideElement[] = [];
      if (choice) {
        parsed = await walkContainerNodes(
          Array.from(choice.children),
          zip,
          rels,
          transform,
          theme,
          defaultTextColor,
          placeholders,
          masterStyles,
          tableStyles,
          parser,
          skipPlaceholders
        );
      }
      if (parsed.length === 0 && fallback) {
        parsed = await walkContainerNodes(
          Array.from(fallback.children),
          zip,
          rels,
          transform,
          theme,
          defaultTextColor,
          placeholders,
          masterStyles,
          tableStyles,
          parser,
          skipPlaceholders
        );
      }
      elements.push(...parsed);
      continue;
    }

    // 1. Grouped Shapes (p:grpSp) — CRITICAL for logos, callouts, diagrams!
    if (tag === 'grpSp') {
      const grpBox = getDirectXfrm(child);
      const grpSpPr = Array.from(child.children).find((c) => c.localName === 'grpSpPr');
      const xfrm = grpSpPr ? Array.from(grpSpPr.children).find((c) => c.localName === 'xfrm') : undefined;
      const chOff = xfrm ? Array.from(xfrm.children).find((c) => c.localName === 'chOff') : undefined;
      const chExt = xfrm ? Array.from(xfrm.children).find((c) => c.localName === 'chExt') : undefined;

      const subTransform =
        grpBox && chOff && chExt
          ? makeGroupTransform(
              transform,
              grpBox,
              parseInt(chOff.getAttribute('x') ?? '0', 10),
              parseInt(chOff.getAttribute('y') ?? '0', 10),
              parseInt(chExt.getAttribute('cx') ?? String(grpBox.cx), 10),
              parseInt(chExt.getAttribute('cy') ?? String(grpBox.cy), 10)
            )
          : transform;

      const inner = await walkContainerNodes(
        Array.from(child.children),
        zip,
        rels,
        subTransform,
        theme,
        defaultTextColor,
        placeholders,
        masterStyles,
        tableStyles,
        parser,
        skipPlaceholders
      );
      elements.push(...inner);
      continue;
    }

    // 2. Images (p:pic)
    if (tag === 'pic') {
      const phEl = child.getElementsByTagNameNS('*', 'ph')[0];
      if (skipPlaceholders && phEl) continue;
      const phInfo = lookupPlaceholder(phEl, placeholders);
      const rawBox = getDirectXfrm(child) || phInfo?.box;
      if (!rawBox) continue;

      const blip = child.getElementsByTagNameNS('*', 'blip')[0];
      const src = await readImageFromRel(zip, rels, getRelAttr(blip, 'embed'));
      if (!src) continue;
      elements.push({
        id: crypto.randomUUID(),
        kind: 'image',
        ...transform.toPercent(rawBox),
        src,
      });
      continue;
    }

    // 3. GraphicFrames: Tables (a:tbl), Charts (c:chart), & OLE Objects (p:oleObj)
    if (tag === 'graphicFrame') {
      const phEl = child.getElementsByTagNameNS('*', 'ph')[0];
      const phInfo = lookupPlaceholder(phEl, placeholders);
      const rawBox = getDirectXfrm(child) || phInfo?.box;
      if (!rawBox) continue;
      const pctBox = transform.toPercent(rawBox);

      // 3a. Table
      const tbl = child.getElementsByTagNameNS('*', 'tbl')[0];
      if (tbl) {
        const { rows, colWidths } = parseTableNode(tbl, theme, defaultTextColor, tableStyles);
        if (rows.length > 0) {
          elements.push({
            id: crypto.randomUUID(),
            kind: 'table',
            ...pctBox,
            tableRows: rows,
            colWidths,
          });
        }
        continue;
      }

      // 3b. OOXML Chart
      const chartEl = child.getElementsByTagNameNS('*', 'chart')[0];
      if (chartEl) {
        const rId = getRelAttr(chartEl, 'id');
        if (rId && rels.has(rId)) {
          const chartData = await parseChartXml(zip, rels.get(rId)!.target, parser, theme);
          if (chartData) {
            elements.push({
              id: crypto.randomUUID(),
              kind: 'chart',
              ...pctBox,
              chart: chartData,
            });
            continue;
          }
        }
      }

      // 3c. Embedded OLE Object (e.g. legacy Excel/MS Graph Chart preview image!)
      const olePic = child.getElementsByTagNameNS('*', 'pic')[0];
      if (olePic) {
        const blip = olePic.getElementsByTagNameNS('*', 'blip')[0];
        const src = await readImageFromRel(zip, rels, getRelAttr(blip, 'embed'));
        if (src) {
          elements.push({
            id: crypto.randomUUID(),
            kind: 'image',
            ...pctBox,
            src,
          });
        }
      }
      continue;
    }

    // 4. Shapes, Connectors & TextBoxes (p:sp, p:cxnSp)
    if (tag === 'sp' || tag === 'cxnSp') {
      const phEl = child.getElementsByTagNameNS('*', 'ph')[0];
      if (skipPlaceholders && phEl) continue;

      const phType = phEl?.getAttribute('type') ?? '';
      // Skip automatic empty footer/slide-number placeholders
      if (phType === 'sldNum' || phType === 'dt' || phType === 'ftr') continue;

      const phInfo = lookupPlaceholder(phEl, placeholders);
      const rawBox = getDirectXfrm(child) || phInfo?.box;
      if (!rawBox) continue;
      const pctBox = transform.toPercent(rawBox);

      const spPr = getDirectChild(child, 'spPr');
      const styleEl = getDirectChild(child, 'style');

      // IMPORTANT: Check ONLY direct fill children of <p:spPr> so <a:ln><a:noFill/> never wipes shape fill!
      const directNoFill = Boolean(getDirectChild(spPr, 'noFill'));
      const directGradFill = getDirectChild(spPr, 'gradFill');
      let fillColor: string | undefined;
      let fillGradient: string | undefined;

      if (!directNoFill) {
        if (directGradFill) {
          const g = buildCssGradient(directGradFill, theme);
          fillColor = g.fallbackColor;
          fillGradient = g.gradient;
        } else {
          fillColor = extractFillColorFromSpPr(spPr, theme);
        }
        // Fallback to <p:style>/<a:fillRef idx="1+"> when spPr doesn't specify explicit fill or noFill!
        if (!fillColor && !fillGradient && styleEl && tag === 'sp') {
          const fillRef = getDirectChild(styleEl, 'fillRef');
          const fillIdx = parseInt(fillRef?.getAttribute('idx') ?? '0', 10);
          if (fillRef && fillIdx > 0) {
            fillColor = extractColorFromNode(fillRef, theme);
          }
        }
      }

      // Stroke: check direct <a:ln> first (respecting <a:ln><a:noFill/>), then fallback to <p:style>/<a:lnRef>
      const directLn = getDirectChild(spPr, 'ln');
      let strokeColor: string | undefined;
      let strokeWidth: number | undefined;
      if (directLn) {
        if (!getDirectChild(directLn, 'noFill')) {
          strokeColor = extractStrokeColorFromSpPr(spPr, theme);
          const wAttr = directLn.getAttribute('w');
          if (wAttr) strokeWidth = Math.max(1, Math.round(parseInt(wAttr, 10) / 12700));
        }
      } else if (styleEl) {
        const lnRef = getDirectChild(styleEl, 'lnRef');
        const lnIdx = parseInt(lnRef?.getAttribute('idx') ?? '0', 10);
        if (lnRef && lnIdx > 0 && tag === 'cxnSp') {
          strokeColor = extractColorFromNode(lnRef, theme);
        }
      }

      // Extract preset geometry (prstGeom: rect, rtTriangle, snip2DiagRect, ellipse, roundRect, line, etc.)
      const prstGeom = getDirectChild(spPr, 'prstGeom');
      const shapeType = prstGeom?.getAttribute('prst') || (tag === 'cxnSp' ? 'line' : undefined);
      const avLst = getDirectChild(prstGeom, 'avLst');
      const shapeAdjusts = avLst
        ? Array.from(avLst.children)
            .filter((g) => g.localName === 'gd')
            .map((g) => {
              const fmla = g.getAttribute('fmla') ?? '';
              const m = /val\s+(-?\d+)/.exec(fmla);
              return m ? parseInt(m[1], 10) / 100000 : NaN;
            })
            .filter((v) => !Number.isNaN(v))
        : undefined;

      // Also check blipFill inside shape! (PowerPoint often fills a shape with an image!)
      const shapeBlipFill = getDirectChild(spPr, 'blipFill');
      if (shapeBlipFill) {
        const blip = shapeBlipFill.getElementsByTagNameNS('*', 'blip')[0];
        const src = await readImageFromRel(zip, rels, getRelAttr(blip, 'embed'));
        if (src) {
          elements.push({
            id: crypto.randomUUID(),
            kind: 'image',
            ...pctBox,
            src,
          });
          continue;
        }
      }

      const txBody = getDirectChild(child, 'txBody');
      const paragraphs: SlideTextParagraph[] = [];

      if (txBody) {
        const bodyPr = txBody.getElementsByTagNameNS('*', 'bodyPr')[0];
        const anchor = bodyPr?.getAttribute('anchor');
        const valign: 'top' | 'middle' | 'bottom' =
          anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';

        const shapeLstStyle = txBody.getElementsByTagNameNS('*', 'lstStyle')[0];
        const isTitlePh = phType === 'title' || phType === 'ctrTitle';
        const isBodyPh = phType === 'body' || phType === 'obj' || phType === 'subTitle';
        const masterFallback = isTitlePh
          ? masterStyles.titleStyle
          : isBodyPh
            ? masterStyles.bodyStyle
            : masterStyles.otherStyle;

        const pNodes = Array.from(txBody.getElementsByTagNameNS('*', 'p'));

        for (const p of pNodes) {
          const pPr = Array.from(p.children).find((c) => c.localName === 'pPr');
          const level = parseInt(pPr?.getAttribute('lvl') ?? '0', 10) || 0;
          const shapeLvl = extractLevelStyle(shapeLstStyle, level, theme);

          const algn = pPr?.getAttribute('algn');
          const align: 'left' | 'center' | 'right' =
            algn === 'ctr'
              ? 'center'
              : algn === 'r'
                ? 'right'
                : algn === 'l'
                  ? 'left'
                  : shapeLvl.align ?? phInfo?.align ?? masterFallback.align ?? 'left';

          const buNone = pPr?.getElementsByTagNameNS('*', 'buNone').length ? true : false;
          const buCharEl = pPr?.getElementsByTagNameNS('*', 'buChar')[0];
          const buAuto = pPr?.getElementsByTagNameNS('*', 'buAutoNum').length ? true : false;
          const bullet = buNone
            ? false
            : buCharEl || buAuto
              ? true
              : shapeLvl.bullet ?? phInfo?.bullet ?? (isBodyPh ? masterFallback.bullet : false) ?? false;
          const bulletChar = buCharEl?.getAttribute('char') ?? shapeLvl.bulletChar ?? phInfo?.bulletChar ?? '•';

          const pDefRPr = pPr?.getElementsByTagNameNS('*', 'defRPr')[0];
          const pDefSz = pDefRPr?.getAttribute('sz');
          const pDefColor = extractColorFromNode(
            pDefRPr?.getElementsByTagNameNS('*', 'solidFill')[0],
            theme
          );

          const baseFontSize =
            (pDefSz ? Math.round(parseInt(pDefSz, 10) / 100) : undefined) ??
            shapeLvl.fontSize ??
            phInfo?.fontSize ??
            masterFallback.fontSize ??
            (isTitlePh ? 30 : 18);

          const baseBold =
            (pDefRPr?.getAttribute('b') === '1'
              ? true
              : pDefRPr?.getAttribute('b') === '0'
                ? false
                : undefined) ??
            shapeLvl.bold ??
            phInfo?.bold ??
            masterFallback.bold ??
            isTitlePh;

          const baseColor =
            pDefColor ??
            shapeLvl.color ??
            phInfo?.color ??
            masterFallback.color ??
            defaultTextColor;

          // Parse inline runs (a:r, a:br, a:fld) preserving mixed colors & styles per run!
          const runs: SlideTextRun[] = [];
          for (const pChild of Array.from(p.children)) {
            if (pChild.localName === 'r' || pChild.localName === 'fld') {
              const tEl = pChild.getElementsByTagNameNS('*', 't')[0];
              const runText = tEl?.textContent ?? '';
              if (!runText) continue;
              const rPr = pChild.getElementsByTagNameNS('*', 'rPr')[0];
              const rSz = rPr?.getAttribute('sz');
              const rBold = rPr?.getAttribute('b');
              const rItalic = rPr?.getAttribute('i');
              const rUnder = rPr?.getAttribute('u');
              const rColor = extractColorFromNode(
                rPr?.getElementsByTagNameNS('*', 'solidFill')[0],
                theme
              );
              runs.push({
                text: runText,
                fontSize: rSz ? Math.round(parseInt(rSz, 10) / 100) : baseFontSize,
                bold: rBold === '1' ? true : rBold === '0' ? false : baseBold,
                italic: rItalic === '1',
                underline: Boolean(rUnder && rUnder !== 'none'),
                color: rColor ?? baseColor,
              });
            } else if (pChild.localName === 'br') {
              runs.push({ text: '\n', fontSize: baseFontSize, color: baseColor });
            }
          }

          const fullText = runs.map((r) => r.text).join('');
          if (fullText.trim()) {
            paragraphs.push({
              text: fullText,
              runs,
              bold: runs[0]?.bold ?? baseBold,
              italic: runs[0]?.italic ?? false,
              fontSize: runs[0]?.fontSize ?? baseFontSize,
              color: runs[0]?.color ?? baseColor,
              align,
              bullet,
              bulletChar,
              level,
            });
          }
        }

        if (paragraphs.length > 0) {
          elements.push({
            id: crypto.randomUUID(),
            kind: 'text',
            ...pctBox,
            shapeType,
            shapeAdjusts: shapeAdjusts && shapeAdjusts.length > 0 ? shapeAdjusts : undefined,
            fillColor,
            fillGradient,
            strokeColor,
            strokeWidth,
            valign,
            paragraphs,
          });
          continue;
        }
      }

      if (fillColor || fillGradient || strokeColor) {
        elements.push({
          id: crypto.randomUUID(),
          kind: 'shape',
          ...pctBox,
          shapeType,
          shapeAdjusts: shapeAdjusts && shapeAdjusts.length > 0 ? shapeAdjusts : undefined,
          fillColor,
          fillGradient,
          strokeColor,
          strokeWidth,
        });
      }
    }
  }

  return elements;
}

export async function parsePptxFull(file: File): Promise<PresentationData> {
  const slides: SlideItem[] = [];
  let slideCx = 9144000;
  let slideCy = 6858000;

  try {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const parser = new DOMParser();

    // 1. Read exact slide size & ordered slide list from presentation.xml
    const presPath = 'ppt/presentation.xml';
    const presXmlFile = zip.files[presPath];
    let orderedSlidePaths: string[] = [];

    if (presXmlFile) {
      const presDoc = parser.parseFromString(await presXmlFile.async('string'), 'application/xml');
      const presRels = await parseRelsMap(zip, presPath, parser);

      const sldSz = presDoc.getElementsByTagNameNS('*', 'sldSz')[0];
      if (sldSz) {
        const cx = parseInt(sldSz.getAttribute('cx') ?? '0', 10);
        const cy = parseInt(sldSz.getAttribute('cy') ?? '0', 10);
        if (cx > 0 && cy > 0) {
          slideCx = cx;
          slideCy = cy;
        }
      }

      // Use authoritative slide order from sldIdLst!
      const sldIds = Array.from(presDoc.getElementsByTagNameNS('*', 'sldId'));
      for (const sldId of sldIds) {
        const rId = getRelAttr(sldId, 'id');
        if (rId && presRels.has(rId)) {
          const target = presRels.get(rId)!.target;
          if (zip.files[target]) orderedSlidePaths.push(target);
        }
      }
    }

    if (orderedSlidePaths.length === 0) {
      orderedSlidePaths = Object.keys(zip.files)
        .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
        .sort((a, b) => {
          const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
          const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
          return na - nb;
        });
    }

    const defaultTheme = await parseThemeColors(zip, parser);
    const themeCache = new Map<string, ThemeColorMap>();
    const rootTransform = makeRootTransform(slideCx, slideCy);

    for (let i = 0; i < orderedSlidePaths.length; i++) {
      const slidePath = orderedSlidePaths[i];
      const slideDoc = parser.parseFromString(
        await zip.files[slidePath].async('string'),
        'application/xml'
      );
      const slideRels = await parseRelsMap(zip, slidePath, parser);

      // Resolve SlideLayout & SlideMaster
      let layoutDoc: Document | null = null;
      let layoutRels: RelMap = new Map();
      let masterDoc: Document | null = null;
      let masterRels: RelMap = new Map();

      for (const rel of slideRels.values()) {
        if (rel.type.includes('slideLayout') && zip.files[rel.target]) {
          layoutDoc = parser.parseFromString(
            await zip.files[rel.target].async('string'),
            'application/xml'
          );
          layoutRels = await parseRelsMap(zip, rel.target, parser);
          for (const lRel of layoutRels.values()) {
            if (lRel.type.includes('slideMaster') && zip.files[lRel.target]) {
              masterDoc = parser.parseFromString(
                await zip.files[lRel.target].async('string'),
                'application/xml'
              );
              masterRels = await parseRelsMap(zip, lRel.target, parser);
              break;
            }
          }
          break;
        }
      }

      // Resolve this SlideMaster's exact theme XML (handles multi-theme presentations!)
      let baseTheme = defaultTheme;
      for (const mRel of masterRels.values()) {
        if (mRel.type.endsWith('/theme') && zip.files[mRel.target]) {
          let cached = themeCache.get(mRel.target);
          if (!cached) {
            cached = await parseThemeColors(zip, parser, mRel.target);
            themeCache.set(mRel.target, cached);
          }
          baseTheme = cached;
          break;
        }
      }

      // Resolve effective theme color map (Master -> Layout override -> Slide override)
      let effectiveTheme = applyColorMap(baseTheme, masterDoc);
      effectiveTheme = applyColorMap(effectiveTheme, layoutDoc);
      effectiveTheme = applyColorMap(effectiveTheme, slideDoc);

      const tableStyles = await parseTableStyles(zip, parser, effectiveTheme);

      // Resolve Background (Slide -> Layout -> Master)
      const slideBg = await extractBackground(zip, slideDoc, slideRels, effectiveTheme);
      const layoutBg =
        !slideBg.bgColor && !slideBg.bgImage && !slideBg.bgGradient
          ? await extractBackground(zip, layoutDoc, layoutRels, effectiveTheme)
          : {};
      const masterBg =
        !slideBg.bgColor &&
        !slideBg.bgImage &&
        !slideBg.bgGradient &&
        !layoutBg.bgColor &&
        !layoutBg.bgImage &&
        !layoutBg.bgGradient
          ? await extractBackground(zip, masterDoc, masterRels, effectiveTheme)
          : {};

      const bgColor =
        slideBg.bgColor ||
        layoutBg.bgColor ||
        masterBg.bgColor ||
        effectiveTheme.bg1 ||
        '#ffffff';
      const bgGradient = slideBg.bgGradient || layoutBg.bgGradient || masterBg.bgGradient;
      const bgImage = slideBg.bgImage || layoutBg.bgImage || masterBg.bgImage;
      const defaultTextColor = isDarkHex(bgColor) ? '#ffffff' : effectiveTheme.tx1 || '#111827';

      // Build placeholder inheritance map (Layout overrides Master!)
      const placeholders: PlaceholderMap = new Map();
      collectPlaceholders(layoutDoc, effectiveTheme, placeholders);
      collectPlaceholders(masterDoc, effectiveTheme, placeholders);
      const masterStyles = parseMasterTextStyles(masterDoc, effectiveTheme);

      const elements: SlideElement[] = [];

      // Check showMasterSp on slide and layout!
      const slideShowMaster = slideDoc.documentElement.getAttribute('showMasterSp') !== '0';
      const layoutShowMaster = layoutDoc?.documentElement.getAttribute('showMasterSp') !== '0';

      if (masterDoc && slideShowMaster && layoutShowMaster) {
        const masterSpTree = masterDoc.getElementsByTagNameNS('*', 'spTree')[0];
        if (masterSpTree) {
          const masterEls = await walkContainerNodes(
            Array.from(masterSpTree.children),
            zip,
            masterRels,
            rootTransform,
            effectiveTheme,
            defaultTextColor,
            placeholders,
            masterStyles,
            tableStyles,
            parser,
            true
          );
          elements.push(...masterEls);
        }
      }

      if (layoutDoc && slideShowMaster) {
        const layoutSpTree = layoutDoc.getElementsByTagNameNS('*', 'spTree')[0];
        if (layoutSpTree) {
          const layoutEls = await walkContainerNodes(
            Array.from(layoutSpTree.children),
            zip,
            layoutRels,
            rootTransform,
            effectiveTheme,
            defaultTextColor,
            placeholders,
            masterStyles,
            tableStyles,
            parser,
            true
          );
          elements.push(...layoutEls);
        }
      }

      // Slide's own elements
      const slideSpTree = slideDoc.getElementsByTagNameNS('*', 'spTree')[0];
      if (slideSpTree) {
        const slideEls = await walkContainerNodes(
          Array.from(slideSpTree.children),
          zip,
          slideRels,
          rootTransform,
          effectiveTheme,
          defaultTextColor,
          placeholders,
          masterStyles,
          tableStyles,
          parser,
          false
        );
        elements.push(...slideEls);
      }

      // Speaker notes
      let notes = '';
      for (const rel of slideRels.values()) {
        if (rel.type.includes('notesSlide') && zip.files[rel.target]) {
          const notesDoc = parser.parseFromString(
            await zip.files[rel.target].async('string'),
            'application/xml'
          );
          notes = Array.from(notesDoc.getElementsByTagNameNS('*', 't'))
            .map((t) => t.textContent ?? '')
            .join(' ')
            .trim();
          break;
        }
      }

      const allTextLines = elements
        .filter((e) => e.kind === 'text' && e.paragraphs)
        .flatMap((e) => e.paragraphs!.map((p) => p.text));

      slides.push({
        id: crypto.randomUUID(),
        title: allTextLines[0] || `Slayt ${i + 1}`,
        body: allTextLines.slice(1).join('\n'),
        notes,
        bgColor,
        bgGradient,
        bgImage,
        textColor: defaultTextColor,
        elements,
      });
    }
  } catch {
    // Fallback below
  }

  const aspect = slideCx / Math.max(1, slideCy);
  const slideWidth = 960;
  const slideHeight = Math.round(slideWidth / aspect);

  if (slides.length === 0) {
    slides.push({
      id: crypto.randomUUID(),
      title: file.name.replace(/\.[^/.]+$/, ''),
      body: 'Slayt içeriğini buradan düzenleyebilirsin.',
      notes: '',
      bgColor: '#ffffff',
      textColor: '#111827',
    });
  }

  return { slides, slideWidth, slideHeight };
}
