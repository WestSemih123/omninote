import * as XLSX from 'xlsx';
import { inflate } from 'pako';
import { convertMetafileToSvgDataUrl, convertMetafileToDataUrl } from 'emf-converter';
import { parsePptxFull } from './pptxParser';
import type {
  PresentationData,
  SlideElement,
  SlideItem,
  SlideTextParagraph,
  SlideTextRun,
} from '../types';

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function rgbHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0'))
      .join('')
  );
}

function isDarkHex(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

interface RecHeader {
  ver: number;
  inst: number;
  type: number;
  len: number;
  dataStart: number;
  end: number;
}

function readRec(view: DataView, offset: number, limit: number): RecHeader | null {
  if (offset + 8 > limit) return null;
  const verInst = view.getUint16(offset, true);
  const type = view.getUint16(offset + 2, true);
  const len = view.getUint32(offset + 4, true);
  const dataStart = offset + 8;
  const end = dataStart + len;
  if (end > limit) return null;
  return {
    ver: verInst & 0x0f,
    inst: (verInst >> 4) & 0x0fff,
    type,
    len,
    dataStart,
    end,
  };
}

function iterChildren(view: DataView, start: number, end: number): RecHeader[] {
  const out: RecHeader[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    const rec = readRec(view, pos, end);
    if (!rec) break;
    out.push(rec);
    pos = rec.end;
  }
  return out;
}

function wrapDibAsBmp(dibBytes: Uint8Array): Uint8Array {
  const fileSize = 14 + dibBytes.length;
  const headerSize =
    dibBytes.length >= 4
      ? new DataView(dibBytes.buffer, dibBytes.byteOffset, 4).getUint32(0, true)
      : 40;
  const bpp =
    dibBytes.length >= 16
      ? new DataView(dibBytes.buffer, dibBytes.byteOffset, 16).getUint16(14, true)
      : 24;
  const colorsUsed =
    dibBytes.length >= 36
      ? new DataView(dibBytes.buffer, dibBytes.byteOffset, 36).getUint32(32, true)
      : 0;
  const paletteSize = bpp <= 8 ? (colorsUsed || 1 << bpp) * 4 : 0;
  const pixelOffset = 14 + headerSize + paletteSize;

  const bmp = new Uint8Array(fileSize);
  const dv = new DataView(bmp.buffer);
  bmp[0] = 0x42; // 'B'
  bmp[1] = 0x4d; // 'M'
  dv.setUint32(2, fileSize, true);
  dv.setUint32(10, pixelOffset, true);
  bmp.set(dibBytes, 14);
  return bmp;
}

// Extract image data URL (PNG, JPEG, DIB/BMP, EMF, WMF) from a Pictures stream record at `offset`
async function extractBlipAt(
  picBytes: Uint8Array,
  picView: DataView,
  offset: number
): Promise<string | undefined> {
  const rec = readRec(picView, offset, picBytes.length);
  if (!rec) return undefined;
  const payload = picBytes.subarray(rec.dataStart, rec.end);

  // EMF (0xF01A) & WMF (0xF01B) — OfficeArtMetafileHeader (zlib-compressed or raw!)
  if (rec.type === 0xf01a || rec.type === 0xf01b) {
    try {
      const hasSecondUid =
        (rec.type === 0xf01a && rec.inst === 0x3d5) ||
        (rec.type === 0xf01b && rec.inst === 0x217);
      const uidLen = hasSecondUid ? 32 : 16;
      const metaHeaderLen = 34;
      if (payload.length > uidLen + metaHeaderLen) {
        const fCompression = payload[uidLen + 32];
        const rawSlice = payload.subarray(uidLen + metaHeaderLen);
        const metaBytes = fCompression === 0x00 ? inflate(rawSlice) : rawSlice;
        const svgUrl = await convertMetafileToSvgDataUrl(metaBytes);
        if (svgUrl) return svgUrl;
        const pngUrl = await convertMetafileToDataUrl(metaBytes);
        if (pngUrl) return pngUrl;
      }
    } catch {
      return undefined;
    }
    return undefined;
  }

  // PNG (0xF01E)
  if (rec.type === 0xf01e) {
    for (let i = 0; i <= Math.min(48, payload.length - 8); i++) {
      if (
        payload[i] === 0x89 &&
        payload[i + 1] === 0x50 &&
        payload[i + 2] === 0x4e &&
        payload[i + 3] === 0x47
      ) {
        return `data:image/png;base64,${uint8ToBase64(payload.subarray(i))}`;
      }
    }
  }
  // JPEG (0xF01D or 0xF02A)
  if (rec.type === 0xf01d || rec.type === 0xf02a) {
    for (let i = 0; i <= Math.min(48, payload.length - 4); i++) {
      if (payload[i] === 0xff && payload[i + 1] === 0xd8 && payload[i + 2] === 0xff) {
        return `data:image/jpeg;base64,${uint8ToBase64(payload.subarray(i))}`;
      }
    }
  }
  // DIB (0xF01F)
  if (rec.type === 0xf01f) {
    const skip = rec.inst === 0x7a9 ? 33 : 17;
    if (payload.length > skip + 40) {
      const bmp = wrapDibAsBmp(payload.subarray(skip));
      return `data:image/bmp;base64,${uint8ToBase64(bmp)}`;
    }
  }
  return undefined;
}

// Parse 1-based BLIP index -> data URL map from BStoreContainer + Pictures stream
async function parseBlipStore(
  _docBytes: Uint8Array,
  docView: DataView,
  docEnd: number,
  picBytes: Uint8Array | null
): Promise<Map<number, string>> {
  const blips = new Map<number, string>();
  if (!picBytes || picBytes.length < 8) return blips;
  const picView = new DataView(picBytes.buffer, picBytes.byteOffset, picBytes.byteLength);

  // Collect FBSE foDelay entries first, then decode asynchronously
  const entries: { idx: number; foDelay: number }[] = [];
  let foundBStore = false;
  const findBStore = (start: number, end: number) => {
    for (const rec of iterChildren(docView, start, end)) {
      if (rec.type === 0xf001) {
        foundBStore = true;
        let idx = 1;
        for (const fbse of iterChildren(docView, rec.dataStart, rec.end)) {
          if (fbse.type === 0xf007 && fbse.len >= 36) {
            const foDelay = docView.getUint32(fbse.dataStart + 28, true);
            entries.push({ idx, foDelay });
            idx++;
          }
        }
        return;
      }
      if (rec.ver === 0x0f) {
        findBStore(rec.dataStart, rec.end);
        if (foundBStore) return;
      }
    }
  };
  findBStore(0, docEnd);

  for (const e of entries) {
    const url = await extractBlipAt(picBytes, picView, e.foDelay);
    if (url) blips.set(e.idx, url);
  }

  // Fallback: sequential scan of Pictures stream if BStore was not found
  if (blips.size === 0) {
    let idx = 1;
    let pos = 0;
    while (pos + 8 <= picBytes.length) {
      const rec = readRec(picView, pos, picBytes.length);
      if (!rec) break;
      const url = await extractBlipAt(picBytes, picView, pos);
      if (url) blips.set(idx, url);
      idx++;
      pos = rec.end;
    }
  }

  return blips;
}

function resolveColorRef(raw: number, scheme: string[]): string | undefined {
  const flag = (raw >>> 24) & 0xff;
  const r = raw & 0xff;
  const g = (raw >>> 8) & 0xff;
  const b = (raw >>> 16) & 0xff;
  if (flag === 0x08) {
    return scheme[r] ?? undefined;
  }
  if (flag === 0xfe || flag === 0x00 || flag === 0x02) {
    return rgbHex(r, g, b);
  }
  return undefined;
}

function parseColorSchemeAtom(view: DataView, rec: RecHeader): string[] {
  const out: string[] = [];
  for (let i = 0; i < 8 && rec.dataStart + i * 4 + 4 <= rec.end; i++) {
    const r = view.getUint8(rec.dataStart + i * 4);
    const g = view.getUint8(rec.dataStart + i * 4 + 1);
    const b = view.getUint8(rec.dataStart + i * 4 + 2);
    out.push(rgbHex(r, g, b));
  }
  return out;
}

interface FoptProps {
  pib?: number;
  fillBlip?: number;
  fillColorRaw?: number;
  fFilled?: boolean;
  lineColorRaw?: number;
  fLine?: boolean;
}

function parseFopt(view: DataView, rec: RecHeader): FoptProps {
  const props: FoptProps = {};
  const count = rec.inst;
  for (let i = 0; i < count; i++) {
    const off = rec.dataStart + i * 6;
    if (off + 6 > rec.end) break;
    const pidRaw = view.getUint16(off, true);
    const pid = pidRaw & 0x3fff;
    const val = view.getUint32(off + 2, true);

    if (pid === 0x0104) props.pib = val;
    else if (pid === 0x0186) props.fillBlip = val;
    else if (pid === 0x0181) props.fillColorRaw = val;
    else if (pid === 0x01bf) {
      if ((val & 0x00100000) !== 0) {
        props.fFilled = (val & 0x00000010) !== 0;
      }
    } else if (pid === 0x01c0) props.lineColorRaw = val;
    else if (pid === 0x01ff) {
      if ((val & 0x00080000) !== 0) {
        props.fLine = (val & 0x00000008) !== 0;
      }
    }
  }
  return props;
}

interface AnchorBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function parseClientAnchor(view: DataView, rec: RecHeader): AnchorBox | null {
  if (rec.len === 8) {
    const top = view.getInt16(rec.dataStart, true);
    const left = view.getInt16(rec.dataStart + 2, true);
    const right = view.getInt16(rec.dataStart + 4, true);
    const bottom = view.getInt16(rec.dataStart + 6, true);
    if (right > left && bottom > top) return { left, top, right, bottom };
  } else if (rec.len >= 16) {
    const top = view.getInt32(rec.dataStart, true);
    const left = view.getInt32(rec.dataStart + 4, true);
    const right = view.getInt32(rec.dataStart + 8, true);
    const bottom = view.getInt32(rec.dataStart + 12, true);
    if (right > left && bottom > top) return { left, top, right, bottom };
  }
  return null;
}

function parseChildAnchor(view: DataView, rec: RecHeader): AnchorBox | null {
  if (rec.len < 16) return null;
  const left = view.getInt32(rec.dataStart, true);
  const top = view.getInt32(rec.dataStart + 4, true);
  const right = view.getInt32(rec.dataStart + 8, true);
  const bottom = view.getInt32(rec.dataStart + 12, true);
  if (right > left && bottom > top) return { left, top, right, bottom };
  return null;
}

function parseClientTextbox(
  bytes: Uint8Array,
  view: DataView,
  rec: RecHeader,
  scheme: string[],
  defaultTextColor: string
): SlideTextParagraph[] {
  const utf16 = new TextDecoder('utf-16le', { fatal: false });
  const latin = new TextDecoder('windows-1254', { fatal: false });

  let textType = -1;
  let fullText = '';
  let styleRec: RecHeader | null = null;

  for (const ch of iterChildren(view, rec.dataStart, rec.end)) {
    if (ch.type === 0x0f9f && ch.len >= 4) {
      textType = view.getUint32(ch.dataStart, true);
    } else if (ch.type === 0x0fa0) {
      fullText = utf16.decode(bytes.subarray(ch.dataStart, ch.end));
    } else if (ch.type === 0x0fa8) {
      fullText = latin.decode(bytes.subarray(ch.dataStart, ch.end));
    } else if (ch.type === 0x0fa1) {
      styleRec = ch;
    }
  }

  if (!fullText.trim()) return [];
  const isTitle = textType === 0 || textType === 6;
  const defaultSize = isTitle ? 32 : 18;
  const defaultColor = isTitle ? scheme[3] || defaultTextColor : scheme[1] || defaultTextColor;

  // Parse StyleTextPropAtom (0x0FA1) for exact paragraph & character run styling!
  interface CharStyleSpan {
    len: number;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    fontSize?: number;
    color?: string;
  }
  interface ParaStyleSpan {
    len: number;
    bullet?: boolean;
    align?: 'left' | 'center' | 'right';
  }

  const paraSpans: ParaStyleSpan[] = [];
  const charSpans: CharStyleSpan[] = [];

  if (styleRec) {
    try {
      let pos = styleRec.dataStart;
      const targetLen = fullText.length + 1;

      // 1. Paragraph run array
      let pCovered = 0;
      while (pCovered < targetLen && pos + 8 <= styleRec.end) {
        const count = view.getUint32(pos, true);
        pos += 4;
        pos += 2; // indentLevel
        const mask = view.getUint32(pos, true);
        pos += 4;

        let bullet: boolean | undefined;
        let align: 'left' | 'center' | 'right' | undefined;

        if (mask & 0x0000000f) {
          const bFlags = view.getUint16(pos, true);
          pos += 2;
          if (mask & 0x00000001) bullet = (bFlags & 0x0001) !== 0;
        }
        if (mask & 0x00000080) pos += 2; // bulletChar
        if (mask & 0x00000010) pos += 2; // bulletFont
        if (mask & 0x00000040) pos += 2; // bulletSize
        if (mask & 0x00000020) pos += 4; // bulletColor
        if (mask & 0x00000800) {
          const al = view.getUint16(pos, true);
          pos += 2;
          align = al === 1 ? 'center' : al === 2 ? 'right' : 'left';
        }
        if (mask & 0x00001000) pos += 2; // lineSpacing
        if (mask & 0x00002000) pos += 2; // spaceBefore
        if (mask & 0x00004000) pos += 2; // spaceAfter
        if (mask & 0x00000100) pos += 2; // leftMargin
        if (mask & 0x00000400) pos += 2; // indent
        if (mask & 0x00008000) pos += 2; // defaultTabSize
        if (mask & 0x00100000) {
          const tabCount = view.getUint16(pos, true);
          pos += 2 + tabCount * 4;
        }
        if (mask & 0x00010000) pos += 2; // fontAlign
        if (mask & 0x000e0000) pos += 2; // wrapFlags
        if (mask & 0x00200000) pos += 2; // textDirection

        paraSpans.push({ len: count, bullet, align });
        pCovered += count;
        if (count === 0) break;
      }

      // 2. Character run array
      let cCovered = 0;
      while (cCovered < targetLen && pos + 8 <= styleRec.end) {
        const count = view.getUint32(pos, true);
        pos += 4;
        const mask = view.getUint32(pos, true);
        pos += 4;

        let bold: boolean | undefined;
        let italic: boolean | undefined;
        let underline: boolean | undefined;
        let fontSize: number | undefined;
        let color: string | undefined;

        if (mask & 0x0000ffff) {
          const cf = view.getUint16(pos, true);
          pos += 2;
          if (mask & 0x0001) bold = (cf & 0x0001) !== 0;
          if (mask & 0x0002) italic = (cf & 0x0002) !== 0;
          if (mask & 0x0004) underline = (cf & 0x0004) !== 0;
        }
        if (mask & 0x00010000) pos += 2; // typeface
        if (mask & 0x00200000) pos += 2; // oldEAFont
        if (mask & 0x00400000) pos += 2; // ansiFont
        if (mask & 0x00800000) pos += 2; // symbolFont
        if (mask & 0x00020000) {
          fontSize = view.getUint16(pos, true);
          pos += 2;
        }
        if (mask & 0x00040000) {
          const cRaw = view.getUint32(pos, true);
          pos += 4;
          color = resolveColorRef(cRaw, scheme);
        }
        if (mask & 0x00080000) pos += 2; // position

        charSpans.push({ len: count, bold, italic, underline, fontSize, color });
        cCovered += count;
        if (count === 0) break;
      }
    } catch {
      // Fallback to defaults if style atom has uncommon extension flags
    }
  }

  // Split text into paragraphs and map character styles cleanly
  const paragraphs: SlideTextParagraph[] = [];
  const rawLines = fullText.split(/\r\n|\r|\n/);

  let charOffset = 0;
  const styleAt = (idx: number): CharStyleSpan => {
    let acc = 0;
    for (const sp of charSpans) {
      if (idx < acc + sp.len) return sp;
      acc += sp.len;
    }
    return { len: 1 };
  };
  const paraStyleAt = (idx: number): ParaStyleSpan => {
    let acc = 0;
    for (const sp of paraSpans) {
      if (idx < acc + sp.len) return sp;
      acc += sp.len;
    }
    return { len: 1 };
  };

  for (const line of rawLines) {
    const lineStart = charOffset;
    charOffset += line.length + 1;
    const cleanLine = line.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
    if (!cleanLine.trim()) continue;

    const pStyle = paraStyleAt(lineStart);
    const runs: SlideTextRun[] = [];

    // Group contiguous chars with identical style into runs
    let curRun: SlideTextRun | null = null;
    for (let i = 0; i < cleanLine.length; i++) {
      const cs = styleAt(lineStart + i);
      const rColor = cs.color ?? defaultColor;
      const rSize = cs.fontSize ?? defaultSize;
      const rBold = cs.bold ?? isTitle;
      const rItalic = cs.italic ?? false;
      const rUnder = cs.underline ?? false;

      if (
        curRun &&
        curRun.color === rColor &&
        curRun.fontSize === rSize &&
        curRun.bold === rBold &&
        curRun.italic === rItalic
      ) {
        curRun.text += cleanLine[i];
      } else {
        if (curRun) runs.push(curRun);
        curRun = {
          text: cleanLine[i],
          color: rColor,
          fontSize: rSize,
          bold: rBold,
          italic: rItalic,
          underline: rUnder,
        };
      }
    }
    if (curRun) runs.push(curRun);

    paragraphs.push({
      text: cleanLine,
      runs,
      bold: runs[0]?.bold ?? isTitle,
      italic: runs[0]?.italic ?? false,
      fontSize: runs[0]?.fontSize ?? defaultSize,
      color: runs[0]?.color ?? defaultColor,
      align: pStyle.align ?? 'left',
      bullet: pStyle.bullet ?? false,
    });
  }

  return paragraphs;
}

interface CoordMapper {
  map: (box: AnchorBox) => { x: number; y: number; w: number; h: number };
}

function extractDrawingElements(
  bytes: Uint8Array,
  view: DataView,
  ppDrawingRec: RecHeader,
  slideW: number,
  slideH: number,
  scheme: string[],
  blips: Map<number, string>,
  skipPlaceholders: boolean
): { elements: SlideElement[]; bgColor?: string; bgImage?: string } {
  const elements: SlideElement[] = [];
  let bgColor: string | undefined;
  let bgImage: string | undefined;

  const rootMapper: CoordMapper = {
    map: (b) => ({
      x: (b.left / slideW) * 100,
      y: (b.top / slideH) * 100,
      w: ((b.right - b.left) / slideW) * 100,
      h: ((b.bottom - b.top) / slideH) * 100,
    }),
  };

  const defaultTextColor = scheme[1] || '#111827';

  const walkSpgr = (rec: RecHeader, mapper: CoordMapper, isRootGroup: boolean) => {
    const children = iterChildren(view, rec.dataStart, rec.end);
    let subMapper = mapper;

    if (!isRootGroup && children.length > 0 && children[0].type === 0xf004) {
      // First SpContainer in a subgroup holds group SpgrAtom (0xF009) + Anchor!
      let groupCoordBox: AnchorBox | null = null;
      let groupAnchor: AnchorBox | null = null;
      for (const gc of iterChildren(view, children[0].dataStart, children[0].end)) {
        if (gc.type === 0xf009 && gc.len >= 16) {
          groupCoordBox = {
            left: view.getInt32(gc.dataStart, true),
            top: view.getInt32(gc.dataStart + 4, true),
            right: view.getInt32(gc.dataStart + 8, true),
            bottom: view.getInt32(gc.dataStart + 12, true),
          };
        } else if (gc.type === 0xf010) {
          groupAnchor = parseClientAnchor(view, gc);
        } else if (gc.type === 0xf00f) {
          groupAnchor = parseChildAnchor(view, gc);
        }
      }
      if (groupCoordBox && groupAnchor) {
        const mappedParent = mapper.map(groupAnchor);
        const gw = Math.max(1, groupCoordBox.right - groupCoordBox.left);
        const gh = Math.max(1, groupCoordBox.bottom - groupCoordBox.top);
        const gLeft = groupCoordBox.left;
        const gTop = groupCoordBox.top;
        subMapper = {
          map: (b) => ({
            x: mappedParent.x + ((b.left - gLeft) / gw) * mappedParent.w,
            y: mappedParent.y + ((b.top - gTop) / gh) * mappedParent.h,
            w: ((b.right - b.left) / gw) * mappedParent.w,
            h: ((b.bottom - b.top) / gh) * mappedParent.h,
          }),
        };
      }
    }

    for (let ci = 0; ci < children.length; ci++) {
      const ch = children[ci];
      if (ci === 0 && ch.type === 0xf004) continue; // group header shape

      if (ch.type === 0xf003) {
        walkSpgr(ch, subMapper, false);
        continue;
      }

      if (ch.type === 0xf004) {
        let isBackground = false;
        let isPlaceholder = false;
        let anchor: AnchorBox | null = null;
        let fopt: FoptProps = {};
        let textboxRec: RecHeader | null = null;

        for (const sc of iterChildren(view, ch.dataStart, ch.end)) {
          if (sc.type === 0xf00a && sc.len >= 8) {
            const flags = view.getUint32(sc.dataStart + 4, true);
            if ((flags & 0x0400) !== 0) isBackground = true;
          } else if (sc.type === 0xf00b || sc.type === 0xf121) {
            fopt = { ...fopt, ...parseFopt(view, sc) };
          } else if (sc.type === 0xf010) {
            anchor = parseClientAnchor(view, sc);
          } else if (sc.type === 0xf00f) {
            anchor = parseChildAnchor(view, sc);
          } else if (sc.type === 0xf00d) {
            textboxRec = sc;
          } else if (sc.type === 0xf011) {
            // ClientData: check for OEPlaceHolderAtom (0x0BC3)
            for (const cd of iterChildren(view, sc.dataStart, sc.end)) {
              if (cd.type === 0x0bc3) isPlaceholder = true;
            }
          }
        }

        if (isBackground) {
          if (fopt.fillBlip && blips.has(fopt.fillBlip)) {
            bgImage = blips.get(fopt.fillBlip);
          }
          if (fopt.fillColorRaw !== undefined && fopt.fFilled !== false) {
            bgColor = resolveColorRef(fopt.fillColorRaw, scheme);
          }
          continue;
        }

        if (skipPlaceholders && isPlaceholder) continue;
        if (!anchor) continue;

        const pct = subMapper.map(anchor);
        if (pct.w <= 0.2 || pct.h <= 0.2) continue;

        // Image shape (pib -> Pictures stream BLIP)
        if (fopt.pib && blips.has(fopt.pib)) {
          elements.push({
            id: crypto.randomUUID(),
            kind: 'image',
            ...pct,
            src: blips.get(fopt.pib),
          });
          continue;
        }

        const fillColor =
          fopt.fFilled === false
            ? undefined
            : fopt.fillColorRaw !== undefined
              ? resolveColorRef(fopt.fillColorRaw, scheme)
              : undefined;
        const strokeColor =
          fopt.fLine === false
            ? undefined
            : fopt.lineColorRaw !== undefined
              ? resolveColorRef(fopt.lineColorRaw, scheme)
              : undefined;

        const paragraphs = textboxRec
          ? parseClientTextbox(bytes, view, textboxRec, scheme, defaultTextColor)
          : [];

        if (paragraphs.length > 0) {
          elements.push({
            id: crypto.randomUUID(),
            kind: 'text',
            ...pct,
            fillColor,
            strokeColor,
            paragraphs,
          });
        } else if (fillColor || strokeColor) {
          elements.push({
            id: crypto.randomUUID(),
            kind: 'shape',
            ...pct,
            fillColor,
            strokeColor,
          });
        }
      }
    }
  };

  // PPDrawing -> DgContainer (0xF002) -> SpgrContainer (0xF003) & Background SpContainer (0xF004)
  for (const ch of iterChildren(view, ppDrawingRec.dataStart, ppDrawingRec.end)) {
    if (ch.type === 0xf002) {
      for (const dgCh of iterChildren(view, ch.dataStart, ch.end)) {
        if (dgCh.type === 0xf003) {
          walkSpgr(dgCh, rootMapper, true);
        } else if (dgCh.type === 0xf004) {
          // Background shape sits directly under DgContainer!
          let fopt: FoptProps = {};
          for (const sc of iterChildren(view, dgCh.dataStart, dgCh.end)) {
            if (sc.type === 0xf00b || sc.type === 0xf121) {
              fopt = { ...fopt, ...parseFopt(view, sc) };
            }
          }
          if (fopt.fillBlip && blips.has(fopt.fillBlip)) {
            bgImage = blips.get(fopt.fillBlip);
          }
          if (fopt.fillColorRaw !== undefined && fopt.fFilled !== false) {
            bgColor = resolveColorRef(fopt.fillColorRaw, scheme);
          }
        }
      }
    }
  }

  return { elements, bgColor, bgImage };
}

export async function parseLegacyPptFull(file: File): Promise<PresentationData> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);

  // Auto-detect ZIP-based .pptx renamed to .ppt
  if (bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return parsePptxFull(file);
  }

  try {
    const cfb = XLSX.CFB.read(bytes, { type: 'array' });
    const docEntry = XLSX.CFB.find(cfb, 'PowerPoint Document');
    const picEntry = XLSX.CFB.find(cfb, 'Pictures');

    if (!docEntry || !docEntry.content) {
      throw new Error('PowerPoint Document stream not found');
    }

    const docBytes = new Uint8Array(docEntry.content as Uint8Array);
    const docView = new DataView(docBytes.buffer, docBytes.byteOffset, docBytes.byteLength);
    const picBytes = picEntry?.content ? new Uint8Array(picEntry.content as Uint8Array) : null;

    const blips = await parseBlipStore(docBytes, docView, docBytes.length, picBytes);

    let slideW = 5760; // Default 4:3 (10 in * 576 master units)
    let slideH = 4320; // 7.5 in * 576

    interface MasterParsed {
      scheme: string[];
      bgColor?: string;
      bgImage?: string;
      elements: SlideElement[];
    }

    const fallbackScheme = [
      '#ffffff',
      '#000000',
      '#808080',
      '#000000',
      '#e5e7eb',
      '#b80000',
      '#2563eb',
      '#7c3aed',
    ];

    // 1. Build PersistDirectory map (persistId -> latest byte offset in PowerPoint Document)
    const persistOffsets = new Map<number, number>();
    for (const rec of iterChildren(docView, 0, docBytes.length)) {
      if (rec.type === 0x1772) {
        let pos = rec.dataStart;
        while (pos + 4 <= rec.end) {
          const info = docView.getUint32(pos, true);
          pos += 4;
          const startId = info & 0x000fffff;
          const count = (info >>> 20) & 0x0fff;
          for (let k = 0; k < count && pos + 4 <= rec.end; k++) {
            const off = docView.getUint32(pos, true);
            pos += 4;
            persistOffsets.set(startId + k, off);
          }
        }
      }
    }

    // 2. Find latest DocumentContainer (0x03E8)
    let latestDocRec: RecHeader | null = null;
    for (const rec of iterChildren(docView, 0, docBytes.length)) {
      if (rec.type === 0x03e8) latestDocRec = rec;
    }

    const orderedSlidePersistRefs: number[] = [];
    const masterRefs: { persistIdRef: number; slideId: number }[] = [];

    if (latestDocRec) {
      for (const ch of iterChildren(docView, latestDocRec.dataStart, latestDocRec.end)) {
        if (ch.type === 0x03e9 && ch.len >= 8) {
          const w = docView.getInt32(ch.dataStart, true);
          const h = docView.getInt32(ch.dataStart + 4, true);
          if (w > 500 && h > 500 && w < 30000 && h < 30000) {
            slideW = w;
            slideH = h;
          }
        } else if (ch.type === 0x0ff0) {
          // SlideListWithText: inst 0 = slides, inst 1 = masters
          for (const slCh of iterChildren(docView, ch.dataStart, ch.end)) {
            if (slCh.type === 0x03f3 && slCh.len >= 20) {
              const persistIdRef = docView.getUint32(slCh.dataStart, true);
              const slideId = docView.getUint32(slCh.dataStart + 12, true);
              if (ch.inst === 0) orderedSlidePersistRefs.push(persistIdRef);
              else if (ch.inst === 1) masterRefs.push({ persistIdRef, slideId });
            }
          }
        }
      }
    }

    // 3. Parse all Masters (MainMaster 0x03F8 & TitleMaster 0x03EE with master slideId)
    const mastersById = new Map<number, MasterParsed>();
    let defaultMaster: MasterParsed = { scheme: fallbackScheme, elements: [] };

    const parseMasterAt = (rec: RecHeader): MasterParsed => {
      let scheme = fallbackScheme;
      let ppDrawing: RecHeader | null = null;
      for (const ch of iterChildren(docView, rec.dataStart, rec.end)) {
        if (ch.type === 0x07f0) scheme = parseColorSchemeAtom(docView, ch);
        else if (ch.type === 0x040c) ppDrawing = ch;
      }
      if (ppDrawing) {
        const parsed = extractDrawingElements(
          docBytes,
          docView,
          ppDrawing,
          slideW,
          slideH,
          scheme,
          blips,
          true
        );
        return {
          scheme,
          bgColor: parsed.bgColor || scheme[0],
          bgImage: parsed.bgImage,
          elements: parsed.elements,
        };
      }
      return { scheme, bgColor: scheme[0], elements: [] };
    };

    for (const mRef of masterRefs) {
      const off = persistOffsets.get(mRef.persistIdRef);
      if (off !== undefined) {
        const mRec = readRec(docView, off, docBytes.length);
        if (mRec) {
          const parsedM = parseMasterAt(mRec);
          mastersById.set(mRef.slideId, parsedM);
          if (mastersById.size === 1) defaultMaster = parsedM;
        }
      }
    }

    // Fallback scan for MainMaster if masterRefs wasn't resolved
    if (mastersById.size === 0) {
      for (const rec of iterChildren(docView, 0, docBytes.length)) {
        if (rec.type === 0x03f8) {
          defaultMaster = parseMasterAt(rec);
        }
      }
    }

    // 4. Collect ordered SlideContainers (using PersistDirectory if available, else top-level scan)
    const rawSlideContainers: RecHeader[] = [];
    if (orderedSlidePersistRefs.length > 0 && persistOffsets.size > 0) {
      for (const pid of orderedSlidePersistRefs) {
        const off = persistOffsets.get(pid);
        if (off !== undefined) {
          const rec = readRec(docView, off, docBytes.length);
          if (rec && rec.type === 0x03ee) rawSlideContainers.push(rec);
        }
      }
    }
    if (rawSlideContainers.length === 0) {
      for (const rec of iterChildren(docView, 0, docBytes.length)) {
        if (rec.type === 0x03ee) rawSlideContainers.push(rec);
      }
    }

    const slides: SlideItem[] = [];
    for (let i = 0; i < rawSlideContainers.length; i++) {
      const sRec = rawSlideContainers[i];
      let masterIdRef = 0;
      let followMasterObjects = true;
      let followMasterScheme = true;
      let followMasterBackground = true;
      let slideScheme: string[] | null = null;
      let ppDrawing: RecHeader | null = null;

      for (const ch of iterChildren(docView, sRec.dataStart, sRec.end)) {
        if (ch.type === 0x03ef && ch.len >= 24) {
          masterIdRef = docView.getUint32(ch.dataStart + 12, true);
          const flags = docView.getUint16(ch.dataStart + 20, true);
          followMasterObjects = (flags & 0x0001) !== 0;
          followMasterScheme = (flags & 0x0002) !== 0;
          followMasterBackground = (flags & 0x0004) !== 0;
        } else if (ch.type === 0x07f0) {
          slideScheme = parseColorSchemeAtom(docView, ch);
        } else if (ch.type === 0x040c) {
          ppDrawing = ch;
        }
      }

      const master = mastersById.get(masterIdRef) ?? defaultMaster;
      const activeScheme = !followMasterScheme && slideScheme ? slideScheme : master.scheme;
      const parsed = ppDrawing
        ? extractDrawingElements(
            docBytes,
            docView,
            ppDrawing,
            slideW,
            slideH,
            activeScheme,
            blips,
            false
          )
        : { elements: [] };

      const bgColor =
        parsed.bgColor ||
        (followMasterBackground ? master.bgColor : undefined) ||
        activeScheme[0] ||
        '#ffffff';
      const bgImage =
        parsed.bgImage || (followMasterBackground ? master.bgImage : undefined);
      const textColor = isDarkHex(bgColor) ? '#ffffff' : activeScheme[1] || '#111827';

      const elements: SlideElement[] = [
        ...(followMasterObjects ? master.elements : []),
        ...parsed.elements,
      ];

      const allText = elements
        .filter((e) => e.kind === 'text' && e.paragraphs)
        .flatMap((e) => e.paragraphs!.map((p) => p.text));

      slides.push({
        id: crypto.randomUUID(),
        title: allText[0] || `Slayt ${i + 1}`,
        body: allText.slice(1).join('\n'),
        notes: '',
        bgColor,
        bgImage,
        textColor,
        elements,
      });
    }

    const aspect = slideW / Math.max(1, slideH);
    const outW = 960;
    const outH = Math.round(outW / aspect);

    if (slides.length > 0) {
      return { slides, slideWidth: outW, slideHeight: outH };
    }
  } catch {
    // Fallback below
  }

  return {
    slideWidth: 960,
    slideHeight: 720,
    slides: [
      {
        id: crypto.randomUUID(),
        title: file.name.replace(/\.[^/.]+$/, ''),
        body: 'Eski .ppt dosyası okunamadı. PowerPoint üzerinden .pptx olarak kaydedip tekrar deneyebilirsin.',
        notes: '',
        bgColor: '#ffffff',
        textColor: '#111827',
      },
    ],
  };
}
