import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import { db } from '../db/database';
import { parsePptxFull } from './pptxParser';
import { parseLegacyPptFull } from './pptLegacyParser';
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
        ext === 'ppt' ? await parseLegacyPptFull(file) : await parsePptxFull(file);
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
