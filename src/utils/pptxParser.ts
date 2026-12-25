import JSZip from 'jszip';
import type {
  PresentationData,
  SlideChartData,
  SlideChartSeries,
  SlideElement,
  SlideItem,
  SlideTableCell,
  SlideTextParagraph,
} from '../types';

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
  baseParts.pop(); // remove filename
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

async function parseRelsMap(
  zip: JSZip,
  xmlPath: string,
  parser: DOMParser
): Promise<Map<string, { target: string; type: string }>> {
  const map = new Map<string, { target: string; type: string }>();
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

async function parseThemeColors(zip: JSZip, parser: DOMParser): Promise<ThemeColorMap> {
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
  };

  const themeFile = Object.keys(zip.files).find((p) => /^ppt\/theme\/theme\d+\.xml$/i.test(p));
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

function extractColorFromNode(node: Element | null | undefined, theme: ThemeColorMap): string | undefined {
  if (!node) return undefined;
  const srgb = node.getElementsByTagNameNS('*', 'srgbClr')[0]?.getAttribute('val');
  if (srgb) return `#${srgb}`;
  const scheme = node.getElementsByTagNameNS('*', 'schemeClr')[0]?.getAttribute('val');
  if (scheme && theme[scheme]) return theme[scheme];
  return undefined;
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.5;
}

function extractBackground(doc: Document, theme: ThemeColorMap): string | undefined {
  const bg = doc.getElementsByTagNameNS('*', 'bg')[0];
  if (!bg) return undefined;
  const solid = bg.getElementsByTagNameNS('*', 'solidFill')[0];
  if (solid) return extractColorFromNode(solid, theme);
  const bgRef = bg.getElementsByTagNameNS('*', 'bgRef')[0];
  if (bgRef) return extractColorFromNode(bgRef, theme);
  return undefined;
}

function getBoxPercent(
  node: Element,
  slideCx: number,
  slideCy: number
): { x: number; y: number; w: number; h: number } | null {
  const xfrm = node.getElementsByTagNameNS('*', 'xfrm')[0];
  if (!xfrm) return null;
  const off = xfrm.getElementsByTagNameNS('*', 'off')[0];
  const ext = xfrm.getElementsByTagNameNS('*', 'ext')[0];
  if (!off || !ext) return null;
  const x = parseInt(off.getAttribute('x') ?? '0', 10);
  const y = parseInt(off.getAttribute('y') ?? '0', 10);
  const cx = parseInt(ext.getAttribute('cx') ?? '0', 10);
  const cy = parseInt(ext.getAttribute('cy') ?? '0', 10);
  if (cx <= 0 || cy <= 0) return null;
  return {
    x: (x / slideCx) * 100,
    y: (y / slideCy) * 100,
    w: (cx / slideCx) * 100,
    h: (cy / slideCy) * 100,
  };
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

    const titleNode = doc.getElementsByTagNameNS('*', 'title')[0];
    const title = titleNode
      ? Array.from(titleNode.getElementsByTagNameNS('*', 't'))
          .map((t) => t.textContent ?? '')
          .join('')
          .trim()
      : undefined;

    let chartType: SlideChartData['chartType'] = 'bar';
    if (doc.getElementsByTagNameNS('*', 'pieChart').length > 0 || doc.getElementsByTagNameNS('*', 'pie3DChart').length > 0) {
      chartType = 'pie';
    } else if (doc.getElementsByTagNameNS('*', 'lineChart').length > 0) {
      chartType = 'line';
    } else {
      const grouping = doc
        .getElementsByTagNameNS('*', 'barChart')[0]
        ?.getElementsByTagNameNS('*', 'grouping')[0]
        ?.getAttribute('val');
      if (grouping === 'stacked' || grouping === 'percentStacked') {
        chartType = 'stackedBar';
      } else {
        chartType = 'bar';
      }
    }

    const serNodes = Array.from(doc.getElementsByTagNameNS('*', 'ser'));
    let categories: string[] = [];
    const series: SlideChartSeries[] = [];

    serNodes.forEach((ser, idx) => {
      // Series name
      const txNode = ser.getElementsByTagNameNS('*', 'tx')[0];
      const name =
        txNode?.getElementsByTagNameNS('*', 'v')[0]?.textContent?.trim() ||
        `Seri ${idx + 1}`;

      // Series color
      const spPr = ser.getElementsByTagNameNS('*', 'spPr')[0];
      const solid = spPr?.getElementsByTagNameNS('*', 'solidFill')[0];
      const color =
        extractColorFromNode(solid, theme) ||
        DEFAULT_CHART_PALETTE[idx % DEFAULT_CHART_PALETTE.length];

      // Categories (from first series that has them)
      if (categories.length === 0) {
        const catNode = ser.getElementsByTagNameNS('*', 'cat')[0];
        if (catNode) {
          const pts = Array.from(catNode.getElementsByTagNameNS('*', 'pt'));
          const sorted = pts.sort(
            (a, b) =>
              parseInt(a.getAttribute('idx') ?? '0', 10) -
              parseInt(b.getAttribute('idx') ?? '0', 10)
          );
          categories = sorted.map(
            (pt) => pt.getElementsByTagNameNS('*', 'v')[0]?.textContent?.trim() ?? ''
          );
        }
      }

      // Numeric values
      const valNode = ser.getElementsByTagNameNS('*', 'val')[0];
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
        series.push({ name, color, values });
      }
    });

    if (series.length === 0) return null;
    if (categories.length === 0) {
      categories = series[0].values.map((_, i) => String(i + 1));
    }

    return { chartType, title, categories, series };
  } catch {
    return null;
  }
}

function parseTableNode(tbl: Element, theme: ThemeColorMap, defaultTextColor: string): SlideTableCell[][] {
  const rows: SlideTableCell[][] = [];
  const trNodes = Array.from(tbl.getElementsByTagNameNS('*', 'tr'));
  trNodes.forEach((tr, ri) => {
    const row: SlideTableCell[] = [];
    const tcNodes = Array.from(tr.getElementsByTagNameNS('*', 'tc'));
    for (const tc of tcNodes) {
      const text = Array.from(tc.getElementsByTagNameNS('*', 't'))
        .map((t) => t.textContent ?? '')
        .join('')
        .trim();
      const tcPr = tc.getElementsByTagNameNS('*', 'tcPr')[0];
      const solidFill = tcPr?.getElementsByTagNameNS('*', 'solidFill')[0];
      const bgColor = extractColorFromNode(solidFill, theme);
      const rPr = tc.getElementsByTagNameNS('*', 'rPr')[0];
      const textColor =
        extractColorFromNode(rPr?.getElementsByTagNameNS('*', 'solidFill')[0], theme) ||
        (bgColor ? (isDarkHex(bgColor) ? '#ffffff' : '#111827') : ri === 0 ? '#ffffff' : defaultTextColor);
      const bold = rPr?.getAttribute('b') === '1' || ri === 0;
      row.push({ text, bgColor, textColor, bold });
    }
    if (row.length > 0) rows.push(row);
  });
  return rows;
}

async function extractElementsFromXml(
  zip: JSZip,
  xmlDoc: Document,
  rels: Map<string, { target: string; type: string }>,
  slideCx: number,
  slideCy: number,
  theme: ThemeColorMap,
  defaultTextColor: string,
  parser: DOMParser,
  skipPlaceholders = false
): Promise<SlideElement[]> {
  const elements: SlideElement[] = [];
  const spTree = xmlDoc.getElementsByTagNameNS('*', 'spTree')[0];
  if (!spTree) return elements;

  for (const child of Array.from(spTree.children)) {
    const tag = child.localName;

    // 1. Images (p:pic)
    if (tag === 'pic') {
      const box = getBoxPercent(child, slideCx, slideCy);
      if (!box) continue;
      const blip = child.getElementsByTagNameNS('*', 'blip')[0];
      const embedId =
        blip?.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'embed'
        ) || blip?.getAttribute('r:embed');
      if (!embedId) continue;
      const rel = rels.get(embedId);
      if (!rel) continue;
      const mediaFile = zip.files[rel.target];
      if (!mediaFile) continue;
      // Skip unsupported vector metafiles (.emf / .wmf) unless raster
      if (/\.(emf|wmf)$/i.test(rel.target)) continue;
      const bytes = await mediaFile.async('uint8array');
      const src = `data:${guessImageMime(rel.target)};base64,${uint8ToBase64(bytes)}`;
      elements.push({
        id: crypto.randomUUID(),
        kind: 'image',
        ...box,
        src,
      });
    }

    // 2. GraphicFrames: Tables (a:tbl) & Charts (c:chart)
    else if (tag === 'graphicFrame') {
      const box = getBoxPercent(child, slideCx, slideCy);
      if (!box) continue;

      const tbl = child.getElementsByTagNameNS('*', 'tbl')[0];
      if (tbl) {
        const tableRows = parseTableNode(tbl, theme, defaultTextColor);
        if (tableRows.length > 0) {
          elements.push({
            id: crypto.randomUUID(),
            kind: 'table',
            ...box,
            tableRows,
          });
        }
        continue;
      }

      const chartEl = child.getElementsByTagNameNS('*', 'chart')[0];
      if (chartEl) {
        const rId =
          chartEl.getAttributeNS(
            'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
            'id'
          ) || chartEl.getAttribute('r:id');
        if (rId && rels.has(rId)) {
          const chartData = await parseChartXml(zip, rels.get(rId)!.target, parser, theme);
          if (chartData) {
            elements.push({
              id: crypto.randomUUID(),
              kind: 'chart',
              ...box,
              chart: chartData,
            });
          }
        }
      }
    }

    // 3. Shapes & TextBoxes (p:sp)
    else if (tag === 'sp') {
      if (skipPlaceholders && child.getElementsByTagNameNS('*', 'ph').length > 0) {
        continue;
      }
      const box = getBoxPercent(child, slideCx, slideCy);
      const spPr = child.getElementsByTagNameNS('*', 'spPr')[0];
      const fillColor = extractColorFromNode(
        spPr?.getElementsByTagNameNS('*', 'solidFill')[0],
        theme
      );

      const txBody = child.getElementsByTagNameNS('*', 'txBody')[0];
      const paragraphs: SlideTextParagraph[] = [];

      if (txBody) {
        const pNodes = Array.from(txBody.getElementsByTagNameNS('*', 'p'));
        const phType = child.getElementsByTagNameNS('*', 'ph')[0]?.getAttribute('type') ?? '';
        const isTitlePh = phType === 'title' || phType === 'ctrTitle';

        for (const p of pNodes) {
          const pPr = p.getElementsByTagNameNS('*', 'pPr')[0];
          const algn = pPr?.getAttribute('algn');
          const align: 'left' | 'center' | 'right' =
            algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : 'left';
          const hasBullet =
            pPr?.getElementsByTagNameNS('*', 'buChar').length > 0 ||
            pPr?.getElementsByTagNameNS('*', 'buAutoNum').length > 0;

          const rNodes = Array.from(p.getElementsByTagNameNS('*', 'r'));
          const text = rNodes
            .map((r) => r.getElementsByTagNameNS('*', 't')[0]?.textContent ?? '')
            .join('')
            .trim();

          if (!text) continue;

          const firstRPr = rNodes[0]?.getElementsByTagNameNS('*', 'rPr')[0];
          const szAttr = firstRPr?.getAttribute('sz');
          const fontSize = szAttr ? Math.round(parseInt(szAttr, 10) / 100) : isTitlePh ? 28 : 16;
          const bold = firstRPr?.getAttribute('b') === '1' || isTitlePh;
          const italic = firstRPr?.getAttribute('i') === '1';
          const color =
            extractColorFromNode(firstRPr?.getElementsByTagNameNS('*', 'solidFill')[0], theme) ||
            defaultTextColor;

          paragraphs.push({
            text,
            bold,
            italic,
            fontSize,
            color,
            align,
            bullet: hasBullet,
          });
        }
      }

      if (paragraphs.length > 0 && box) {
        elements.push({
          id: crypto.randomUUID(),
          kind: 'text',
          ...box,
          fillColor,
          paragraphs,
        });
      } else if (fillColor && box) {
        elements.push({
          id: crypto.randomUUID(),
          kind: 'shape',
          ...box,
          fillColor,
        });
      }
    }
  }

  return elements;
}

export async function parsePptxFull(file: File): Promise<PresentationData> {
  const slides: SlideItem[] = [];
  let slideCx = 9144000; // Default 4:3 (10 inches in EMUs)
  let slideCy = 6858000; // 7.5 inches

  try {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const parser = new DOMParser();

    // 1. Read slide dimensions from ppt/presentation.xml
    const presXmlFile = zip.files['ppt/presentation.xml'];
    if (presXmlFile) {
      const presDoc = parser.parseFromString(await presXmlFile.async('string'), 'application/xml');
      const sldSz = presDoc.getElementsByTagNameNS('*', 'sldSz')[0];
      if (sldSz) {
        const cx = parseInt(sldSz.getAttribute('cx') ?? '0', 10);
        const cy = parseInt(sldSz.getAttribute('cy') ?? '0', 10);
        if (cx > 0 && cy > 0) {
          slideCx = cx;
          slideCy = cy;
        }
      }
    }

    const theme = await parseThemeColors(zip, parser);

    const slideFiles = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => {
        const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
        const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
        return na - nb;
      });

    for (let i = 0; i < slideFiles.length; i++) {
      const slidePath = slideFiles[i];
      const slideDoc = parser.parseFromString(
        await zip.files[slidePath].async('string'),
        'application/xml'
      );
      const slideRels = await parseRelsMap(zip, slidePath, parser);

      // Resolve SlideLayout & SlideMaster for background + shared logos (e.g. Dickinson logo!)
      let layoutDoc: Document | null = null;
      let layoutRels = new Map<string, { target: string; type: string }>();
      let masterDoc: Document | null = null;
      let masterRels = new Map<string, { target: string; type: string }>();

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

      const bgColor =
        extractBackground(slideDoc, theme) ||
        (layoutDoc ? extractBackground(layoutDoc, theme) : undefined) ||
        (masterDoc ? extractBackground(masterDoc, theme) : undefined) ||
        '#ffffff';

      const defaultTextColor = isDarkHex(bgColor) ? '#ffffff' : '#111827';

      const elements: SlideElement[] = [];

      // Inherit non-placeholder visual elements (logos/shapes) from Master & Layout
      if (masterDoc) {
        const masterEls = await extractElementsFromXml(
          zip,
          masterDoc,
          masterRels,
          slideCx,
          slideCy,
          theme,
          defaultTextColor,
          parser,
          true
        );
        elements.push(...masterEls.filter((e) => e.kind === 'image' || e.kind === 'shape'));
      }
      if (layoutDoc) {
        const layoutEls = await extractElementsFromXml(
          zip,
          layoutDoc,
          layoutRels,
          slideCx,
          slideCy,
          theme,
          defaultTextColor,
          parser,
          true
        );
        elements.push(...layoutEls.filter((e) => e.kind === 'image' || e.kind === 'shape'));
      }

      // Extract Slide's own elements (text, images, tables, charts, shapes)
      const slideEls = await extractElementsFromXml(
        zip,
        slideDoc,
        slideRels,
        slideCx,
        slideCy,
        theme,
        defaultTextColor,
        parser,
        false
      );
      elements.push(...slideEls);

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
