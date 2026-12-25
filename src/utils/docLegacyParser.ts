import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { inflate } from 'pako';
import { convertMetafileToDataUrl, convertMetafileToSvgDataUrl } from 'emf-converter';

interface DocPiece {
  cpStart: number;
  cpEnd: number;
  fcStart: number;
  compressed: boolean;
}

interface ChpFormat {
  fcStart: number;
  fcEnd: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  fontSizePt?: number;
  color?: string;
  picLocation?: number;
}

interface PapFormat {
  fcStart: number;
  fcEnd: number;
  istd: number;
  align?: 'left' | 'center' | 'right' | 'justify';
  ilfo?: number;
  ilvl?: number;
  inTable?: boolean;
  isRowEnd?: boolean;
}

interface StyleInfo {
  istd: number;
  sti: number;
  name: string;
}

const LEGACY_ICO_COLORS: Record<number, string> = {
  1: '#000000',
  2: '#0000ff',
  3: '#00ffff',
  4: '#00ff00',
  5: '#ff00ff',
  6: '#ff0000',
  7: '#ffff00',
  8: '#ffffff',
  9: '#000080',
  10: '#008080',
  11: '#008000',
  12: '#800080',
  13: '#800000',
  14: '#808000',
  15: '#808080',
  16: '#c0c0c0',
};

const CP1252_EXTRA: Record<number, number> = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026,
  0x86: 0x2020, 0x87: 0x2021, 0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160,
  0x8b: 0x2039, 0x8c: 0x0152, 0x8e: 0x017d, 0x91: 0x2018, 0x92: 0x2019,
  0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
  0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a, 0x9c: 0x0153,
  0x9e: 0x017e, 0x9f: 0x0178,
};

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeCp1252Byte(b: number): string {
  const mapped = CP1252_EXTRA[b];
  return String.fromCharCode(mapped ?? b);
}

function toUint8(content: unknown): Uint8Array {
  if (content instanceof Uint8Array) return content;
  if (Array.isArray(content)) return Uint8Array.from(content);
  return new Uint8Array(0);
}

function getSprmOperandLen(op: number, buf: Uint8Array, pos: number, dv: DataView): { len: number; skip: number } {
  const spra = (op >> 13) & 7;
  switch (spra) {
    case 0:
    case 1:
      return { len: 1, skip: 0 };
    case 2:
    case 4:
    case 5:
      return { len: 2, skip: 0 };
    case 3:
      return { len: 4, skip: 0 };
    case 7:
      return { len: 3, skip: 0 };
    case 6: {
      if (op === 0xd608) {
        if (pos + 2 > buf.length) return { len: 0, skip: 0 };
        return { len: dv.getUint16(pos, true) + 1, skip: 2 };
      }
      if (op === 0xc615) {
        const b = buf[pos] ?? 0;
        if (b === 255 && pos + 2 < buf.length) {
          const itc = buf[pos + 1];
          return { len: 1 + (itc + 1) * 2 + itc * 20, skip: 1 };
        }
        return { len: b, skip: 1 };
      }
      if (pos >= buf.length) return { len: 0, skip: 0 };
      return { len: buf[pos], skip: 1 };
    }
    default:
      return { len: 0, skip: 0 };
  }
}

function parseStylesheet(tbl: Uint8Array, fc: number, lcb: number): Map<number, StyleInfo> {
  const map = new Map<number, StyleInfo>();
  if (lcb < 10 || fc + lcb > tbl.length) return map;
  const dv = new DataView(tbl.buffer, tbl.byteOffset, tbl.byteLength);
  const cbStshi = dv.getUint16(fc, true);
  if (cbStshi < 4 || fc + 2 + cbStshi > tbl.length) return map;
  const cstd = dv.getUint16(fc + 2, true);
  const cbSTDBaseInFile = dv.getUint16(fc + 4, true);

  let p = fc + 2 + cbStshi;
  const end = fc + lcb;
  for (let i = 0; i < cstd && p + 2 <= end; i++) {
    const cbStd = dv.getUint16(p, true);
    p += 2;
    if (cbStd === 0) continue;
    const stdEnd = Math.min(end, p + cbStd);
    if (p + 2 <= stdEnd) {
      const info1 = dv.getUint16(p, true);
      const sti = info1 & 0x0fff;
      const namePos = p + cbSTDBaseInFile;
      let name = '';
      if (namePos + 2 <= stdEnd) {
        const cch = dv.getUint16(namePos, true);
        for (let k = 0; k < cch && namePos + 2 + k * 2 + 1 < stdEnd; k++) {
          name += String.fromCharCode(dv.getUint16(namePos + 2 + k * 2, true));
        }
      }
      map.set(i, { istd: i, sti, name });
    }
    p = stdEnd;
  }
  return map;
}

function parsePieceTable(tbl: Uint8Array, fcClx: number, lcbClx: number): DocPiece[] {
  const pieces: DocPiece[] = [];
  if (lcbClx < 5 || fcClx + lcbClx > tbl.length) return pieces;
  const dv = new DataView(tbl.buffer, tbl.byteOffset, tbl.byteLength);
  let pos = fcClx;
  const end = fcClx + lcbClx;

  while (pos < end) {
    const clxt = tbl[pos++];
    if (clxt === 1) {
      if (pos + 2 > end) break;
      const cb = dv.getUint16(pos, true);
      pos += 2 + cb;
    } else if (clxt === 2) {
      if (pos + 4 > end) break;
      const lcb = dv.getUint32(pos, true);
      pos += 4;
      const n = Math.floor((lcb - 4) / 12);
      if (n <= 0 || pos + (n + 1) * 4 + n * 8 > tbl.length) break;
      const cps: number[] = [];
      for (let i = 0; i <= n; i++) {
        cps.push(dv.getUint32(pos + i * 4, true));
      }
      const pcdBase = pos + (n + 1) * 4;
      for (let i = 0; i < n; i++) {
        const fcRaw = dv.getUint32(pcdBase + i * 8 + 2, true);
        const compressed = (fcRaw & 0x40000000) !== 0;
        const fcStart = compressed ? (fcRaw & 0x3fffffff) >> 1 : fcRaw;
        pieces.push({
          cpStart: cps[i],
          cpEnd: cps[i + 1],
          fcStart,
          compressed,
        });
      }
      break;
    } else {
      break;
    }
  }
  return pieces;
}

function parseChpxRuns(wd: Uint8Array, tbl: Uint8Array, fcBte: number, lcbBte: number): ChpFormat[] {
  const runs: ChpFormat[] = [];
  if (lcbBte < 12 || fcBte + lcbBte > tbl.length) return runs;
  const tdv = new DataView(tbl.buffer, tbl.byteOffset, tbl.byteLength);
  const n = Math.floor((lcbBte - 4) / 8);

  for (let i = 0; i < n; i++) {
    const pn = tdv.getUint32(fcBte + (n + 1) * 4 + i * 4, true) & 0x003fffff;
    const pageOff = pn * 512;
    if (pageOff + 512 > wd.length) continue;
    const fkp = wd.subarray(pageOff, pageOff + 512);
    const fdv = new DataView(fkp.buffer, fkp.byteOffset, 512);
    const crun = fkp[511];
    if (crun === 0 || (crun + 1) * 4 + crun > 511) continue;

    for (let r = 0; r < crun; r++) {
      const fcStart = fdv.getUint32(r * 4, true);
      const fcEnd = fdv.getUint32((r + 1) * 4, true);
      const bOff = fkp[(crun + 1) * 4 + r] * 2;
      const fmt: ChpFormat = { fcStart, fcEnd };

      if (bOff > 0 && bOff < 511) {
        const cb = fkp[bOff];
        let sp = bOff + 1;
        const se = Math.min(511, sp + cb);
        while (sp + 2 <= se) {
          const op = fdv.getUint16(sp, true);
          sp += 2;
          const { len, skip } = getSprmOperandLen(op, fkp, sp, fdv);
          sp += skip;
          if (sp + len > 512) break;

          if (op === 0x0835 || op === 0x085c) {
            fmt.bold = fkp[sp] !== 0 && fkp[sp] !== 128;
          } else if (op === 0x0836 || op === 0x085d) {
            fmt.italic = fkp[sp] !== 0 && fkp[sp] !== 128;
          } else if (op === 0x2a3e) {
            fmt.underline = fkp[sp] !== 0;
          } else if (op === 0x0837 || op === 0x2a53) {
            fmt.strike = fkp[sp] !== 0;
          } else if (op === 0x4a43 && len >= 2) {
            fmt.fontSizePt = fdv.getUint16(sp, true) / 2;
          } else if (op === 0x6870 && len >= 4) {
            const rr = fkp[sp];
            const gg = fkp[sp + 1];
            const bb = fkp[sp + 2];
            if (!(rr === 0 && gg === 0 && bb === 0)) {
              fmt.color = `#${rr.toString(16).padStart(2, '0')}${gg.toString(16).padStart(2, '0')}${bb.toString(16).padStart(2, '0')}`;
            }
          } else if (op === 0x2a42 && len >= 1) {
            const ico = fkp[sp];
            if (ico > 1 && LEGACY_ICO_COLORS[ico]) {
              fmt.color = fmt.color ?? LEGACY_ICO_COLORS[ico];
            }
          } else if (op === 0x6a03 && len >= 4) {
            fmt.picLocation = fdv.getUint32(sp, true);
          }

          sp += len;
        }
      }
      runs.push(fmt);
    }
  }
  return runs;
}

function parsePapxRuns(wd: Uint8Array, tbl: Uint8Array, fcBte: number, lcbBte: number): PapFormat[] {
  const runs: PapFormat[] = [];
  if (lcbBte < 12 || fcBte + lcbBte > tbl.length) return runs;
  const tdv = new DataView(tbl.buffer, tbl.byteOffset, tbl.byteLength);
  const n = Math.floor((lcbBte - 4) / 8);

  for (let i = 0; i < n; i++) {
    const pn = tdv.getUint32(fcBte + (n + 1) * 4 + i * 4, true) & 0x003fffff;
    const pageOff = pn * 512;
    if (pageOff + 512 > wd.length) continue;
    const fkp = wd.subarray(pageOff, pageOff + 512);
    const fdv = new DataView(fkp.buffer, fkp.byteOffset, 512);
    const crun = fkp[511];
    if (crun === 0 || (crun + 1) * 4 + crun * 13 > 511) continue;

    for (let r = 0; r < crun; r++) {
      const fcStart = fdv.getUint32(r * 4, true);
      const fcEnd = fdv.getUint32((r + 1) * 4, true);
      const bxOff = (crun + 1) * 4 + r * 13;
      const bOff = fkp[bxOff] * 2;
      const fmt: PapFormat = { fcStart, fcEnd, istd: 0 };

      if (bOff > 0 && bOff < 511) {
        let cb = fkp[bOff] * 2;
        let sp = bOff + 1;
        if (cb === 0) {
          cb = fkp[bOff + 1] * 2;
          sp = bOff + 2;
        } else {
          cb = cb - 1;
        }
        const se = Math.min(511, sp + cb);
        if (sp + 2 <= se) {
          fmt.istd = fdv.getUint16(sp, true);
          sp += 2;
          while (sp + 2 <= se) {
            const op = fdv.getUint16(sp, true);
            sp += 2;
            const { len, skip } = getSprmOperandLen(op, fkp, sp, fdv);
            sp += skip;
            if (sp + len > 512) break;

            if (op === 0x2403 || op === 0x2461) {
              const jc = fkp[sp];
              if (jc === 1) fmt.align = 'center';
              else if (jc === 2) fmt.align = 'right';
              else if (jc === 3) fmt.align = 'justify';
              else if (jc === 0) fmt.align = 'left';
            } else if (op === 0x460b && len >= 2) {
              fmt.ilfo = fdv.getUint16(sp, true);
            } else if (op === 0x260a && len >= 1) {
              fmt.ilvl = fkp[sp];
            } else if (op === 0x2416) {
              fmt.inTable = fkp[sp] !== 0;
            } else if (op === 0x2417) {
              fmt.isRowEnd = fkp[sp] !== 0;
            }

            sp += len;
          }
        }
      }
      runs.push(fmt);
    }
  }
  return runs;
}

interface ExtractedBlip {
  dataUrl: string;
  isVectorChart: boolean;
}

async function decodeOfficeArtBlipAt(
  stream: Uint8Array,
  off: number
): Promise<ExtractedBlip | null> {
  if (off + 8 > stream.length) return null;
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);
  const verInst = dv.getUint16(off, true);
  const recInst = verInst >> 4;
  const recType = dv.getUint16(off + 2, true);
  const recLen = dv.getUint32(off + 4, true);
  if (recLen < 20 || off + 8 + recLen > stream.length) return null;

  const bodyStart = off + 8;
  const bodyEnd = bodyStart + recLen;

  // Metafile BLIPs: 0xF01A (EMF), 0xF01B (WMF), 0xF01C (PICT)
  if (recType === 0xf01a || recType === 0xf01b) {
    const hasTwoUids =
      (recType === 0xf01a && recInst === 0x3d5) ||
      (recType === 0xf01b && recInst === 0x217);
    const mfoOff = bodyStart + (hasTwoUids ? 32 : 16);
    if (mfoOff + 34 >= bodyEnd) return null;
    const compFlag = stream[mfoOff + 32]; // 0 = deflate, 254 = uncompressed
    const rawPayload = stream.subarray(mfoOff + 34, bodyEnd);
    let metaBytes: Uint8Array;
    if (compFlag === 0) {
      try {
        metaBytes = inflate(rawPayload);
      } catch {
        return null;
      }
    } else {
      metaBytes = rawPayload;
    }
    try {
      const svgUrl = await convertMetafileToSvgDataUrl(metaBytes);
      if (svgUrl) return { dataUrl: svgUrl, isVectorChart: true };
    } catch {
      try {
        const pngUrl = await convertMetafileToDataUrl(metaBytes);
        if (pngUrl) return { dataUrl: pngUrl, isVectorChart: true };
      } catch {
        return null;
      }
    }
    return null;
  }

  // Bitmap BLIPs: 0xF01D / 0xF02A (JPEG), 0xF01E (PNG), 0xF01F (DIB/BMP)
  if (recType === 0xf01d || recType === 0xf02a || recType === 0xf01e || recType === 0xf01f) {
    const hasTwoUids =
      (recType === 0xf01d && (recInst === 0x46b || recInst === 0x6e3)) ||
      (recType === 0xf02a && recInst === 0x6e3) ||
      (recType === 0xf01e && recInst === 0x6e1) ||
      (recType === 0xf01f && recInst === 0x7a9);
    const imgStart = bodyStart + (hasTwoUids ? 32 : 16) + 1; // +1 tag byte
    if (imgStart >= bodyEnd) return null;
    const imgBytes = stream.subarray(imgStart, bodyEnd);

    let mime = 'image/png';
    if (recType === 0xf01d || recType === 0xf02a) mime = 'image/jpeg';
    else if (recType === 0xf01e) mime = 'image/png';
    else if (recType === 0xf01f) mime = 'image/bmp';

    // Validate actual magic bytes for JPEG/PNG
    if (imgBytes.length > 4) {
      if (imgBytes[0] === 0xff && imgBytes[1] === 0xd8) mime = 'image/jpeg';
      else if (imgBytes[0] === 0x89 && imgBytes[1] === 0x50) mime = 'image/png';
    }
    return {
      dataUrl: `data:${mime};base64,${uint8ToBase64(imgBytes)}`,
      isVectorChart: false,
    };
  }

  return null;
}

async function extractAllBlipsFromStream(stream: Uint8Array): Promise<ExtractedBlip[]> {
  const results: ExtractedBlip[] = [];
  if (stream.length < 24) return results;
  const dv = new DataView(stream.buffer, stream.byteOffset, stream.byteLength);

  let i = 0;
  while (i < stream.length - 8) {
    const recType = dv.getUint16(i + 2, true);
    if (
      recType === 0xf01a ||
      recType === 0xf01b ||
      recType === 0xf01d ||
      recType === 0xf01e ||
      recType === 0xf01f ||
      recType === 0xf02a
    ) {
      const recLen = dv.getUint32(i + 4, true);
      if (recLen >= 20 && i + 8 + recLen <= stream.length) {
        const decoded = await decodeOfficeArtBlipAt(stream, i);
        if (decoded) {
          results.push(decoded);
          i += 8 + recLen;
          continue;
        }
      }
    }
    i++;
  }
  return results;
}

async function extractInlinePicFromData(dataStream: Uint8Array, picOffset: number): Promise<ExtractedBlip | null> {
  if (picOffset < 0 || picOffset + 68 >= dataStream.length) return null;
  const dv = new DataView(dataStream.buffer, dataStream.byteOffset, dataStream.byteLength);
  const lcb = dv.getUint32(picOffset, true);
  const cbHeader = dv.getUint16(picOffset + 4, true);
  if (lcb < 68 || picOffset + lcb > dataStream.length) return null;
  const slice = dataStream.subarray(picOffset + Math.min(cbHeader, 68), picOffset + lcb);
  const blips = await extractAllBlipsFromStream(slice);
  return blips[0] ?? null;
}

function cpToFc(cp: number, pieces: DocPiece[]): number {
  for (const p of pieces) {
    if (cp >= p.cpStart && cp < p.cpEnd) {
      return p.fcStart + (cp - p.cpStart) * (p.compressed ? 1 : 2);
    }
  }
  const last = pieces[pieces.length - 1];
  if (last) {
    return last.fcStart + (last.cpEnd - last.cpStart) * (last.compressed ? 1 : 2);
  }
  return 0;
}

function findChpAt(fc: number, chps: ChpFormat[]): ChpFormat | undefined {
  // Binary search on sorted FKP runs
  let lo = 0;
  let hi = chps.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = chps[mid];
    if (fc < r.fcStart) hi = mid - 1;
    else if (fc >= r.fcEnd) lo = mid + 1;
    else return r;
  }
  return undefined;
}

function findPapAt(fc: number, paps: PapFormat[]): PapFormat | undefined {
  let lo = 0;
  let hi = paps.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = paps[mid];
    if (fc < r.fcStart) hi = mid - 1;
    else if (fc >= r.fcEnd) lo = mid + 1;
    else return r;
  }
  return undefined;
}

function renderImageTag(blip: ExtractedBlip): string {
  if (blip.isVectorChart) {
    return `<div class="my-5 flex justify-center"><img src="${blip.dataUrl}" alt="Belge Grafiği" style="max-width:82%;height:auto;background:#ffffff;border-radius:8px;padding:8px;box-shadow:0 1px 4px rgba(0,0,0,0.08);" /></div>`;
  }
  return `<div class="my-5 flex justify-center"><img src="${blip.dataUrl}" alt="Belge Görseli" style="max-width:100%;height:auto;border-radius:8px;" /></div>`;
}

function parseRtfFallback(rawText: string): { html: string; plainText: string } {
  const cleaned = rawText
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\\'[0-9a-fA-F]{2}/g, (m) => decodeCp1252Byte(parseInt(m.slice(2), 16)))
    .replace(/\\u(-?\d+)\??/g, (_, n) => {
      const code = parseInt(n, 10);
      return String.fromCharCode(code < 0 ? code + 65536 : code);
    })
    .replace(/\{\\\*?[^{}]*\}/g, '')
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/[{}]/g, '')
    .replace(/\r/g, '')
    .trim();
  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  return {
    html: lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('') || '<p></p>',
    plainText: lines.join('\n'),
  };
}

export async function parseLegacyDocToHtml(
  file: File
): Promise<{ html: string; plainText: string }> {
  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  // 1. Sniff ZIP-based .docx renamed as .doc
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    const res = await mammoth.convertToHtml({ arrayBuffer });
    const html = res.value || '<p></p>';
    return { html, plainText: html.replace(/<[^>]+>/g, ' ').trim() };
  }

  // 2. Sniff RTF renamed as .doc
  const headText = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(32, bytes.length)));
  if (headText.startsWith('{\\rtf')) {
    return parseRtfFallback(new TextDecoder('latin1').decode(bytes));
  }

  // 3. Parse OLE2 Composite Document File (MS-DOC 97–2007)
  const isOle2 =
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0;

  if (!isOle2) {
    const fallback = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim();
    return {
      html: fallback
        ? fallback
            .split(/\r?\n/)
            .filter(Boolean)
            .map((l) => `<p>${escapeHtml(l)}</p>`)
            .join('')
        : `<p>${escapeHtml(file.name)}</p>`,
      plainText: fallback || file.name,
    };
  }

  const cfb = XLSX.CFB.read(bytes, { type: 'array' });
  const wdEntry = XLSX.CFB.find(cfb, '/WordDocument');
  if (!wdEntry) {
    return { html: `<p>${escapeHtml(file.name)}</p>`, plainText: file.name };
  }
  const wd = toUint8(wdEntry.content);
  const wdv = new DataView(wd.buffer, wd.byteOffset, wd.byteLength);

  const flags = wdv.getUint16(10, true);
  const tblName = (flags & 0x0200) !== 0 ? '/1Table' : '/0Table';
  const tblEntry = XLSX.CFB.find(cfb, tblName) || XLSX.CFB.find(cfb, '/1Table') || XLSX.CFB.find(cfb, '/0Table');
  const dataEntry = XLSX.CFB.find(cfb, '/Data');
  const tbl = tblEntry ? toUint8(tblEntry.content) : new Uint8Array(0);
  const dataStream = dataEntry ? toUint8(dataEntry.content) : new Uint8Array(0);

  // Dynamically compute FibRgFcLcb base (supports Word 97, 2000, 2002, 2003, 2007+)
  const csw = wdv.getUint16(32, true);
  const offCslw = 34 + csw * 2;
  const cslw = wdv.getUint16(offCslw, true);
  const offCbRgFcLcb = offCslw + 2 + cslw * 4;
  const fcLcbBase = offCbRgFcLcb + 2;

  const getFibPair = (idx: number) => ({
    fc: wdv.getUint32(fcLcbBase + idx * 8, true),
    lcb: wdv.getUint32(fcLcbBase + idx * 8 + 4, true),
  });

  // ccpText is the 4th 32-bit int inside FibRgLw97 (offset 34 + csw*2 + 2 + 12)
  const ccpText = wdv.getInt32(offCslw + 2 + 12, true);
  const stshfPair = getFibPair(1);
  const chpxPair = getFibPair(12);
  const papxPair = getFibPair(13);
  const clxPair = getFibPair(33);

  const styles = parseStylesheet(tbl, stshfPair.fc, stshfPair.lcb);
  const pieces = parsePieceTable(tbl, clxPair.fc, clxPair.lcb);
  const chps = parseChpxRuns(wd, tbl, chpxPair.fc, chpxPair.lcb).sort((a, b) => a.fcStart - b.fcStart);
  const paps = parsePapxRuns(wd, tbl, papxPair.fc, papxPair.lcb).sort((a, b) => a.fcStart - b.fcStart);

  // Decode body characters (0..ccpText)
  let rawText = '';
  for (const p of pieces) {
    const len = p.cpEnd - p.cpStart;
    if (p.compressed) {
      for (let k = 0; k < len && p.fcStart + k < wd.length; k++) {
        rawText += decodeCp1252Byte(wd[p.fcStart + k]);
      }
    } else {
      for (let k = 0; k < len && p.fcStart + k * 2 + 1 < wd.length; k++) {
        rawText += String.fromCharCode(wdv.getUint16(p.fcStart + k * 2, true));
      }
    }
  }
  const bodyLen = ccpText > 0 ? Math.min(ccpText, rawText.length) : rawText.length;

  // Extract all embedded OfficeArt BLIPs (charts/EMF/WMF + JPEG/PNG photos) from WordDocument & Data
  const drawnBlips = await extractAllBlipsFromStream(wd);
  let drawnBlipCursor = 0;

  // Build paragraph/cell segments split by 0x0D (paragraph end) or 0x07 (table cell/row end)
  interface ParaSegment {
    cpStart: number;
    cpEnd: number;
    delim: number; // 0x0d or 0x07
  }
  const segments: ParaSegment[] = [];
  let segStart = 0;
  for (let cp = 0; cp < bodyLen; cp++) {
    const ch = rawText.charCodeAt(cp);
    if (ch === 0x0d || ch === 0x07) {
      segments.push({ cpStart: segStart, cpEnd: cp, delim: ch });
      segStart = cp + 1;
    }
  }
  if (segStart < bodyLen) {
    segments.push({ cpStart: segStart, cpEnd: bodyLen, delim: 0x0d });
  }

  // Render inline HTML for a cp range, handling Word fields (0x13..0x14..0x15 HYPERLINK),
  // drawn objects (0x08), inline pictures (0x01 + picLocation), and bold/italic/underline/color runs
  const renderRangeHtml = async (
    cpStart: number,
    cpEnd: number
  ): Promise<{ html: string; text: string; blockHtmls: string[] }> => {
    let out = '';
    let plain = '';
    const blockHtmls: string[] = [];

    let fieldDepth = 0;
    let inFieldCode = false;
    let fieldCodeBuf = '';
    let activeHref: string | null = null;

    let openRunKey = '';
    let runBuf = '';

    const flushRun = () => {
      if (!runBuf) return;
      let frag = escapeHtml(runBuf);
      if (openRunKey) {
        const [b, it, u, st, col] = openRunKey.split('|');
        if (u === '1') frag = `<u>${frag}</u>`;
        if (st === '1') frag = `<s>${frag}</s>`;
        if (it === '1') frag = `<em>${frag}</em>`;
        if (b === '1') frag = `<strong>${frag}</strong>`;
        if (col) frag = `<span style="color:${col}">${frag}</span>`;
      }
      if (activeHref) {
        frag = `<a href="${escapeHtml(activeHref)}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;text-decoration:underline;">${frag}</a>`;
      }
      out += frag;
      runBuf = '';
    };

    for (let cp = cpStart; cp < cpEnd; cp++) {
      const code = rawText.charCodeAt(cp);

      // Word Field delimiters: 0x13 (begin), 0x14 (separator -> display text), 0x15 (end)
      if (code === 0x13) {
        flushRun();
        fieldDepth++;
        inFieldCode = true;
        fieldCodeBuf = '';
        continue;
      }
      if (code === 0x14) {
        flushRun();
        inFieldCode = false;
        const m = /HYPERLINK\s+"([^"]+)"/i.exec(fieldCodeBuf);
        if (m) activeHref = m[1];
        continue;
      }
      if (code === 0x15) {
        flushRun();
        fieldDepth = Math.max(0, fieldDepth - 1);
        inFieldCode = false;
        activeHref = null;
        continue;
      }
      if (inFieldCode) {
        if (code >= 0x20) fieldCodeBuf += rawText[cp];
        continue;
      }

      // Drawn object anchor (0x08) -> embed next BLIP (EMF chart or JPEG/PNG photo)
      if (code === 0x08) {
        flushRun();
        if (drawnBlipCursor < drawnBlips.length) {
          blockHtmls.push(renderImageTag(drawnBlips[drawnBlipCursor++]));
        }
        continue;
      }

      // Inline picture anchor (0x01) -> look up picLocation in Chpx -> Data stream
      if (code === 0x01) {
        flushRun();
        const fc = cpToFc(cp, pieces);
        const chp = findChpAt(fc, chps);
        if (chp?.picLocation !== undefined && dataStream.length > 0) {
          const pic = await extractInlinePicFromData(dataStream, chp.picLocation);
          if (pic) blockHtmls.push(renderImageTag(pic));
        }
        continue;
      }

      // Soft line break (0x0B)
      if (code === 0x0b) {
        flushRun();
        out += '<br />';
        plain += '\n';
        continue;
      }

      // Tab (0x09)
      if (code === 0x09) {
        runBuf += '    ';
        plain += '\t';
        continue;
      }

      // Skip other invisible control chars (page break 0x0C, column break 0x0E, etc.)
      if (code < 0x20) continue;

      const fc = cpToFc(cp, pieces);
      const chp = findChpAt(fc, chps);
      const key = `${chp?.bold ? '1' : '0'}|${chp?.italic ? '1' : '0'}|${chp?.underline ? '1' : '0'}|${chp?.strike ? '1' : '0'}|${chp?.color ?? ''}`;
      if (key !== openRunKey) {
        flushRun();
        openRunKey = key;
      }
      runBuf += rawText[cp];
      plain += rawText[cp];
    }

    flushRun();
    return { html: out, text: plain, blockHtmls };
  };

  // Assemble final semantic HTML (Headings, Paragraphs, Bullet Lists, Tables, Charts & Images)
  const htmlParts: string[] = [];
  const plainParts: string[] = [];

  let inList = false;
  let tableRows: string[][] = [];
  let currentRowCells: string[] = [];

  const closeList = () => {
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
  };

  const flushTable = () => {
    if (currentRowCells.length > 0) {
      tableRows.push(currentRowCells);
      currentRowCells = [];
    }
    if (tableRows.length === 0) return;
    const rowsHtml = tableRows
      .map(
        (cells) =>
          `<tr>${cells
            .map((c) => `<td style="border:1px solid var(--border);padding:8px 10px;vertical-align:top;">${c || '&nbsp;'}</td>`)
            .join('')}</tr>`
      )
      .join('');
    htmlParts.push(
      `<table style="width:100%;border-collapse:collapse;margin:18px 0;"><tbody>${rowsHtml}</tbody></table>`
    );
    tableRows = [];
  };

  for (const seg of segments) {
    const fcEndMark = cpToFc(Math.min(seg.cpEnd, bodyLen - 1), pieces);
    const pap = findPapAt(fcEndMark, paps);
    const style = pap ? styles.get(pap.istd) : undefined;
    const styleName = (style?.name ?? '').toLowerCase();
    const sti = style?.sti ?? 0;

    const isTableCell = seg.delim === 0x07 || Boolean(pap?.inTable);
    const isRowTerminator = Boolean(pap?.isRowEnd) && seg.cpStart === seg.cpEnd;

    const rendered = await renderRangeHtml(seg.cpStart, seg.cpEnd);

    if (isTableCell) {
      closeList();
      if (isRowTerminator) {
        if (currentRowCells.length > 0) {
          tableRows.push(currentRowCells);
          currentRowCells = [];
        }
      } else {
        currentRowCells.push(rendered.html);
        if (rendered.text.trim()) plainParts.push(rendered.text.trim());
      }
      continue;
    }

    flushTable();

    // Emit any embedded charts/images anchored on this paragraph
    if (rendered.blockHtmls.length > 0) {
      closeList();
      for (const blk of rendered.blockHtmls) htmlParts.push(blk);
    }

    const trimmedText = rendered.text.trim();
    if (!trimmedText) {
      // Collapse runs of empty spacer paragraphs
      continue;
    }

    plainParts.push(trimmedText);

    const isTitle = sti === 62 || styleName === 'title';
    const isH1 = sti === 1 || styleName === 'heading 1' || styleName === 'başlık 1';
    const isH2 = sti === 2 || styleName === 'heading 2' || styleName === 'başlık 2';
    const isH3 = sti === 3 || styleName === 'heading 3' || styleName === 'başlık 3';
    const isList =
      !isTitle &&
      !isH1 &&
      !isH2 &&
      !isH3 &&
      (Boolean(pap?.ilfo && pap.ilfo > 0) || styleName.includes('bullet') || styleName === 'list');

    const alignStyle =
      pap?.align && pap.align !== 'left' ? ` style="text-align:${pap.align};"` : '';

    if (isList) {
      if (!inList) {
        htmlParts.push('<ul>');
        inList = true;
      }
      htmlParts.push(`<li>${rendered.html}</li>`);
    } else {
      closeList();
      if (isTitle) {
        htmlParts.push(`<h1${alignStyle}>${rendered.html}</h1>`);
      } else if (isH1) {
        htmlParts.push(`<h2${alignStyle}>${rendered.html}</h2>`);
      } else if (isH2 || isH3) {
        htmlParts.push(`<h3${alignStyle}>${rendered.html}</h3>`);
      } else {
        htmlParts.push(`<p${alignStyle}>${rendered.html}</p>`);
      }
    }
  }

  closeList();
  flushTable();

  // If any extracted BLIP images were not referenced by an 0x08 anchor, append them at the end
  while (drawnBlipCursor < drawnBlips.length) {
    htmlParts.push(renderImageTag(drawnBlips[drawnBlipCursor++]));
  }

  const finalHtml = htmlParts.join('') || `<p>${escapeHtml(file.name)}</p>`;
  const finalPlain = plainParts.join('\n') || file.name;

  return { html: finalHtml, plainText: finalPlain };
}
