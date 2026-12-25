import JSZip from 'jszip';
import TurndownService from 'turndown';
import { db } from '../db/database';
import type { Note, StoredFile, Workspace } from '../types';

const ITERATIONS = 120000;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptString(plaintext: string, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)
  );
  return JSON.stringify({
    v: 1,
    alg: 'AES-256-GCM',
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(cipher),
  });
}

export async function decryptString(payload: string, password: string): Promise<string> {
  const parsed = JSON.parse(payload) as {
    salt: string;
    iv: string;
    data: string;
  };
  const salt = fromBase64(parsed.salt);
  const iv = fromBase64(parsed.iv);
  const data = fromBase64(parsed.data);
  const key = await deriveKey(password, salt);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    data as BufferSource
  );
  return new TextDecoder().decode(plainBuf);
}

interface ExportBundle {
  app: 'OmniNote';
  version: number;
  exportedAt: number;
  workspaces: Workspace[];
  notes: Note[];
  files: {
    id: string;
    workspaceId: string;
    name: string;
    mimeType: string;
    size: number;
    createdAt: number;
    updatedAt: number;
    base64: string;
  }[];
  habits: unknown[];
  flashcards: unknown[];
  templates: unknown[];
  customThemes: unknown[];
}

export async function buildExportBundle(workspaceId?: string): Promise<ExportBundle> {
  const workspaces = workspaceId
    ? (await db.workspaces.where('id').equals(workspaceId).toArray())
    : await db.workspaces.toArray();
  const wsIds = new Set(workspaces.map((w) => w.id));

  const notes = (await db.notes.toArray()).filter((n) => wsIds.has(n.workspaceId));
  const rawFiles = (await db.files.toArray()).filter((f) => wsIds.has(f.workspaceId));

  const files = await Promise.all(
    rawFiles.map(async (f) => ({
      id: f.id,
      workspaceId: f.workspaceId,
      name: f.name,
      mimeType: f.mimeType,
      size: f.size,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt,
      base64: toBase64(new Uint8Array(await f.blob.arrayBuffer())),
    }))
  );

  const habits = (await db.habits.toArray()).filter((h) => wsIds.has(h.workspaceId));
  const flashcards = (await db.flashcards.toArray()).filter((c) => wsIds.has(c.workspaceId));
  const templates = await db.templates.toArray();
  const customThemes = await db.customThemes.toArray();

  return {
    app: 'OmniNote',
    version: 1,
    exportedAt: Date.now(),
    workspaces,
    notes,
    files,
    habits,
    flashcards,
    templates,
    customThemes,
  };
}

export async function exportEncryptedNbx(password: string, workspaceId?: string): Promise<void> {
  const bundle = await buildExportBundle(workspaceId);
  const encrypted = await encryptString(JSON.stringify(bundle), password);
  const blob = new Blob([encrypted], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `omninote-backup-${stamp}.nbx`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importEncryptedNbx(
  file: File,
  password: string,
  mode: 'merge' | 'replace'
): Promise<{ workspaces: number; notes: number }> {
  const raw = await file.text();
  const decrypted = await decryptString(raw, password);
  const bundle = JSON.parse(decrypted) as ExportBundle;
  if (bundle.app !== 'OmniNote') {
    throw new Error('Geçersiz OmniNote yedek dosyası');
  }

  await db.transaction(
    'rw',
    [db.workspaces, db.notes, db.files, db.habits, db.flashcards, db.templates, db.customThemes],
    async () => {
      if (mode === 'replace') {
        await db.workspaces.clear();
        await db.notes.clear();
        await db.files.clear();
        await db.habits.clear();
        await db.flashcards.clear();
      }

      for (const ws of bundle.workspaces) await db.workspaces.put(ws);
      for (const note of bundle.notes) await db.notes.put(note);
      for (const f of bundle.files) {
        const bytes = fromBase64(f.base64);
        const stored: StoredFile = {
          id: f.id,
          workspaceId: f.workspaceId,
          name: f.name,
          mimeType: f.mimeType,
          size: f.size,
          blob: new Blob([bytes as unknown as BlobPart], { type: f.mimeType }),
          createdAt: f.createdAt,
          updatedAt: f.updatedAt,
        };
        await db.files.put(stored);
      }
      if (Array.isArray(bundle.habits)) {
        for (const h of bundle.habits) await db.habits.put(h as never);
      }
      if (Array.isArray(bundle.flashcards)) {
        for (const c of bundle.flashcards) await db.flashcards.put(c as never);
      }
      if (Array.isArray(bundle.templates)) {
        for (const tp of bundle.templates) await db.templates.put(tp as never);
      }
      if (Array.isArray(bundle.customThemes)) {
        for (const th of bundle.customThemes) await db.customThemes.put(th as never);
      }
    }
  );

  return { workspaces: bundle.workspaces.length, notes: bundle.notes.length };
}

export async function exportWorkspaceMarkdownZip(workspaceId: string): Promise<void> {
  const notes = await db.notes
    .where('workspaceId')
    .equals(workspaceId)
    .filter((n) => !n.deletedAt && (n.type === 'note' || n.type === 'word'))
    .toArray();

  const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });
  const zip = new JSZip();

  for (const n of notes) {
    const safeName = (n.title || 'Untitled').replace(/[<>:"/\\|?*]+/g, '_');
    const mdBody = n.content.trim().startsWith('<') ? turndown.turndown(n.content) : n.content;
    const frontmatter = `---\ntitle: "${n.title}"\ntags: [${n.tags.join(', ')}]\nupdated: ${new Date(n.updatedAt).toISOString()}\n---\n\n`;
    zip.file(`${safeName}.md`, frontmatter + mdBody);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `omninote-markdown-${new Date().toISOString().slice(0, 10)}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportPlainJson(workspaceId?: string): Promise<void> {
  const bundle = await buildExportBundle(workspaceId);
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `omninote-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function syncWorkspaceToLocalFolder(workspaceId: string): Promise<number> {
  const picker = (window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> })
    .showDirectoryPicker;
  if (!picker) {
    throw new Error('Bu tarayıcı Yerel Klasör Senkronizasyonu (File System Access API) desteklemiyor. Chrome veya Edge kullanabilirsin.');
  }
  const dirHandle = await picker();
  const notes = await db.notes
    .where('workspaceId')
    .equals(workspaceId)
    .filter((n) => !n.deletedAt && (n.type === 'note' || n.type === 'word'))
    .toArray();
  const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });

  let count = 0;
  for (const n of notes) {
    const safeName = (n.title || 'Untitled').replace(/[<>:"/\\|?*]+/g, '_') + '.md';
    const fileHandle = await dirHandle.getFileHandle(safeName, { create: true });
    const writable = await fileHandle.createWritable();
    const mdBody = n.content.trim().startsWith('<') ? turndown.turndown(n.content) : n.content;
    await writable.write(`# ${n.title}\n\n${mdBody}`);
    await writable.close();
    count++;
  }
  return count;
}
