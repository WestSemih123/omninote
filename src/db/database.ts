import Dexie, { type EntityTable } from 'dexie';
import type {
  Flashcard,
  Habit,
  Note,
  NoteSnapshot,
  NoteTemplate,
  ReminderItem,
  StoredFile,
  ThemePreset,
  Workspace,
} from '../types';

export interface KvSetting {
  key: string;
  value: unknown;
}

class OmniNoteDB extends Dexie {
  workspaces!: EntityTable<Workspace, 'id'>;
  notes!: EntityTable<Note, 'id'>;
  files!: EntityTable<StoredFile, 'id'>;
  snapshots!: EntityTable<NoteSnapshot, 'id'>;
  habits!: EntityTable<Habit, 'id'>;
  flashcards!: EntityTable<Flashcard, 'id'>;
  templates!: EntityTable<NoteTemplate, 'id'>;
  reminders!: EntityTable<ReminderItem, 'id'>;
  customThemes!: EntityTable<ThemePreset, 'id'>;
  settings!: EntityTable<KvSetting, 'key'>;

  constructor() {
    super('OmniNoteDB');
    this.version(1).stores({
      workspaces: 'id, name, updatedAt, deletedAt',
      notes: 'id, workspaceId, parentId, type, isFavorite, isPinned, updatedAt, deletedAt, *tags',
      snapshots: 'id, noteId, createdAt',
      customThemes: 'id, name, mode',
      settings: 'key',
    });
    this.version(2).stores({
      workspaces: 'id, name, updatedAt, deletedAt',
      notes: 'id, workspaceId, parentId, type, fileId, isFavorite, isPinned, updatedAt, deletedAt, *tags',
      files: 'id, workspaceId, name, mimeType, createdAt',
      snapshots: 'id, noteId, createdAt',
      customThemes: 'id, name, mode',
      settings: 'key',
    });
    this.version(3).stores({
      workspaces: 'id, name, updatedAt, deletedAt',
      notes: 'id, workspaceId, parentId, type, fileId, status, dueDate, isFavorite, isPinned, updatedAt, deletedAt, *tags',
      files: 'id, workspaceId, name, mimeType, createdAt',
      snapshots: 'id, noteId, createdAt',
      habits: 'id, workspaceId, createdAt',
      flashcards: 'id, workspaceId, noteId, nextReviewAt',
      templates: 'id, name',
      customThemes: 'id, name, mode',
      settings: 'key',
    });
    this.version(4).stores({
      workspaces: 'id, name, updatedAt, deletedAt',
      notes: 'id, workspaceId, parentId, type, fileId, status, dueDate, isFavorite, isPinned, updatedAt, deletedAt, *tags',
      files: 'id, workspaceId, name, mimeType, createdAt',
      snapshots: 'id, noteId, createdAt',
      habits: 'id, workspaceId, createdAt',
      flashcards: 'id, workspaceId, noteId, nextReviewAt',
      templates: 'id, name',
      reminders: 'id, workspaceId, remindAt, fired',
      customThemes: 'id, name, mode',
      settings: 'key',
    });
  }
}

export const db = new OmniNoteDB();

export const COVER_GRADIENTS = [
  'linear-gradient(135deg, #6366f1 0%, #a855f7 50%, #ec4899 100%)',
  'linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)',
  'linear-gradient(135deg, #10b981 0%, #059669 100%)',
  'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
  'linear-gradient(135deg, #1e293b 0%, #334155 50%, #475569 100%)',
  'linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)',
  'linear-gradient(135deg, #14b8a6 0%, #06b6d4 100%)',
  'linear-gradient(135deg, #f97316 0%, #eab308 100%)',
];

export async function seedInitialDataIfEmpty(): Promise<{ workspaceId: string; welcomeNoteId: string }> {
  const existingWorkspaces = await db.workspaces.filter((w) => !w.deletedAt).toArray();
  if (existingWorkspaces.length > 0) {
    const ws = existingWorkspaces[0];
    const firstNote = await db.notes
      .where('workspaceId')
      .equals(ws.id)
      .filter((n) => !n.deletedAt)
      .first();
    return { workspaceId: ws.id, welcomeNoteId: firstNote?.id ?? '' };
  }

  const now = Date.now();
  const wsId = crypto.randomUUID();
  const welcomeId = crypto.randomUUID();
  const folderId = crypto.randomUUID();
  const subNoteId = crypto.randomUUID();
  const quickGuideId = crypto.randomUUID();

  await db.workspaces.add({
    id: wsId,
    name: 'Kişisel Alanım',
    icon: '✨',
    color: '#6366f1',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  const welcomeContent = `OmniNote'a hoş geldin! 🎉

Burası tamamen yerel (tarayıcı içi IndexedDB) çalışan, hız ve zarafet odaklı yeni nesil not defterin.

Şu an Faz 1 altyapısı aktif:
• 7 farklı hazır tema + vurgu rengi, yazı tipi, sayfa genişliği ve Özel CSS desteği (Sağ üstten veya Ctrl+K ile dene!)
• Çoklu Çalışma Alanı (Workspaces), sınırsız iç içe klasör/sayfa yapısı, etiketler, favoriler ve çöp kutusu
• Sekmeli çalışma (Tabs) ve Çift Panel (Split View) ile iki notu yan yana açabilme
• Komut Paleti (Ctrl+K) ile her şeye anında erişim

Sonraki fazlarda gelecekler:
• Faz 2: Tam hibrit TipTap editör (Toolbar + / komutları + Markdown + Kod + LaTeX + Mermaid + Tablolar)
• Faz 3: Backlinks, Graph View, Kanban/Tablo/Takvim, Flashcard & Zihin Haritası
• Faz 4: Serbest Çizim (Canvas), Sesli Not, Canlı Kod & Offline OCR
• Faz 5: PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx) desteği
• Faz 6: Şifreli .nbx yedekleme, tekil not kilidi ve klasör senkronizasyonu`;

  await db.notes.bulkAdd([
    {
      id: welcomeId,
      workspaceId: wsId,
      parentId: null,
      type: 'note',
      title: "OmniNote'a Hoş Geldin",
      icon: '🚀',
      cover: COVER_GRADIENTS[0],
      content: welcomeContent,
      plainText: welcomeContent,
      tags: ['başlangıç', 'omninote'],
      isFavorite: true,
      isPinned: true,
      isLocked: false,
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: folderId,
      workspaceId: wsId,
      parentId: null,
      type: 'folder',
      title: 'Projeler & Fikirler',
      icon: '📁',
      cover: null,
      content: 'Bu klasör altında proje notlarını düzenli tutabilirsin.',
      plainText: 'Bu klasör altında proje notlarını düzenli tutabilirsin.',
      tags: ['projeler'],
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: 1,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: subNoteId,
      workspaceId: wsId,
      parentId: folderId,
      type: 'note',
      title: 'Haftalık Hedefler',
      icon: '🎯',
      cover: COVER_GRADIENTS[2],
      content: '1. OmniNote temalarını dene\n2. Split View ile iki notu yan yana aç\n3. Yeni çalışma alanı oluştur',
      plainText: '1. OmniNote temalarını dene 2. Split View ile iki notu yan yana aç 3. Yeni çalışma alanı oluştur',
      tags: ['hedefler', 'plan'],
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
    {
      id: quickGuideId,
      workspaceId: wsId,
      parentId: null,
      type: 'note',
      title: 'Klavye Kısayolları',
      icon: '⌨️',
      cover: COVER_GRADIENTS[1],
      content:
        'Ctrl + K  →  Komut Paletini aç\nCtrl + N  →  Yeni not oluştur\nCtrl + \\  →  Sol kenar çubuğunu aç/kapat\nCtrl + Shift + \\  →  Çift Panel (Split View) aç/kapat\nCtrl + ,  →  Tema ve Ayarlar Stüdyosu',
      plainText: 'Ctrl+K Komut Paleti Ctrl+N Yeni not Ctrl+\\ Kenar çubuğu Split View Ayarlar',
      tags: ['ipucu', 'kısayollar'],
      isFavorite: true,
      isPinned: false,
      isLocked: false,
      order: 2,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    },
  ]);

  return { workspaceId: wsId, welcomeNoteId: welcomeId };
}
