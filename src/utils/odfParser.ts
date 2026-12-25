import JSZip from 'jszip';
import { convertMetafileToDataUrl, convertMetafileToSvgDataUrl } from 'emf-converter';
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

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function getAttrLocal(el: Element | null | undefined, localName: string): string | null {
  if (!el) return null;
  for (const attr of Array.from(el.attributes)) {
    if (attr.localName === localName || attr.name === localName || attr.name.endsWith(`:${localName}`)) {
      return attr.value;
    }
  }
  return null;
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

function parseLengthCm(val: string | null | undefined): number {
  if (!val) return 0;
  const m = /^(-?[\d.]+)\s*(cm|mm|in|pt|px|pc)?$/i.exec(val.trim());
  if (!m) return 0;
  const num = parseFloat(m[1]);
  const unit = (m[2] || 'cm').toLowerCase();
  switch (unit) {
    case 'cm':
      return num;
    case 'mm':
      return num / 10;
    case 'in':
      return num * 2.54;
    case 'pt':
      return (num / 72) * 2.54;
    case 'pc':
      return (num / 6) * 2.54;
    case 'px':
      return (num / 96) * 2.54;
    default:
      return num;
  }
}

function parseFontPt(val: string | null | undefined): number | undefined {
  if (!val) return undefined;
  const m = /^([\d.]+)\s*(pt|px|cm|mm|in)?$/i.exec(val.trim());
  if (!m) return undefined;
  const num = parseFloat(m[1]);
  const unit = (m[2] || 'pt').toLowerCase();
  if (unit === 'pt') return Math.round(num);
  if (unit === 'px') return Math.round(num * 0.75);
  if (unit === 'cm') return Math.round((num / 2.54) * 72);
  if (unit === 'mm') return Math.round((num / 25.4) * 72);
  if (unit === 'in') return Math.round(num * 72);
  return Math.round(num);
}

async function readZipImageDataUrl(zip: JSZip, href: string | null): Promise<string | undefined> {
  if (!href) return undefined;
  const clean = href.replace(/^\.\//, '').replace(/^\/+/, '');
  const f = zip.files[clean] || zip.files[`Pictures/${clean}`];
  if (!f) return undefined;
  const bytes = await f.async('uint8array');
  if (bytes.length < 4) return undefined;

  // Magic-byte sniffing
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return `data:image/png;base64,${uint8ToBase64(bytes)}`;
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    return `data:image/jpeg;base64,${uint8ToBase64(bytes)}`;
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return `data:image/gif;base64,${uint8ToBase64(bytes)}`;
  }
  const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 120)).trimStart();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
    return `data:image/svg+xml;base64,${uint8ToBase64(bytes)}`;
  }
  // EMF / WMF / gzipped metafile
  if (
    (bytes[0] === 0x01 && bytes[1] === 0x00 && bytes[2] === 0x00 && bytes[3] === 0x00) ||
    (bytes[0] === 0xd7 && bytes[1] === 0xcd && bytes[2] === 0xc6 && bytes[3] === 0x9a) ||
    (bytes[0] === 0x01 && bytes[1] === 0x00 && bytes[2] === 0x09 && bytes[3] === 0x00) ||
    (bytes[0] === 0x1f && bytes[1] === 0x8b) ||
    /\.(emf|wmf|emz|wmz)$/i.test(clean)
  ) {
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
  }
  const mime = clean.endsWith('.webp') ? 'image/webp' : clean.endsWith('.bmp') ? 'image/bmp' : 'image/png';
  return `data:${mime};base64,${uint8ToBase64(bytes)}`;
}

// ============================================================================
// Shared ODF Styles Parser (styles.xml + content.xml)
// ============================================================================

interface OdfStyleProps {
  parent?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  bgColor?: string;
  fontSizePt?: number;
  align?: 'left' | 'center' | 'right' | 'justify';
  fillType?: 'none' | 'solid' | 'gradient' | 'bitmap';
  fillColor?: string;
  fillGradientName?: string;
  fillImageName?: string;
  strokeColor?: string;
  strokeNone?: boolean;
  strokeWidth?: number;
  colWidthCm?: number;
}

interface OdfGradientDef {
  startColor: string;
  endColor: string;
  angleDeg: number;
  style: string;
}

interface OdfStyleBundle {
  styles: Map<string, OdfStyleProps>;
  gradients: Map<string, OdfGradientDef>;
  fillImages: Map<string, string>; // name -> href
}

function collectOdfStyles(doc: Document | null, bundle: OdfStyleBundle): void {
  if (!doc) return;

  // Gradients
  for (const g of Array.from(doc.getElementsByTagNameNS('*', 'gradient'))) {
    const name = getAttrLocal(g, 'name');
    const startColor = getAttrLocal(g, 'start-color');
    const endColor = getAttrLocal(g, 'end-color');
    if (name && startColor && endColor) {
      const angleRaw = parseFloat(getAttrLocal(g, 'angle') ?? '0') || 0;
      const angleDeg = angleRaw > 360 ? angleRaw / 10 : angleRaw;
      bundle.gradients.set(name, {
        startColor,
        endColor,
        angleDeg,
        style: getAttrLocal(g, 'style') || 'linear',
      });
    }
  }

  // Fill images
  for (const fi of Array.from(doc.getElementsByTagNameNS('*', 'fill-image'))) {
    const name = getAttrLocal(fi, 'name');
    const href = getAttrLocal(fi, 'href');
    if (name && href) bundle.fillImages.set(name, href);
  }

  // Styles
  for (const st of Array.from(doc.getElementsByTagNameNS('*', 'style'))) {
    const name = getAttrLocal(st, 'name');
    if (!name) continue;
    const props: OdfStyleProps = {
      parent: getAttrLocal(st, 'parent-style-name') ?? undefined,
    };

    const tp = st.getElementsByTagNameNS('*', 'text-properties')[0];
    if (tp) {
      const fw = getAttrLocal(tp, 'font-weight');
      if (fw === 'bold' || (fw && parseInt(fw, 10) >= 600)) props.bold = true;
      else if (fw === 'normal') props.bold = false;

      const fs = getAttrLocal(tp, 'font-style');
      if (fs === 'italic' || fs === 'oblique') props.italic = true;
      else if (fs === 'normal') props.italic = false;

      const ul = getAttrLocal(tp, 'text-underline-style');
      if (ul && ul !== 'none') props.underline = true;

      const lt = getAttrLocal(tp, 'text-line-through-style');
      if (lt && lt !== 'none') props.strike = true;

      const col = getAttrLocal(tp, 'color');
      if (col && col.startsWith('#')) props.color = col;

      const bg = getAttrLocal(tp, 'background-color');
      if (bg && bg.startsWith('#')) props.bgColor = bg;

      const fSize = parseFontPt(getAttrLocal(tp, 'font-size'));
      if (fSize) props.fontSizePt = fSize;
    }

    const pp = st.getElementsByTagNameNS('*', 'paragraph-properties')[0];
    if (pp) {
      const ta = getAttrLocal(pp, 'text-align');
      if (ta === 'center') props.align = 'center';
      else if (ta === 'end' || ta === 'right') props.align = 'right';
      else if (ta === 'justify') props.align = 'justify';
      else if (ta === 'start' || ta === 'left') props.align = 'left';

      const bg = getAttrLocal(pp, 'background-color');
      if (bg && bg.startsWith('#')) props.bgColor = props.bgColor ?? bg;
    }

    const gp =
      st.getElementsByTagNameNS('*', 'graphic-properties')[0] ||
      st.getElementsByTagNameNS('*', 'drawing-page-properties')[0];
    if (gp) {
      const fill = getAttrLocal(gp, 'fill');
      if (fill === 'none' || fill === 'solid' || fill === 'gradient' || fill === 'bitmap') {
        props.fillType = fill;
      }
      const fc = getAttrLocal(gp, 'fill-color');
      if (fc && fc.startsWith('#')) props.fillColor = fc;
      const gn = getAttrLocal(gp, 'fill-gradient-name');
      if (gn) props.fillGradientName = gn;
      const fin = getAttrLocal(gp, 'fill-image-name');
      if (fin) props.fillImageName = fin;

      const stroke = getAttrLocal(gp, 'stroke');
      if (stroke === 'none') props.strokeNone = true;
      const sc = getAttrLocal(gp, 'stroke-color');
      if (sc && sc.startsWith('#')) props.strokeColor = sc;
      const sw = parseLengthCm(getAttrLocal(gp, 'stroke-width'));
      if (sw > 0) props.strokeWidth = Math.max(1, Math.round(sw * 28));
    }

    const tcp = st.getElementsByTagNameNS('*', 'table-cell-properties')[0];
    if (tcp) {
      const bg = getAttrLocal(tcp, 'background-color');
      if (bg && bg.startsWith('#')) props.bgColor = bg;
    }

    const tcol = st.getElementsByTagNameNS('*', 'table-column-properties')[0];
    if (tcol) {
      const cw = parseLengthCm(getAttrLocal(tcol, 'column-width'));
      if (cw > 0) props.colWidthCm = cw;
    }

    bundle.styles.set(name, props);
  }
}

function resolveOdfStyle(name: string | null | undefined, bundle: OdfStyleBundle): OdfStyleProps {
  if (!name) return {};
  const chain: OdfStyleProps[] = [];
  const seen = new Set<string>();
  let cur: string | undefined = name;
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const s = bundle.styles.get(cur);
    if (!s) break;
    chain.unshift(s);
    cur = s.parent;
  }
  const merged: OdfStyleProps = {};
  for (const s of chain) {
    Object.assign(merged, Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)));
  }
  return merged;
}

// ============================================================================
// Embedded ODF Chart Parser (Object N/content.xml -> SlideChartData & SVG!)
// ============================================================================

const ODF_CHART_PALETTE = ['#004586', '#ff420e', '#ffd320', '#579d1c', '#7e0021', '#83caff'];

async function parseOdfEmbeddedChart(
  zip: JSZip,
  objectHref: string,
  parser: DOMParser
): Promise<SlideChartData | null> {
  const cleanDir = objectHref.replace(/^\.\//, '').replace(/\/+$/, '');
  const contentFile = zip.files[`${cleanDir}/content.xml`];
  if (!contentFile) return null;

  try {
    const doc = parser.parseFromString(await contentFile.async('string'), 'application/xml');
    const bundle: OdfStyleBundle = { styles: new Map(), gradients: new Map(), fillImages: new Map() };
    collectOdfStyles(doc, bundle);

    const chartEl = doc.getElementsByTagNameNS('*', 'chart')[0];
    if (!chartEl) return null;

    const chartClass = (getAttrLocal(chartEl, 'class') ?? '').toLowerCase();
    let chartType: SlideChartData['chartType'] = 'bar';
    if (chartClass.includes('circle') || chartClass.includes('ring')) chartType = 'pie';
    else if (chartClass.includes('line') || chartClass.includes('area')) chartType = 'line';
    else {
      const plotArea = chartEl.getElementsByTagNameNS('*', 'plot-area')[0];
      const plotStyle = resolveOdfStyle(getAttrLocal(plotArea, 'style-name'), bundle);
      void plotStyle;
      // Check stacked attribute on chart-properties
      const chartProps = Array.from(doc.getElementsByTagNameNS('*', 'chart-properties'));
      if (chartProps.some((cp) => getAttrLocal(cp, 'stacked') === 'true')) {
        chartType = 'stackedBar';
      }
    }

    const titleEl = chartEl.getElementsByTagNameNS('*', 'title')[0];
    const title = titleEl?.textContent?.trim() || undefined;

    // Extract local data table embedded inside <chart:chart>/<table:table>
    const tbl = chartEl.getElementsByTagNameNS('*', 'table')[0];
    if (!tbl) return null;

    const headerRows = Array.from(tbl.getElementsByTagNameNS('*', 'table-header-rows')[0]?.getElementsByTagNameNS('*', 'table-row') ?? []);
    const bodyRows = Array.from(tbl.getElementsByTagNameNS('*', 'table-rows')[0]?.getElementsByTagNameNS('*', 'table-row') ?? []);

    const seriesNames: string[] = [];
    if (headerRows.length > 0) {
      const cells = Array.from(headerRows[0].getElementsByTagNameNS('*', 'table-cell'));
      for (let ci = 1; ci < cells.length; ci++) {
        seriesNames.push(cells[ci].textContent?.trim() || `Series ${ci}`);
      }
    }

    const categories: string[] = [];
    const seriesValues: number[][] = seriesNames.map(() => []);

    for (const row of bodyRows) {
      const cells = Array.from(row.getElementsByTagNameNS('*', 'table-cell'));
      if (cells.length === 0) continue;
      categories.push(cells[0].textContent?.trim() || String(categories.length + 1));
      for (let ci = 1; ci < cells.length; ci++) {
        while (seriesValues.length < ci) seriesValues.push([]);
        const valAttr = getAttrLocal(cells[ci], 'value');
        const num = valAttr ? parseFloat(valAttr) : parseFloat(cells[ci].textContent?.trim() || '0');
        seriesValues[ci - 1].push(Number.isNaN(num) ? 0 : num);
      }
    }

    const serEls = Array.from(chartEl.getElementsByTagNameNS('*', 'series'));
    const series: SlideChartSeries[] = seriesValues.map((vals, si) => {
      const serStyle = serEls[si] ? resolveOdfStyle(getAttrLocal(serEls[si], 'style-name'), bundle) : {};
      return {
        name: seriesNames[si] || `Series ${si + 1}`,
        color: serStyle.fillColor || ODF_CHART_PALETTE[si % ODF_CHART_PALETTE.length],
        values: vals,
      };
    });

    if (series.length === 0 || categories.length === 0) return null;
    return {
      chartType,
      title,
      categories,
      series,
      showDataLabels: false,
      showStackedTotals: chartType === 'stackedBar',
    };
  } catch {
    return null;
  }
}

function renderOdfChartAsInlineSvgHtml(chart: SlideChartData): string {
  const W = 540;
  const H = 280;
  const padL = 48;
  const padR = 115;
  const padT = chart.title ? 32 : 18;
  const padB = 40;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals = chart.series.flatMap((s) => s.values);
  const maxVal = Math.max(1, Math.ceil(Math.max(...allVals, 1) * 1.15));
  const minVal = Math.min(0, Math.floor(Math.min(...allVals, 0)));
  const span = Math.max(1, maxVal - minVal);
  const yToPx = (v: number) => padT + ((maxVal - v) / span) * plotH;
  const zeroY = yToPx(0);
  const slotW = plotW / Math.max(1, chart.categories.length);

  const ticks = 5;
  const gridSvg = Array.from({ length: ticks + 1 }, (_, i) => {
    const tv = minVal + (span / ticks) * i;
    const y = yToPx(tv);
    return `<line x1="${padL}" y1="${y}" x2="${padL + plotW}" y2="${y}" stroke="#cbd5e1" stroke-width="0.8"/><text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#334155">${Number.isInteger(tv) ? tv : tv.toFixed(1)}</text>`;
  }).join('');

  const barsSvg = chart.categories
    .map((cat, ci) => {
      const baseX = padL + ci * slotW;
      const barW = Math.min(24, (slotW * 0.72) / Math.max(1, chart.series.length));
      const startX = baseX + (slotW - barW * chart.series.length) / 2;
      const rects = chart.series
        .map((s, si) => {
          const v = s.values[ci] ?? 0;
          const yTop = v >= 0 ? yToPx(v) : zeroY;
          const yBot = v >= 0 ? zeroY : yToPx(v);
          return `<rect x="${startX + si * barW}" y="${Math.min(yTop, yBot)}" width="${barW}" height="${Math.max(1, Math.abs(yBot - yTop))}" fill="${s.color}" />`;
        })
        .join('');
      return `${rects}<text x="${baseX + slotW / 2}" y="${padT + plotH + 16}" text-anchor="middle" font-size="10" fill="#334155">${escapeHtml(cat.slice(0, 12))}</text>`;
    })
    .join('');

  const legendSvg = chart.series
    .map(
      (s, si) =>
        `<rect x="${padL + plotW + 14}" y="${padT + 30 + si * 20}" width="10" height="10" fill="${s.color}"/><text x="${padL + plotW + 29}" y="${padT + 39 + si * 20}" font-size="10" fill="#334155">${escapeHtml(s.name.slice(0, 14))}</text>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="background:#ffffff;border-radius:8px;">${
    chart.title
      ? `<text x="${W / 2}" y="20" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">${escapeHtml(chart.title)}</text>`
      : ''
  }<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#ffffff" stroke="#94a3b8" stroke-width="0.8"/>${gridSvg}<line x1="${padL}" y1="${zeroY}" x2="${padL + plotW}" y2="${zeroY}" stroke="#334155" stroke-width="1"/>${barsSvg}${legendSvg}</svg>`;

  const svgDataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
  return `<div class="my-5 flex justify-center"><img src="${svgDataUrl}" alt="Belge Grafiği" style="max-width:85%;height:auto;background:#ffffff;border-radius:8px;padding:6px;box-shadow:0 1px 4px rgba(0,0,0,0.08);" /></div>`;
}

// ============================================================================
// 1. OpenDocument Text (.odt) -> Rich Editable HTML
// ============================================================================

export async function parseOdtToHtml(
  file: File
): Promise<{ html: string; plainText: string }> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();

  const contentFile = zip.files['content.xml'];
  if (!contentFile) {
    return { html: `<p>${escapeHtml(file.name)}</p>`, plainText: file.name };
  }

  const contentDoc = parser.parseFromString(await contentFile.async('string'), 'application/xml');
  const stylesFile = zip.files['styles.xml'];
  const stylesDoc = stylesFile
    ? parser.parseFromString(await stylesFile.async('string'), 'application/xml')
    : null;

  const bundle: OdfStyleBundle = { styles: new Map(), gradients: new Map(), fillImages: new Map() };
  collectOdfStyles(stylesDoc, bundle);
  collectOdfStyles(contentDoc, bundle);

  const plainParts: string[] = [];

  const renderInlineNodes = async (
    parent: Element,
    inherited: OdfStyleProps
  ): Promise<{ html: string; blocks: string[] }> => {
    let out = '';
    const blocks: string[] = [];

    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        const txt = node.textContent ?? '';
        if (txt) {
          out += escapeHtml(txt);
          plainParts.push(txt);
        }
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const el = node as Element;
      const tag = el.localName;

      if (tag === 's') {
        const c = parseInt(getAttrLocal(el, 'c') ?? '1', 10) || 1;
        out += '&nbsp;'.repeat(Math.min(c, 16));
        plainParts.push(' ');
        continue;
      }
      if (tag === 'tab') {
        out += '&nbsp;&nbsp;&nbsp;&nbsp;';
        plainParts.push('\t');
        continue;
      }
      if (tag === 'line-break') {
        out += '<br />';
        plainParts.push('\n');
        continue;
      }
      if (tag === 'span') {
        const sp = { ...inherited, ...resolveOdfStyle(getAttrLocal(el, 'style-name'), bundle) };
        const inner = await renderInlineNodes(el, sp);
        blocks.push(...inner.blocks);
        let frag = inner.html;
        if (sp.underline) frag = `<u>${frag}</u>`;
        if (sp.strike) frag = `<s>${frag}</s>`;
        if (sp.italic) frag = `<em>${frag}</em>`;
        if (sp.bold) frag = `<strong>${frag}</strong>`;
        const css: string[] = [];
        if (sp.color && sp.color.toLowerCase() !== '#000000') css.push(`color:${sp.color}`);
        if (sp.bgColor) css.push(`background-color:${sp.bgColor};padding:0 2px;border-radius:3px`);
        if (css.length > 0) frag = `<span style="${css.join(';')}">${frag}</span>`;
        out += frag;
        continue;
      }
      if (tag === 'a') {
        const href = getAttrLocal(el, 'href') ?? '#';
        const inner = await renderInlineNodes(el, inherited);
        blocks.push(...inner.blocks);
        out += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;text-decoration:underline;">${inner.html}</a>`;
        continue;
      }
      if (tag === 'frame') {
        const imgEl = el.getElementsByTagNameNS('*', 'image')[0];
        const objEl = el.getElementsByTagNameNS('*', 'object')[0];
        if (objEl) {
          const objHref = getAttrLocal(objEl, 'href');
          if (objHref) {
            const chart = await parseOdfEmbeddedChart(zip, objHref, parser);
            if (chart) {
              blocks.push(renderOdfChartAsInlineSvgHtml(chart));
              continue;
            }
          }
        }
        if (imgEl) {
          const src = await readZipImageDataUrl(zip, getAttrLocal(imgEl, 'href'));
          if (src) {
            blocks.push(
              `<div class="my-4 flex justify-center"><img src="${src}" alt="ODT Görseli" style="max-width:100%;height:auto;border-radius:8px;" /></div>`
            );
          }
        }
        continue;
      }

      // Recurse into other inline wrappers (bookmark, note, etc.)
      const inner = await renderInlineNodes(el, inherited);
      out += inner.html;
      blocks.push(...inner.blocks);
    }

    return { html: out, blocks };
  };

  const renderBlockNodes = async (nodes: Element[]): Promise<string> => {
    const parts: string[] = [];

    for (const el of nodes) {
      const tag = el.localName;

      if (tag === 'h') {
        const lvl = Math.min(6, Math.max(1, parseInt(getAttrLocal(el, 'outline-level') ?? '1', 10) || 1));
        const st = resolveOdfStyle(getAttrLocal(el, 'style-name'), bundle);
        const { html, blocks } = await renderInlineNodes(el, st);
        const alignStyle = st.align && st.align !== 'left' ? ` style="text-align:${st.align};"` : '';
        if (html.trim()) parts.push(`<h${lvl}${alignStyle}>${html}</h${lvl}>`);
        parts.push(...blocks);
        plainParts.push('\n');
      } else if (tag === 'p') {
        const st = resolveOdfStyle(getAttrLocal(el, 'style-name'), bundle);
        const { html, blocks } = await renderInlineNodes(el, st);
        const alignStyle = st.align && st.align !== 'left' ? ` style="text-align:${st.align};"` : '';
        if (html.trim()) {
          let wrapped = html;
          if (st.bold) wrapped = `<strong>${wrapped}</strong>`;
          if (st.italic) wrapped = `<em>${wrapped}</em>`;
          parts.push(`<p${alignStyle}>${wrapped}</p>`);
        }
        parts.push(...blocks);
        plainParts.push('\n');
      } else if (tag === 'list') {
        const items: string[] = [];
        for (const li of Array.from(el.children)) {
          if (li.localName !== 'list-item') continue;
          const innerHtml = await renderBlockNodes(Array.from(li.children));
          items.push(`<li>${innerHtml}</li>`);
        }
        if (items.length > 0) parts.push(`<ul>${items.join('')}</ul>`);
      } else if (tag === 'table') {
        const rowsHtml: string[] = [];
        const allRows = Array.from(el.getElementsByTagNameNS('*', 'table-row'));
        for (const tr of allRows) {
          const cellsHtml: string[] = [];
          for (const tc of Array.from(tr.children)) {
            if (tc.localName !== 'table-cell') continue;
            const repeat = Math.min(20, parseInt(getAttrLocal(tc, 'number-columns-repeated') ?? '1', 10) || 1);
            const colSpan = parseInt(getAttrLocal(tc, 'number-columns-spanned') ?? '1', 10) || 1;
            const rowSpan = parseInt(getAttrLocal(tc, 'number-rows-spanned') ?? '1', 10) || 1;
            const cellStyle = resolveOdfStyle(getAttrLocal(tc, 'style-name'), bundle);
            const cellInner = await renderBlockNodes(Array.from(tc.children));
            const bgCss = cellStyle.bgColor ? `background-color:${cellStyle.bgColor};` : '';
            const spanAttrs = `${colSpan > 1 ? ` colspan="${colSpan}"` : ''}${rowSpan > 1 ? ` rowspan="${rowSpan}"` : ''}`;
            for (let r = 0; r < repeat; r++) {
              cellsHtml.push(
                `<td${spanAttrs} style="border:1px solid var(--border);padding:8px 10px;vertical-align:top;${bgCss}">${cellInner || '&nbsp;'}</td>`
              );
            }
          }
          if (cellsHtml.length > 0) rowsHtml.push(`<tr>${cellsHtml.join('')}</tr>`);
        }
        if (rowsHtml.length > 0) {
          parts.push(
            `<table style="width:100%;border-collapse:collapse;margin:16px 0;"><tbody>${rowsHtml.join('')}</tbody></table>`
          );
        }
      } else if (tag === 'section') {
        parts.push(await renderBlockNodes(Array.from(el.children)));
      }
    }

    return parts.join('');
  };

  const textBody = contentDoc.getElementsByTagNameNS('*', 'text')[0];
  const html = textBody ? await renderBlockNodes(Array.from(textBody.children)) : '';

  return {
    html: html || `<p>${escapeHtml(file.name)}</p>`,
    plainText: plainParts.join('').replace(/\n{3,}/g, '\n\n').trim() || file.name,
  };
}

// ============================================================================
// 2. OpenDocument Presentation (.odp) -> Full Visual PresentationData
// ============================================================================

export async function parseOdpFull(file: File): Promise<PresentationData> {
  const slides: SlideItem[] = [];
  let pageWidthCm = 28; // standard 16:9 / 4:3 fallback
  let pageHeightCm = 21;

  try {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const parser = new DOMParser();

    const contentFile = zip.files['content.xml'];
    if (!contentFile) throw new Error('Missing content.xml');
    const contentDoc = parser.parseFromString(await contentFile.async('string'), 'application/xml');
    const stylesFile = zip.files['styles.xml'];
    const stylesDoc = stylesFile
      ? parser.parseFromString(await stylesFile.async('string'), 'application/xml')
      : null;

    const bundle: OdfStyleBundle = { styles: new Map(), gradients: new Map(), fillImages: new Map() };
    collectOdfStyles(stylesDoc, bundle);
    collectOdfStyles(contentDoc, bundle);

    // Read exact slide dimensions from styles.xml <style:page-layout-properties>
    const pageLayoutProps =
      stylesDoc?.getElementsByTagNameNS('*', 'page-layout-properties')[0] ||
      contentDoc.getElementsByTagNameNS('*', 'page-layout-properties')[0];
    if (pageLayoutProps) {
      const w = parseLengthCm(getAttrLocal(pageLayoutProps, 'page-width'));
      const h = parseLengthCm(getAttrLocal(pageLayoutProps, 'page-height'));
      if (w > 1 && h > 1) {
        pageWidthCm = w;
        pageHeightCm = h;
      }
    }

    // Collect master pages by name
    const masterPageMap = new Map<string, Element>();
    if (stylesDoc) {
      for (const mp of Array.from(stylesDoc.getElementsByTagNameNS('*', 'master-page'))) {
        const name = getAttrLocal(mp, 'name');
        if (name) masterPageMap.set(name, mp);
      }
    }

    const resolveBackgroundFromStyle = async (
      styleName: string | null | undefined
    ): Promise<{ bgColor?: string; bgGradient?: string; bgImage?: string }> => {
      const st = resolveOdfStyle(styleName, bundle);
      if (st.fillType === 'bitmap' && st.fillImageName) {
        const href = bundle.fillImages.get(st.fillImageName);
        const src = await readZipImageDataUrl(zip, href ?? null);
        if (src) return { bgImage: src };
      }
      if (st.fillType === 'gradient' && st.fillGradientName) {
        const g = bundle.gradients.get(st.fillGradientName);
        if (g) {
          const gradient =
            g.style === 'radial' || g.style === 'ellipsoid'
              ? `radial-gradient(ellipse at center, ${g.startColor} 0%, ${g.endColor} 100%)`
              : `linear-gradient(${Math.round((180 - g.angleDeg + 360) % 360)}deg, ${g.startColor} 0%, ${g.endColor} 100%)`;
          return { bgColor: g.startColor, bgGradient: gradient };
        }
      }
      if (st.fillColor) return { bgColor: st.fillColor };
      return {};
    };

    const parseTextParagraphs = (
      container: Element,
      defaultColor: string,
      isTitleBox: boolean
    ): SlideTextParagraph[] => {
      const paragraphs: SlideTextParagraph[] = [];

      const visitParaContainer = (node: Element, isBulletList: boolean) => {
        for (const ch of Array.from(node.children)) {
          const tag = ch.localName;
          if (tag === 'list') {
            for (const li of Array.from(ch.children)) {
              if (li.localName === 'list-item') visitParaContainer(li, true);
            }
          } else if (tag === 'p' || tag === 'h') {
            const pSt = resolveOdfStyle(getAttrLocal(ch, 'style-name'), bundle);
            const baseFontSize = pSt.fontSizePt ?? (isTitleBox ? 32 : 18);
            const baseBold = pSt.bold ?? isTitleBox;
            const baseColor = pSt.color ?? defaultColor;
            const align: 'left' | 'center' | 'right' =
              pSt.align === 'center' ? 'center' : pSt.align === 'right' ? 'right' : 'left';

            const runs: SlideTextRun[] = [];
            const walkRuns = (el: Element, curStyle: OdfStyleProps) => {
              for (const n of Array.from(el.childNodes)) {
                if (n.nodeType === Node.TEXT_NODE) {
                  const t = n.textContent ?? '';
                  if (t) {
                    runs.push({
                      text: t,
                      bold: curStyle.bold ?? baseBold,
                      italic: curStyle.italic ?? false,
                      underline: curStyle.underline ?? false,
                      fontSize: curStyle.fontSizePt ?? baseFontSize,
                      color: curStyle.color ?? baseColor,
                    });
                  }
                } else if (n.nodeType === Node.ELEMENT_NODE) {
                  const ce = n as Element;
                  if (ce.localName === 's') {
                    const cnt = parseInt(getAttrLocal(ce, 'c') ?? '1', 10) || 1;
                    runs.push({ text: ' '.repeat(cnt), fontSize: baseFontSize, color: baseColor });
                  } else if (ce.localName === 'line-break') {
                    runs.push({ text: '\n', fontSize: baseFontSize, color: baseColor });
                  } else if (ce.localName === 'span' || ce.localName === 'a') {
                    const merged = { ...curStyle, ...resolveOdfStyle(getAttrLocal(ce, 'style-name'), bundle) };
                    walkRuns(ce, merged);
                  } else {
                    walkRuns(ce, curStyle);
                  }
                }
              }
            };
            walkRuns(ch, pSt);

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
                bullet: isBulletList,
              });
            }
          }
        }
      };

      visitParaContainer(container, false);
      return paragraphs;
    };

    const walkDrawElements = async (
      nodes: Element[],
      defaultTextColor: string,
      skipPlaceholders: boolean
    ): Promise<SlideElement[]> => {
      const elements: SlideElement[] = [];

      for (const el of nodes) {
        const tag = el.localName;
        if (tag === 'notes') continue;

        if (tag === 'g') {
          const inner = await walkDrawElements(Array.from(el.children), defaultTextColor, skipPlaceholders);
          elements.push(...inner);
          continue;
        }

        const presClass = getAttrLocal(el, 'class') ?? '';
        const isPlaceholder = getAttrLocal(el, 'placeholder') === 'true';
        if (skipPlaceholders && (isPlaceholder || presClass === 'title' || presClass === 'outline' || presClass === 'subtitle' || presClass === 'notes' || presClass === 'page-number' || presClass === 'date-time' || presClass === 'footer')) {
          continue;
        }
        if (presClass === 'page-number' || presClass === 'date-time' || presClass === 'footer') continue;

        const xCm = parseLengthCm(getAttrLocal(el, 'x'));
        const yCm = parseLengthCm(getAttrLocal(el, 'y'));
        const wCm = parseLengthCm(getAttrLocal(el, 'width'));
        const hCm = parseLengthCm(getAttrLocal(el, 'height'));

        if (tag === 'line') {
          const x1 = parseLengthCm(getAttrLocal(el, 'x1'));
          const y1 = parseLengthCm(getAttrLocal(el, 'y1'));
          const x2 = parseLengthCm(getAttrLocal(el, 'x2'));
          const y2 = parseLengthCm(getAttrLocal(el, 'y2'));
          const st = resolveOdfStyle(getAttrLocal(el, 'style-name'), bundle);
          if (st.strokeColor && !st.strokeNone) {
            elements.push({
              id: crypto.randomUUID(),
              kind: 'shape',
              shapeType: 'line',
              x: (Math.min(x1, x2) / pageWidthCm) * 100,
              y: (Math.min(y1, y2) / pageHeightCm) * 100,
              w: (Math.abs(x2 - x1) / pageWidthCm) * 100,
              h: (Math.abs(y2 - y1) / pageHeightCm) * 100,
              strokeColor: st.strokeColor,
              strokeWidth: st.strokeWidth ?? 1.5,
            });
          }
          continue;
        }

        if (wCm <= 0 || hCm <= 0) continue;
        const pctBox = {
          x: (xCm / pageWidthCm) * 100,
          y: (yCm / pageHeightCm) * 100,
          w: (wCm / pageWidthCm) * 100,
          h: (hCm / pageHeightCm) * 100,
        };

        const gStyle = {
          ...resolveOdfStyle(getAttrLocal(el, 'style-name'), bundle),
          ...resolveOdfStyle(getAttrLocal(el, 'text-style-name'), bundle),
        };

        const fillColor = gStyle.fillType === 'none' ? undefined : gStyle.fillColor;
        const strokeColor = gStyle.strokeNone ? undefined : gStyle.strokeColor;

        if (tag === 'frame') {
          // 1. Embedded Chart Object
          const objEl = Array.from(el.children).find((c) => c.localName === 'object');
          if (objEl) {
            const chart = await parseOdfEmbeddedChart(zip, getAttrLocal(objEl, 'href') ?? '', parser);
            if (chart) {
              elements.push({ id: crypto.randomUUID(), kind: 'chart', ...pctBox, chart });
              continue;
            }
          }

          // 2. Embedded Table
          const tblEl = Array.from(el.children).find((c) => c.localName === 'table');
          if (tblEl) {
            const rows: SlideTableCell[][] = [];
            for (const tr of Array.from(tblEl.getElementsByTagNameNS('*', 'table-row'))) {
              const row: SlideTableCell[] = [];
              for (const tc of Array.from(tr.children)) {
                if (tc.localName !== 'table-cell') continue;
                const cellSt = resolveOdfStyle(getAttrLocal(tc, 'style-name'), bundle);
                const text = tc.textContent?.trim() ?? '';
                const bg = cellSt.bgColor;
                row.push({
                  text,
                  bgColor: bg,
                  textColor: cellSt.color || (bg && isDarkHex(bg) ? '#ffffff' : defaultTextColor),
                  bold: cellSt.bold ?? rows.length === 0,
                  align: cellSt.align === 'center' ? 'center' : cellSt.align === 'right' ? 'right' : 'left',
                  colSpan: parseInt(getAttrLocal(tc, 'number-columns-spanned') ?? '1', 10) || 1,
                  rowSpan: parseInt(getAttrLocal(tc, 'number-rows-spanned') ?? '1', 10) || 1,
                });
              }
              if (row.length > 0) rows.push(row);
            }
            if (rows.length > 0) {
              elements.push({ id: crypto.randomUUID(), kind: 'table', ...pctBox, tableRows: rows });
              continue;
            }
          }

          // 3. Embedded Image
          const imgEl = Array.from(el.children).find((c) => c.localName === 'image');
          if (imgEl) {
            const src = await readZipImageDataUrl(zip, getAttrLocal(imgEl, 'href'));
            if (src) {
              elements.push({ id: crypto.randomUUID(), kind: 'image', ...pctBox, src });
              continue;
            }
          }

          // 4. Text Box
          const txBox = Array.from(el.children).find((c) => c.localName === 'text-box');
          if (txBox) {
            const isTitle = presClass === 'title';
            const paragraphs = parseTextParagraphs(txBox, defaultTextColor, isTitle);
            if (paragraphs.length > 0) {
              elements.push({
                id: crypto.randomUUID(),
                kind: 'text',
                ...pctBox,
                fillColor,
                strokeColor,
                paragraphs,
              });
              continue;
            }
          }
        }

        // 5. Vector Shapes (custom-shape, rect, ellipse, circle, polygon)
        if (tag === 'custom-shape' || tag === 'rect' || tag === 'ellipse' || tag === 'circle' || tag === 'polygon') {
          let shapeType = 'rect';
          if (tag === 'ellipse' || tag === 'circle') {
            shapeType = 'ellipse';
          } else if (tag === 'custom-shape') {
            const geom = el.getElementsByTagNameNS('*', 'enhanced-geometry')[0];
            const gType = (getAttrLocal(geom, 'type') ?? '').toLowerCase();
            if (gType.includes('ellipse') || gType.includes('circle')) shapeType = 'ellipse';
            else if (gType.includes('round')) shapeType = 'roundRect';
            else if (gType.includes('right-triangle')) shapeType = 'rtTriangle';
            else if (gType.includes('isosceles-triangle') || gType.includes('triangle')) shapeType = 'triangle';
            else if (gType.includes('diamond')) shapeType = 'diamond';
            else if (gType.includes('parallelogram')) shapeType = 'parallelogram';
            else if (gType.includes('trapezoid')) shapeType = 'trapezoid';
            else if (gType.includes('right-arrow')) shapeType = 'rightArrow';
          }

          const paragraphs = parseTextParagraphs(el, fillColor && isDarkHex(fillColor) ? '#ffffff' : defaultTextColor, false);
          if (paragraphs.length > 0) {
            elements.push({
              id: crypto.randomUUID(),
              kind: 'text',
              shapeType,
              ...pctBox,
              fillColor,
              strokeColor,
              strokeWidth: gStyle.strokeWidth,
              valign: 'middle',
              paragraphs,
            });
          } else if (fillColor || strokeColor) {
            elements.push({
              id: crypto.randomUUID(),
              kind: 'shape',
              shapeType,
              ...pctBox,
              fillColor,
              strokeColor,
              strokeWidth: gStyle.strokeWidth,
            });
          }
        }
      }

      return elements;
    };

    const pages = Array.from(contentDoc.getElementsByTagNameNS('*', 'page'));
    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      const masterName = getAttrLocal(page, 'master-page-name');
      const masterPage = masterName ? masterPageMap.get(masterName) : undefined;

      const pageBg = await resolveBackgroundFromStyle(getAttrLocal(page, 'style-name'));
      const masterBg =
        !pageBg.bgColor && !pageBg.bgGradient && !pageBg.bgImage && masterPage
          ? await resolveBackgroundFromStyle(getAttrLocal(masterPage, 'style-name'))
          : {};

      const bgColor = pageBg.bgColor || masterBg.bgColor || '#ffffff';
      const bgGradient = pageBg.bgGradient || masterBg.bgGradient;
      const bgImage = pageBg.bgImage || masterBg.bgImage;
      const defaultTextColor = isDarkHex(bgColor) ? '#ffffff' : '#111827';

      const elements: SlideElement[] = [];
      if (masterPage) {
        const masterEls = await walkDrawElements(Array.from(masterPage.children), defaultTextColor, true);
        elements.push(...masterEls);
      }
      const pageEls = await walkDrawElements(Array.from(page.children), defaultTextColor, false);
      elements.push(...pageEls);

      const notesEl = page.getElementsByTagNameNS('*', 'notes')[0];
      const notes = notesEl?.textContent?.trim() ?? '';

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
    // fallback below
  }

  const aspect = pageWidthCm / Math.max(1, pageHeightCm);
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
