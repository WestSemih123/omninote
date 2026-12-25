import { convertMetafileToDataUrl, convertMetafileToSvgDataUrl } from 'emf-converter';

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

/**
 * Decodes a plain text (.txt) file with BOM / UTF-8 / Windows-1254 (Turkish) detection
 * and converts it into clean TipTap-friendly HTML preserving paragraphs and line breaks.
 */
export async function parseTxtFileToHtml(
  file: File
): Promise<{ html: string; plainText: string }> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);

  let text = '';
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    text = new TextDecoder('utf-16le').decode(bytes.subarray(2));
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    text = new TextDecoder('utf-16be').decode(bytes.subarray(2));
  } else if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    text = new TextDecoder('utf-8').decode(bytes.subarray(3));
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      try {
        text = new TextDecoder('windows-1254').decode(bytes);
      } catch {
        text = new TextDecoder('windows-1252').decode(bytes);
      }
    }
  }

  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const html = blocks
    .map((block) => {
      const lines = block.split('\n');
      const inner = lines.map((line) => escapeHtml(line)).join('<br />');
      return `<p>${inner || '&nbsp;'}</p>`;
    })
    .join('');

  return {
    html: html || '<p></p>',
    plainText: normalized.trim() || file.name,
  };
}

// ============================================================================
// Rich Text Format (.rtf) Stateful Parser
// Supports: font/color tables, codepages (TR 1254 / 1252 / UTF-16 \uN),
// bold, italic, underline, strike, font size, alignment, bullets, tables,
// hyperlinks, and embedded PNG/JPEG/EMF/WMF pictures!
// ============================================================================

interface RtfState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  fontSizePt: number;
  colorIdx: number;
  bgColorIdx: number;
  align: 'left' | 'center' | 'right' | 'justify';
  ucSkip: number;
  inTable: boolean;
  isList: boolean;
  skipGroup: boolean;
  groupKind:
    | 'normal'
    | 'colortbl'
    | 'pict'
    | 'fldinst'
    | 'fldrslt'
    | 'listtext'
    | 'skip';
}

const SKIP_DESTINATIONS = new Set([
  'fonttbl',
  'stylesheet',
  'info',
  'header',
  'footer',
  'headerl',
  'headerr',
  'headerf',
  'footerl',
  'footerr',
  'footerf',
  'pict_meta',
  'listtable',
  'listoverridetable',
  'revtbl',
  'rsidtbl',
  'mmathPr',
  'themedata',
  'colorschememapping',
  'latentstyles',
  'datastore',
  'xmlnstbl',
  'generator',
  'operator',
  'company',
  'objdata',
  'pnseclvl',
]);

function decodeSingleByte(byte: number, codepage: number): string {
  const encoding =
    codepage === 1254
      ? 'windows-1254'
      : codepage === 1251
        ? 'windows-1251'
        : codepage === 1250
          ? 'windows-1250'
          : codepage === 1253
            ? 'windows-1253'
            : codepage === 1256
              ? 'windows-1256'
              : 'windows-1252';
  try {
    return new TextDecoder(encoding).decode(new Uint8Array([byte]));
  } catch {
    return String.fromCharCode(byte);
  }
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

interface PendingPict {
  placeholder: string;
  kind: 'png' | 'jpeg' | 'emf' | 'wmf' | 'unknown';
  hex: string;
}

export async function parseRtfToHtml(
  file: File
): Promise<{ html: string; plainText: string }> {
  const raw = new TextDecoder('latin1').decode(await file.arrayBuffer());
  const len = raw.length;

  let codepage = 1252;
  const colorTable: (string | null)[] = [];
  let ctR = 0;
  let ctG = 0;
  let ctB = 0;
  let ctHasAny = false;

  const makeDefaultState = (): RtfState => ({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    fontSizePt: 12,
    colorIdx: 0,
    bgColorIdx: 0,
    align: 'left',
    ucSkip: 1,
    inTable: false,
    isList: false,
    skipGroup: false,
    groupKind: 'normal',
  });

  const stack: RtfState[] = [];
  let st = makeDefaultState();

  const blocks: string[] = [];
  const plainParts: string[] = [];
  let inList = false;
  let tableRows: string[][] = [];
  let currentCells: string[] = [];

  let paraRuns: string[] = [];
  let paraPlain = '';
  let paraAlign: RtfState['align'] = 'left';
  let paraMaxFont = 12;
  let paraAllBold = true;
  let paraHasText = false;
  let paraIsList = false;

  let curRunText = '';
  let curRunStyleKey = '';

  let activeHref: string | null = null;
  let fldInstBuf = '';
  const pendingPicts: PendingPict[] = [];
  let curPictKind: PendingPict['kind'] = 'unknown';
  let curPictHex = '';

  const buildStyleKey = (s: RtfState): string =>
    `${s.bold ? 1 : 0}|${s.italic ? 1 : 0}|${s.underline ? 1 : 0}|${s.strike ? 1 : 0}|${s.fontSizePt}|${s.colorIdx}|${s.bgColorIdx}|${activeHref ?? ''}`;

  const flushRun = () => {
    if (!curRunText) return;
    const [b, it, u, str, fsStr, cIdxStr, bgIdxStr, href] = curRunStyleKey.split('|');
    const fs = parseFloat(fsStr || '12');
    const cIdx = parseInt(cIdxStr || '0', 10);
    const bgIdx = parseInt(bgIdxStr || '0', 10);

    if (curRunText.trim()) {
      paraHasText = true;
      if (fs > paraMaxFont) paraMaxFont = fs;
      if (b !== '1') paraAllBold = false;
    }

    let frag = escapeHtml(curRunText);
    if (u === '1') frag = `<u>${frag}</u>`;
    if (str === '1') frag = `<s>${frag}</s>`;
    if (it === '1') frag = `<em>${frag}</em>`;
    if (b === '1') frag = `<strong>${frag}</strong>`;

    const styles: string[] = [];
    const fg = cIdx > 0 ? colorTable[cIdx] : null;
    const bg = bgIdx > 0 ? colorTable[bgIdx] : null;
    if (fg && fg.toLowerCase() !== '#000000') styles.push(`color:${fg}`);
    if (bg) styles.push(`background-color:${bg};padding:0 2px;border-radius:3px`);
    if (styles.length > 0) {
      frag = `<span style="${styles.join(';')}">${frag}</span>`;
    }
    if (href) {
      frag = `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;text-decoration:underline;">${frag}</a>`;
    }

    paraRuns.push(frag);
    paraPlain += curRunText;
    curRunText = '';
  };

  const appendChar = (ch: string) => {
    if (st.skipGroup) return;
    if (st.groupKind === 'colortbl') {
      if (ch === ';') {
        colorTable.push(
          ctHasAny
            ? `#${ctR.toString(16).padStart(2, '0')}${ctG.toString(16).padStart(2, '0')}${ctB.toString(16).padStart(2, '0')}`
            : null
        );
        ctR = ctG = ctB = 0;
        ctHasAny = false;
      }
      return;
    }
    if (st.groupKind === 'pict') {
      if (/[0-9a-fA-F]/.test(ch)) curPictHex += ch;
      return;
    }
    if (st.groupKind === 'fldinst') {
      fldInstBuf += ch;
      return;
    }
    if (st.groupKind === 'listtext') {
      if (/[•·\-*o▪]/.test(ch)) paraIsList = true;
      return;
    }

    const key = buildStyleKey(st);
    if (key !== curRunStyleKey) {
      flushRun();
      curRunStyleKey = key;
    }
    curRunText += ch;
  };

  const closeList = () => {
    if (inList) {
      blocks.push('</ul>');
      inList = false;
    }
  };

  const flushTable = () => {
    if (currentCells.length > 0) {
      tableRows.push(currentCells);
      currentCells = [];
    }
    if (tableRows.length === 0) return;
    const rowsHtml = tableRows
      .map(
        (cells) =>
          `<tr>${cells
            .map(
              (c) =>
                `<td style="border:1px solid var(--border);padding:8px 10px;vertical-align:top;">${c || '&nbsp;'}</td>`
            )
            .join('')}</tr>`
      )
      .join('');
    blocks.push(
      `<table style="width:100%;border-collapse:collapse;margin:16px 0;"><tbody>${rowsHtml}</tbody></table>`
    );
    tableRows = [];
  };

  const resetPara = () => {
    paraRuns = [];
    paraPlain = '';
    paraAlign = st.align;
    paraMaxFont = 12;
    paraAllBold = true;
    paraHasText = false;
    paraIsList = st.isList;
  };

  const flushParagraph = (isCell = false) => {
    flushRun();
    const inner = paraRuns.join('');
    const trimmed = paraPlain.trim();

    if (isCell) {
      closeList();
      currentCells.push(inner);
      if (trimmed) plainParts.push(trimmed);
      resetPara();
      return;
    }

    flushTable();

    if (!inner.trim()) {
      resetPara();
      return;
    }

    if (trimmed) plainParts.push(trimmed);
    const alignStyle = paraAlign !== 'left' ? ` style="text-align:${paraAlign};"` : '';

    if (paraIsList) {
      if (!inList) {
        blocks.push('<ul>');
        inList = true;
      }
      blocks.push(`<li>${inner}</li>`);
    } else {
      closeList();
      if (paraHasText && paraMaxFont >= 20) {
        blocks.push(`<h1${alignStyle}>${inner}</h1>`);
      } else if (paraHasText && (paraMaxFont >= 15 || (paraMaxFont >= 13.5 && paraAllBold))) {
        blocks.push(`<h2${alignStyle}>${inner}</h2>`);
      } else {
        blocks.push(`<p${alignStyle}>${inner}</p>`);
      }
    }
    resetPara();
  };

  let i = 0;
  let ignorablePending = false;

  while (i < len) {
    const ch = raw[i];

    if (ch === '{') {
      flushRun();
      stack.push({ ...st });
      st = { ...st };
      ignorablePending = false;
      i++;
      continue;
    }

    if (ch === '}') {
      flushRun();
      const closingKind = st.groupKind;
      if (closingKind === 'fldinst') {
        const m = /HYPERLINK\s+"([^"]+)"/i.exec(fldInstBuf);
        if (m) activeHref = m[1];
        fldInstBuf = '';
      } else if (closingKind === 'fldrslt') {
        activeHref = null;
      } else if (closingKind === 'pict' && curPictHex.length > 32) {
        const placeholder = `__RTF_PICT_${pendingPicts.length}__`;
        pendingPicts.push({ placeholder, kind: curPictKind, hex: curPictHex });
        paraRuns.push(placeholder);
        curPictHex = '';
        curPictKind = 'unknown';
      }
      st = stack.pop() ?? makeDefaultState();
      ignorablePending = false;
      i++;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      i++;
      continue;
    }

    if (ch === '\\') {
      i++;
      if (i >= len) break;
      const next = raw[i];

      // Escaped literal characters \{ \} \\
      if (next === '\\' || next === '{' || next === '}') {
        appendChar(next);
        i++;
        continue;
      }
      // Ignorable destination marker \*
      if (next === '*') {
        ignorablePending = true;
        i++;
        continue;
      }
      // Non-breaking space \~ or optional hyphen \- or non-breaking hyphen \_
      if (next === '~') {
        appendChar(' ');
        i++;
        continue;
      }
      if (next === '_' || next === '-') {
        appendChar('-');
        i++;
        continue;
      }
      // Escaped newline (acts like \par)
      if (next === '\r' || next === '\n') {
        if (!st.skipGroup && st.groupKind === 'normal') flushParagraph(st.inTable);
        i++;
        continue;
      }
      // Hex byte escape \'hh
      if (next === "'") {
        const hex = raw.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          const byte = parseInt(hex, 16);
          appendChar(decodeSingleByte(byte, codepage));
          i += 3;
          continue;
        }
        i++;
        continue;
      }

      // Control word: [a-zA-Z]+ followed by optional signed integer + optional single space
      let word = '';
      while (i < len && /[a-zA-Z]/.test(raw[i])) {
        word += raw[i++];
      }
      let paramStr = '';
      if (i < len && (raw[i] === '-' || /[0-9]/.test(raw[i]))) {
        if (raw[i] === '-') paramStr += raw[i++];
        while (i < len && /[0-9]/.test(raw[i])) paramStr += raw[i++];
      }
      const hasParam = paramStr.length > 0;
      const param = hasParam ? parseInt(paramStr, 10) : 0;
      if (i < len && raw[i] === ' ') i++;

      // Special group destinations
      if (word === 'colortbl') {
        st.groupKind = 'colortbl';
        st.skipGroup = false;
        ctR = ctG = ctB = 0;
        ctHasAny = false;
        ignorablePending = false;
        continue;
      }
      if (word === 'pict') {
        st.groupKind = 'pict';
        st.skipGroup = false;
        curPictHex = '';
        curPictKind = 'unknown';
        ignorablePending = false;
        continue;
      }
      if (word === 'fldinst') {
        st.groupKind = 'fldinst';
        st.skipGroup = false;
        fldInstBuf = '';
        ignorablePending = false;
        continue;
      }
      if (word === 'fldrslt') {
        st.groupKind = 'fldrslt';
        st.skipGroup = false;
        ignorablePending = false;
        continue;
      }
      if (word === 'listtext' || word === 'pntext') {
        st.groupKind = 'listtext';
        st.skipGroup = false;
        ignorablePending = false;
        continue;
      }
      if (SKIP_DESTINATIONS.has(word) || (ignorablePending && word !== 'field' && word !== 'shppict')) {
        st.skipGroup = true;
        st.groupKind = 'skip';
        ignorablePending = false;
        continue;
      }
      ignorablePending = false;

      // Color table RGB controls
      if (st.groupKind === 'colortbl') {
        if (word === 'red') { ctR = param; ctHasAny = true; }
        else if (word === 'green') { ctG = param; ctHasAny = true; }
        else if (word === 'blue') { ctB = param; ctHasAny = true; }
        continue;
      }

      // Picture type controls
      if (st.groupKind === 'pict') {
        if (word === 'pngblip') curPictKind = 'png';
        else if (word === 'jpegblip') curPictKind = 'jpeg';
        else if (word === 'emfblip') curPictKind = 'emf';
        else if (word === 'wmetafile') curPictKind = 'wmf';
        continue;
      }

      if (st.skipGroup) continue;

      // Header codepage
      if (word === 'ansicpg' && hasParam) {
        codepage = param;
        continue;
      }

      // Unicode escape \uN followed by ucSkip fallback bytes
      if (word === 'u' && hasParam) {
        const codePoint = param < 0 ? param + 65536 : param;
        appendChar(String.fromCharCode(codePoint));
        // Skip ucSkip fallback tokens (either \'hh or single char)
        let skipped = 0;
        while (skipped < st.ucSkip && i < len) {
          if (raw[i] === '\\' && raw[i + 1] === "'") {
            i += 4;
            skipped++;
          } else if (raw[i] === '{' || raw[i] === '}') {
            break;
          } else {
            i++;
            skipped++;
          }
        }
        continue;
      }

      if (word === 'uc' && hasParam) {
        st.ucSkip = Math.max(0, param);
        continue;
      }

      // Formatting & structure commands
      switch (word) {
        case 'par':
        case 'page':
          flushParagraph(st.inTable);
          break;
        case 'line':
          flushRun();
          paraRuns.push('<br />');
          paraPlain += '\n';
          break;
        case 'tab':
          appendChar('    ');
          break;
        case 'emdash':
          appendChar('—');
          break;
        case 'endash':
          appendChar('–');
          break;
        case 'lquote':
          appendChar('‘');
          break;
        case 'rquote':
          appendChar('’');
          break;
        case 'ldblquote':
          appendChar('“');
          break;
        case 'rdblquote':
          appendChar('”');
          break;
        case 'bullet':
          appendChar('•');
          break;
        case 'b':
          flushRun();
          st.bold = !hasParam || param !== 0;
          break;
        case 'i':
          flushRun();
          st.italic = !hasParam || param !== 0;
          break;
        case 'ul':
        case 'uld':
        case 'uldb':
          flushRun();
          st.underline = !hasParam || param !== 0;
          break;
        case 'ulnone':
          flushRun();
          st.underline = false;
          break;
        case 'strike':
          flushRun();
          st.strike = !hasParam || param !== 0;
          break;
        case 'fs':
          if (hasParam && param > 0) {
            flushRun();
            st.fontSizePt = param / 2;
          }
          break;
        case 'cf':
          flushRun();
          st.colorIdx = hasParam ? param : 0;
          break;
        case 'highlight':
        case 'cb':
          flushRun();
          st.bgColorIdx = hasParam ? param : 0;
          break;
        case 'plain':
          flushRun();
          st.bold = false;
          st.italic = false;
          st.underline = false;
          st.strike = false;
          st.fontSizePt = 12;
          st.colorIdx = 0;
          st.bgColorIdx = 0;
          break;
        case 'pard':
          st.align = 'left';
          st.inTable = false;
          st.isList = false;
          paraAlign = 'left';
          paraIsList = false;
          break;
        case 'ql':
          st.align = 'left';
          paraAlign = 'left';
          break;
        case 'qc':
          st.align = 'center';
          paraAlign = 'center';
          break;
        case 'qr':
          st.align = 'right';
          paraAlign = 'right';
          break;
        case 'qj':
          st.align = 'justify';
          paraAlign = 'justify';
          break;
        case 'intbl':
          st.inTable = true;
          break;
        case 'cell':
          flushParagraph(true);
          break;
        case 'row':
          if (currentCells.length > 0) {
            tableRows.push(currentCells);
            currentCells = [];
          }
          break;
        case 'pnlvlblt':
        case 'ls':
          if (word === 'pnlvlblt' || (hasParam && param > 0)) {
            st.isList = true;
            paraIsList = true;
          }
          break;
      }
      continue;
    }

    appendChar(ch);
    i++;
  }

  flushParagraph(false);
  closeList();
  flushTable();

  let finalHtml = blocks.join('') || `<p>${escapeHtml(file.name)}</p>`;

  // Resolve embedded pictures asynchronously
  for (const p of pendingPicts) {
    const bytes = hexToBytes(p.hex);
    let dataUrl: string | undefined;
    let isVector = false;

    if (p.kind === 'png' || (bytes[0] === 0x89 && bytes[1] === 0x50)) {
      dataUrl = `data:image/png;base64,${uint8ToBase64(bytes)}`;
    } else if (p.kind === 'jpeg' || (bytes[0] === 0xff && bytes[1] === 0xd8)) {
      dataUrl = `data:image/jpeg;base64,${uint8ToBase64(bytes)}`;
    } else if (p.kind === 'emf' || p.kind === 'wmf') {
      isVector = true;
      try {
        dataUrl = (await convertMetafileToSvgDataUrl(bytes)) || undefined;
      } catch {
        try {
          dataUrl = (await convertMetafileToDataUrl(bytes)) || undefined;
        } catch {
          dataUrl = undefined;
        }
      }
    }

    const imgTag = dataUrl
      ? `<div class="my-4 flex justify-center"><img src="${dataUrl}" alt="RTF Görseli" style="max-width:100%;height:auto;border-radius:8px;${isVector ? 'background:#ffffff;padding:8px;' : ''}" /></div>`
      : '';
    finalHtml = finalHtml.replace(p.placeholder, imgTag);
  }

  return {
    html: finalHtml,
    plainText: plainParts.join('\n') || file.name,
  };
}
