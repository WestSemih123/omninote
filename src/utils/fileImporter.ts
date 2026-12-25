import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { db } from '../db/database';
import type {
  ImageEditData,
  NoteType,
  PdfMetaData,
  PresentationData,
  SlideItem,
  SpreadsheetData,
  VideoMetaData,
} from '../types';

export const ACCEPTED_IMPORT_EXTENSIONS =
  '.pdf,.doc,.docx,.xlsx,.xls,.csv,.ppt,.pptx,.pptm,.ppsx,.png,.jpg,.jpeg,.webp,.gif,.svg,.mp4,.webm,.mov,.ogg,.md,.txt';

function stripExtension(name: string): string {
  return name.replace(/\.[^/.]+$/, '');
}

function getExt(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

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
  return 'image/jpeg';
}

async function parsePptxToSlides(file: File): Promise<PresentationData> {
  const slides: SlideItem[] = [];
  try {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const slideFiles = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => {
        const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
        const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
        return na - nb;
      });

    const parser = new DOMParser();

    for (let i = 0; i < slideFiles.length; i++) {
      const slidePath = slideFiles[i];
      const slideNum = slidePath.match(/slide(\d+)\.xml/i)?.[1] ?? String(i + 1);
      const xmlText = await zip.files[slidePath].async('string');
      const doc = parser.parseFromString(xmlText, 'application/xml');

      // Namespace-safe extraction of paragraphs & text runs
      const paragraphs = Array.from(doc.getElementsByTagNameNS('*', 'p'));
      const lines: string[] = [];
      for (const p of paragraphs) {
        const runs = Array.from(p.getElementsByTagNameNS('*', 't')).map((t) => t.textContent ?? '');
        const line = runs.join('').trim();
        if (line) lines.push(line);
      }

      // Extract first embedded slide image from slide rels if present
      let imageDataUrl: string | undefined;
      const relsPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
      if (zip.files[relsPath]) {
        const relsXml = await zip.files[relsPath].async('string');
        const relsDoc = parser.parseFromString(relsXml, 'application/xml');
        const rels = Array.from(relsDoc.getElementsByTagName('Relationship'));
        for (const rel of rels) {
          const target = rel.getAttribute('Target') ?? '';
          if (/\.(png|jpe?g|gif|webp)$/i.test(target)) {
            const mediaName = target.replace(/^(\.\.\/)+/, 'ppt/').replace(/^ppt\/ppt\//, 'ppt/');
            const mediaFile = zip.files[mediaName];
            if (mediaFile) {
              const bytes = await mediaFile.async('uint8array');
              imageDataUrl = `data:${guessImageMime(mediaName)};base64,${uint8ToBase64(bytes)}`;
              break;
            }
          }
        }
      }

      // Extract speaker notes if present
      let notes = '';
      const notesPath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
      if (zip.files[notesPath]) {
        const notesXml = await zip.files[notesPath].async('string');
        const notesDoc = parser.parseFromString(notesXml, 'application/xml');
        notes = Array.from(notesDoc.getElementsByTagNameNS('*', 't'))
          .map((t) => t.textContent ?? '')
          .join(' ')
          .trim();
      }

      const title = lines[0] ?? `Slayt ${i + 1}`;
      const body = lines.slice(1).join('\n');

      slides.push({
        id: crypto.randomUUID(),
        title,
        body,
        notes,
        bgColor: '#1e293b',
        textColor: '#f8fafc',
        imageDataUrl,
      });
    }
  } catch {
    // Fallback below
  }

  if (slides.length === 0) {
    slides.push({
      id: crypto.randomUUID(),
      title: stripExtension(file.name),
      body: 'Slayt içeriğini buradan düzenleyebilirsin.',
      notes: '',
      bgColor: '#1e293b',
      textColor: '#f8fafc',
    });
  }

  return { slides };
}

// Parse legacy PowerPoint 97-2003 (.ppt) binary files directly in the browser
async function parseLegacyPptToSlides(file: File): Promise<PresentationData> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);

  // If the .ppt file is actually a ZIP-based .pptx renamed to .ppt, parse as .pptx!
  if (bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return parsePptxToSlides(file);
  }

  const view = new DataView(buf);
  const decoderUtf16 = new TextDecoder('utf-16le', { fatal: false });
  const decoderLatin = new TextDecoder('windows-1254', { fatal: false });

  const slideChunks: string[][] = [[]];

  // Scan binary PowerPoint records:
  // 0x03EE = SlideContainer, 0x0FA0 = TextCharsAtom (UTF-16LE), 0x0FA8 = TextBytesAtom (1-byte)
  for (let i = 0; i <= bytes.length - 8; i++) {
    const recVerInst = view.getUint16(i, true);
    const recType = view.getUint16(i + 2, true);
    const recLen = view.getUint32(i + 4, true);

    if (recType === 0x03ee && (recVerInst & 0x0f) === 0x0f && recLen > 0 && recLen < bytes.length) {
      if (slideChunks[slideChunks.length - 1].length > 0) {
        slideChunks.push([]);
      }
      continue;
    }

    if (
      (recType === 0x0fa0 || recType === 0x0fa8) &&
      (recVerInst & 0x0f) === 0x00 &&
      recLen > 0 &&
      recLen < 200000 &&
      i + 8 + recLen <= bytes.length
    ) {
      const slice = bytes.subarray(i + 8, i + 8 + recLen);
      const rawText =
        recType === 0x0fa0 ? decoderUtf16.decode(slice) : decoderLatin.decode(slice);
      const clean = rawText
        .replace(/\r/g, '\n')
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
        .trim();

      if (clean.length > 1 && !/^[\s\d*#._-]+$/.test(clean)) {
        const cur = slideChunks[slideChunks.length - 1];
        if (!cur.includes(clean)) {
          cur.push(clean);
        }
      }
      i += 7 + recLen;
    }
  }

  const nonEmpty = slideChunks.filter((c) => c.length > 0);
  const slides: SlideItem[] = nonEmpty.map((lines, idx) => ({
    id: crypto.randomUUID(),
    title: lines[0].split('\n')[0].slice(0, 120) || `Slayt ${idx + 1}`,
    body: lines.slice(1).join('\n\n') || lines[0].split('\n').slice(1).join('\n'),
    notes: '',
    bgColor: '#1e293b',
    textColor: '#f8fafc',
  }));

  if (slides.length === 0) {
    slides.push({
      id: crypto.randomUUID(),
      title: stripExtension(file.name),
      body: 'Eski .ppt dosyasından okunabilir metin bulunamadı. Slaytları buradan düzenleyip .pptx olarak kaydedebilirsin.',
      notes: '',
      bgColor: '#1e293b',
      textColor: '#f8fafc',
    });
  }

  return { slides };
}

export async function importFilesIntoWorkspace(
  files: FileList | File[],
  workspaceId: string,
  parentId: string | null = null
): Promise<string[]> {
  const list = Array.from(files);
  const createdIds: string[] = [];

  for (const file of list) {
    const ext = getExt(file.name);
    const mime = file.type || '';
    const now = Date.now();
    const noteId = crypto.randomUUID();
    const title = stripExtension(file.name);
    const order = await db.notes
      .where('workspaceId')
      .equals(workspaceId)
      .filter((n) => n.parentId === parentId && !n.deletedAt)
      .count();

    let type: NoteType = 'note';
    let icon = '📄';
    let content = '';
    let plainText = title;
    let fileId: string | null = null;
    const tags: string[] = [];

    if (ext === 'pdf' || mime === 'application/pdf') {
      type = 'pdf';
      icon = '📕';
      tags.push('pdf');
      fileId = crypto.randomUUID();
      await db.files.add({
        id: fileId,
        workspaceId,
        name: file.name,
        mimeType: 'application/pdf',
        size: file.size,
        blob: file,
        createdAt: now,
        updatedAt: now,
      });
      const meta: PdfMetaData = { annotations: [], strokes: [], rotations: {}, deletedPages: [] };
      content = JSON.stringify(meta);
    } else if (ext === 'docx' || ext === 'doc') {
      type = 'word';
      icon = '📘';
      tags.push('word');
      try {
        const arrayBuffer = await file.arrayBuffer();
        if (ext === 'docx') {
          const result = await mammoth.convertToHtml({ arrayBuffer });
          content = result.value || '<p></p>';
          plainText = result.value.replace(/<[^>]+>/g, ' ').trim();
        } else {
          // Best-effort readable text extraction for legacy .doc
          const raw = new TextDecoder('utf-16le', { fatal: false }).decode(arrayBuffer);
          const readable = raw
            .replace(/[^\p{L}\p{N}\s.,;:!?'"()-]/gu, ' ')
            .replace(/\s{2,}/g, '\n')
            .trim()
            .slice(0, 15000);
          content = readable
            ? readable
                .split('\n')
                .map((l) => `<p>${l}</p>`)
                .join('')
            : `<p>${title}</p>`;
          plainText = readable || title;
        }
      } catch {
        content = `<p>${title}</p>`;
      }
      fileId = crypto.randomUUID();
      await db.files.add({
        id: fileId,
        workspaceId,
        name: file.name,
        mimeType:
          mime || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: file.size,
        blob: file,
        createdAt: now,
        updatedAt: now,
      });
    } else if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
      type = 'spreadsheet';
      icon = '📗';
      tags.push('excel');
      const arrayBuffer = await file.arrayBuffer();
      const wb = XLSX.read(arrayBuffer, { type: 'array' });
      const sheets = wb.SheetNames.map((sheetName) => {
        const ws = wb.Sheets[sheetName];
        const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
        const rows = rawRows.map((r) =>
          Array.isArray(r) ? r.map((cell) => String(cell ?? '')) : []
        );
        // Ensure minimum 12 rows x 6 cols for comfortable editing
        const maxCols = Math.max(6, ...rows.map((r) => r.length));
        const normalized = rows.map((r) => {
          const copy = [...r];
          while (copy.length < maxCols) copy.push('');
          return copy;
        });
        while (normalized.length < 12) {
          normalized.push(Array(maxCols).fill(''));
        }
        return { name: sheetName, rows: normalized };
      });
      const data: SpreadsheetData = {
        sheets:
          sheets.length > 0
            ? sheets
            : [{ name: 'Sayfa 1', rows: Array.from({ length: 12 }, () => Array(6).fill('')) }],
        activeSheet: 0,
      };
      content = JSON.stringify(data);
      plainText = sheets.map((s) => s.rows.flat().join(' ')).join(' ').slice(0, 5000);
    } else if (ext === 'pptx' || ext === 'pptm' || ext === 'ppsx' || ext === 'ppt') {
      type = 'presentation';
      icon = '📙';
      tags.push('powerpoint');
      const pres =
        ext === 'ppt' ? await parseLegacyPptToSlides(file) : await parsePptxToSlides(file);
      content = JSON.stringify(pres);
      plainText = pres.slides.map((s) => `${s.title} ${s.body}`).join(' ');
      fileId = crypto.randomUUID();
      await db.files.add({
        id: fileId,
        workspaceId,
        name: file.name,
        mimeType: mime || 'application/vnd.ms-powerpoint',
        size: file.size,
        blob: file,
        createdAt: now,
        updatedAt: now,
      });
    } else if (
      mime.startsWith('image/') ||
      ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)
    ) {
      type = 'image';
      icon = '🖼️';
      tags.push('fotoğraf');
      fileId = crypto.randomUUID();
      await db.files.add({
        id: fileId,
        workspaceId,
        name: file.name,
        mimeType: mime || `image/${ext === 'jpg' ? 'jpeg' : ext}`,
        size: file.size,
        blob: file,
        createdAt: now,
        updatedAt: now,
      });
      const editData: ImageEditData = {
        brightness: 100,
        contrast: 100,
        saturate: 100,
        grayscale: 0,
        rotation: 0,
        flipH: false,
        flipV: false,
        caption: '',
      };
      content = JSON.stringify(editData);
    } else if (
      mime.startsWith('video/') ||
      ['mp4', 'webm', 'mov', 'ogg'].includes(ext)
    ) {
      type = 'video';
      icon = '🎬';
      tags.push('video');
      fileId = crypto.randomUUID();
      await db.files.add({
        id: fileId,
        workspaceId,
        name: file.name,
        mimeType: mime || `video/${ext}`,
        size: file.size,
        blob: file,
        createdAt: now,
        updatedAt: now,
      });
      const videoMeta: VideoMetaData = {
        trimStart: 0,
        trimEnd: null,
        bookmarks: [],
        notes: '',
      };
      content = JSON.stringify(videoMeta);
    } else {
      // Markdown or plain text
      type = 'note';
      icon = '📝';
      const text = await file.text();
      content = text;
      plainText = text;
      if (ext === 'md') tags.push('markdown');
    }

    await db.notes.add({
      id: noteId,
      workspaceId,
      parentId,
      type,
      title,
      icon,
      cover: null,
      content,
      plainText,
      fileId,
      mimeType: mime,
      fileName: file.name,
      fileSize: file.size,
      tags,
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    createdIds.push(noteId);
  }

  return createdIds;
}

export function createBlankContentForType(type: NoteType): { icon: string; content: string; tags: string[] } {
  switch (type) {
    case 'word':
      return {
        icon: '📘',
        content: '<h1>Yeni Word Belgesi</h1><p>Buradan düzenlemeye başlayıp .docx olarak dışa aktarabilirsin.</p>',
        tags: ['word'],
      };
    case 'spreadsheet': {
      const data: SpreadsheetData = {
        sheets: [
          {
            name: 'Sayfa 1',
            rows: [
              ['Ürün / Kalem', 'Miktar', 'Birim Fiyat', 'Toplam', '', ''],
              ['Örnek A', '2', '150', '=B2*C2', '', ''],
              ['Örnek B', '3', '200', '=B3*C3', '', ''],
              ['Genel Toplam', '', '', '=SUM(D2:D3)', '', ''],
              ...Array.from({ length: 10 }, () => Array(6).fill('')),
            ],
          },
        ],
        activeSheet: 0,
      };
      return { icon: '📗', content: JSON.stringify(data), tags: ['excel'] };
    }
    case 'presentation': {
      const pres: PresentationData = {
        slides: [
          {
            id: crypto.randomUUID(),
            title: 'Sunum Başlığı',
            body: 'Alt başlık veya giriş metnini buraya yazabilirsin.',
            notes: 'Konuşmacı notları...',
            bgColor: '#1e1b4b',
            textColor: '#f8fafc',
          },
          {
            id: crypto.randomUUID(),
            title: 'İkinci Slayt',
            body: '• Madde 1\n• Madde 2\n• Madde 3',
            notes: '',
            bgColor: '#0f172a',
            textColor: '#f8fafc',
          },
        ],
      };
      return { icon: '📙', content: JSON.stringify(pres), tags: ['powerpoint'] };
    }
    case 'canvas':
      return {
        icon: '🎨',
        content: JSON.stringify({ elements: [], bgColor: '#0f172a' }),
        tags: ['çizim', 'canvas'],
      };
    case 'code':
      return {
        icon: '💻',
        content: '',
        tags: ['kod', 'sandbox'],
      };
    case 'folder':
      return { icon: '📁', content: '', tags: [] };
    default:
      return { icon: '📄', content: '', tags: [] };
  }
}
