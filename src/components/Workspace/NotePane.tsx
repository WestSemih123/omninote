import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Star,
  Pin,
  Image,
  X,
  Hash,
  Plus,
  Copy,
  Trash2,
  Clock,
  Lock,
  Unlock,
  PanelRight,
  GitFork,
  Presentation,
  History,
  Link2,
  ListTree,
  RotateCcw,
} from 'lucide-react';
import { COVER_GRADIENTS, db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { t } from '../../i18n/translations';
import { DEFAULT_LAYOUT } from '../../themes/presets';
import { decryptString, encryptString } from '../../utils/crypto';
import { HybridEditor } from '../Editors/HybridEditor';
import { PdfEditor } from '../Editors/PdfEditor';
import { WordEditor } from '../Editors/WordEditor';
import { SpreadsheetEditor } from '../Editors/SpreadsheetEditor';
import { PresentationEditor } from '../Editors/PresentationEditor';
import { ImageEditor } from '../Editors/ImageEditor';
import { VideoEditor } from '../Editors/VideoEditor';
import { CanvasEditor } from '../Editors/CanvasEditor';
import { CodeSandboxEditor } from '../Editors/CodeSandboxEditor';
import { MindMapModal, NoteSlideshowModal } from '../Modals/MindMapModal';

const EMOJI_CHOICES = [
  '📄', '🚀', '✨', '📝', '💡', '🎯', '📁', '📚', '🧠', '🔥',
  '⚡', '🎨', '💻', '📊', '🗓️', '🔒', '🌟', '📌', '🧪', '🎵',
];

interface NotePaneProps {
  noteId: string;
  isSplitPane?: boolean;
  onCloseSplit?: () => void;
}

export const NotePane: React.FC<NotePaneProps> = ({
  noteId,
  isSplitPane = false,
  onCloseSplit,
}) => {
  const note = useLiveQuery(() => db.notes.get(noteId), [noteId]);
  const appearance = useAppStore((s) => s.appearance);
  const lang = appearance.language;
  const layout = { ...DEFAULT_LAYOUT, ...(appearance.layout ?? {}) };
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const duplicateNote = useAppStore((s) => s.duplicateNote);
  const requestDeleteNote = useAppStore((s) => s.requestDeleteNote);

  const [title, setTitle] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [addingTag, setAddingTag] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);

  const [headings, setHeadings] = useState<{ id: string; level: number; text: string }[]>([]);
  const [stats, setStats] = useState({ words: 0, chars: 0 });
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [mindMapOpen, setMindMapOpen] = useState(false);
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [unlockPass, setUnlockPass] = useState('');
  const [unlockErr, setUnlockErr] = useState('');

  const snapshots =
    useLiveQuery(
      () => db.snapshots.where('noteId').equals(noteId).reverse().sortBy('createdAt'),
      [noteId]
    ) ?? [];

  const allWorkspaceNotes =
    useLiveQuery(
      () =>
        activeWorkspaceId
          ? db.notes
              .where('workspaceId')
              .equals(activeWorkspaceId)
              .filter((n) => !n.deletedAt && n.id !== noteId)
              .toArray()
          : [],
      [activeWorkspaceId, noteId]
    ) ?? [];

  useEffect(() => {
    setTitle(note?.title ?? '');
    setUnlockPass('');
    setUnlockErr('');
  }, [noteId, note?.id]);

  if (!note) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
        ...
      </div>
    );
  }

  const backlinks = allWorkspaceNotes.filter(
    (other) =>
      note.title &&
      other.plainText.toLowerCase().includes(`[[${note.title.toLowerCase()}]]`)
  );

  const isSpecializedDoc =
    note.type === 'pdf' ||
    note.type === 'word' ||
    note.type === 'spreadsheet' ||
    note.type === 'presentation' ||
    note.type === 'image' ||
    note.type === 'video' ||
    note.type === 'canvas' ||
    note.type === 'code';

  const handleLockToggle = async () => {
    if (!note.isLocked) {
      const pass = window.prompt('Bu notu kilitlemek için bir şifre belirle:');
      if (!pass || pass.length < 2) return;
      const encrypted = await encryptString(note.content, pass);
      await db.notes.update(note.id, {
        isLocked: true,
        encryptedContent: encrypted,
        content: '',
        plainText: '',
        updatedAt: Date.now(),
      });
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.encryptedContent) return;
    try {
      const plain = await decryptString(note.encryptedContent, unlockPass);
      await db.notes.update(note.id, {
        isLocked: false,
        content: plain,
        plainText: plain.replace(/<[^>]+>/g, ' '),
        encryptedContent: null,
        updatedAt: Date.now(),
      });
      setUnlockPass('');
      setUnlockErr('');
    } catch {
      setUnlockErr('Şifre hatalı!');
    }
  };

  const handleCreateSnapshot = async () => {
    await db.snapshots.add({
      id: crypto.randomUUID(),
      noteId: note.id,
      title: note.title,
      content: note.content,
      createdAt: Date.now(),
    });
  };

  const handleRestoreSnapshot = async (snapContent: string, snapTitle: string) => {
    await db.notes.update(note.id, {
      title: snapTitle,
      content: snapContent,
      plainText: snapContent.replace(/<[^>]+>/g, ' '),
      updatedAt: Date.now(),
    });
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tagInput.trim().toLowerCase().replace(/^#/, '');
    if (!clean) {
      setAddingTag(false);
      return;
    }
    if (!note.tags.includes(clean)) {
      await db.notes.update(note.id, {
        tags: [...note.tags, clean],
        updatedAt: Date.now(),
      });
    }
    setTagInput('');
    setAddingTag(false);
  };

  const handleRemoveTag = async (tag: string) => {
    await db.notes.update(note.id, {
      tags: note.tags.filter((tg) => tg !== tag),
      updatedAt: Date.now(),
    });
  };

  const handleSetCover = async (cover: string | null) => {
    setCoverPickerOpen(false);
    await db.notes.update(note.id, { cover, updatedAt: Date.now() });
  };

  const handleSetIcon = async (icon: string) => {
    setIconPickerOpen(false);
    await db.notes.update(note.id, { icon, updatedAt: Date.now() });
  };

  const readMin = Math.max(1, Math.ceil(stats.words / 200));

  return (
    <div
      className="flex h-full flex-1 flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-primary)' }}
    >
      {/* Top Note Action Bar */}
      <div
        className="flex h-10 shrink-0 items-center justify-between gap-2 border-b px-4 text-xs"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span>{note.icon}</span>
          {isSpecializedDoc ? (
            <input
              type="text"
              value={title}
              onChange={(e) => {
                const v = e.target.value;
                setTitle(v);
                void db.notes.update(note.id, { title: v, updatedAt: Date.now() });
              }}
              placeholder={t(lang, 'untitled')}
              className="flex-1 bg-transparent font-semibold outline-none truncate"
              style={{ color: 'var(--text-primary)' }}
            />
          ) : (
            <span className="truncate font-medium" style={{ color: 'var(--text-secondary)' }}>
              {title || t(lang, 'untitled')}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isSpecializedDoc && !note.isLocked && (
            <>
              <button
                type="button"
                onClick={() => setMindMapOpen(true)}
                title="Zihin Haritası (Mind Map)"
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <GitFork size={14} />
              </button>
              <button
                type="button"
                onClick={() => setSlideshowOpen(true)}
                title="Not → Slayt Hızlı Sunum"
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Presentation size={14} />
              </button>
              <button
                type="button"
                onClick={() => void handleLockToggle()}
                title="Notu Şifreyle Kilitle"
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Lock size={14} />
              </button>
              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                title="İçindekiler, Backlinks & Geçmiş"
                className="flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
                style={{
                  backgroundColor: inspectorOpen ? 'var(--accent-soft)' : 'transparent',
                  color: inspectorOpen ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <PanelRight size={14} />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              void db.notes.update(note.id, { isFavorite: !note.isFavorite, updatedAt: Date.now() })
            }
            title={note.isFavorite ? t(lang, 'unfavorite') : t(lang, 'favorite')}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: note.isFavorite ? 'var(--warning)' : 'var(--text-muted)' }}
          >
            <Star size={14} fill={note.isFavorite ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={() =>
              void db.notes.update(note.id, { isPinned: !note.isPinned, updatedAt: Date.now() })
            }
            title={note.isPinned ? t(lang, 'unpin') : t(lang, 'pin')}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: note.isPinned ? 'var(--accent)' : 'var(--text-muted)' }}
          >
            <Pin size={14} />
          </button>

          <button
            type="button"
            onClick={() => void duplicateNote(note.id)}
            title={t(lang, 'duplicate')}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Copy size={14} />
          </button>

          <button
            type="button"
            onClick={() => void requestDeleteNote(note.id)}
            title={`${t(lang, 'moveToTrash')} (Del)`}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--danger)' }}
          >
            <Trash2 size={14} />
          </button>

          {isSplitPane && onCloseSplit && (
            <button
              type="button"
              onClick={onCloseSplit}
              title={t(lang, 'closeSplit')}
              className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Locked Note Gate */}
      {note.isLocked ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div
            className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Lock size={26} />
          </div>
          <h2 className="mb-1 text-lg font-bold">Bu Not Şifreyle Kilitli</h2>
          <p className="mb-5 text-xs" style={{ color: 'var(--text-muted)' }}>
            İçeriği AES-256-GCM ile şifrelendi. Açmak için şifreni gir.
          </p>
          <form onSubmit={handleUnlock} className="flex w-full max-w-xs gap-2">
            <input
              autoFocus
              type="password"
              value={unlockPass}
              onChange={(e) => setUnlockPass(e.target.value)}
              placeholder="Not şifresi..."
              className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Unlock size={13} /> Aç
            </button>
          </form>
          {unlockErr && (
            <div className="mt-2 text-xs font-medium" style={{ color: 'var(--danger)' }}>
              {unlockErr}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Specialized Document & Media Editors */}
          {note.type === 'pdf' && <PdfEditor note={note} />}
          {note.type === 'word' && <WordEditor note={note} />}
          {note.type === 'spreadsheet' && <SpreadsheetEditor note={note} />}
          {note.type === 'presentation' && <PresentationEditor note={note} />}
          {note.type === 'image' && <ImageEditor note={note} />}
          {note.type === 'video' && <VideoEditor note={note} />}
          {note.type === 'canvas' && <CanvasEditor note={note} />}
          {note.type === 'code' && <CodeSandboxEditor note={note} />}

          {/* Standard Hybrid Note + Optional Right Inspector */}
          {!isSpecializedDoc && (
            <div className="flex flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto">
                {note.cover && (
                  <div className="group relative h-36 w-full shrink-0" style={{ background: note.cover }}>
                    <div className="absolute bottom-3 right-4 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => setCoverPickerOpen((v) => !v)}
                        className="rounded-lg bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm hover:bg-black/75 cursor-pointer"
                      >
                        {t(lang, 'changeCover')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSetCover(null)}
                        className="rounded-lg bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm hover:bg-black/75 cursor-pointer"
                      >
                        {t(lang, 'removeCover')}
                      </button>
                    </div>
                  </div>
                )}

                <div className="page-container px-6 sm:px-12 py-8">
                  <div className="relative mb-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIconPickerOpen((v) => !v)}
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-3xl transition-transform hover:scale-105 cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-secondary)' }}
                    >
                      {note.icon || '📄'}
                    </button>

                    {!note.cover && (
                      <button
                        type="button"
                        onClick={() => setCoverPickerOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Image size={13} /> {t(lang, 'addCover')}
                      </button>
                    )}

                    {iconPickerOpen && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setIconPickerOpen(false)} />
                        <div
                          className="absolute left-0 top-14 z-30 grid w-64 grid-cols-5 gap-1 rounded-xl border p-2 animate-scale-in"
                          style={{
                            backgroundColor: 'var(--bg-secondary)',
                            borderColor: 'var(--border)',
                            boxShadow: 'var(--shadow)',
                          }}
                        >
                          {EMOJI_CHOICES.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => void handleSetIcon(em)}
                              className="flex h-10 items-center justify-center rounded-lg text-xl hover:bg-[var(--bg-hover)] cursor-pointer"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {coverPickerOpen && (
                      <>
                        <div className="fixed inset-0 z-20" onClick={() => setCoverPickerOpen(false)} />
                        <div
                          className="absolute left-14 top-12 z-30 grid w-72 grid-cols-4 gap-2 rounded-xl border p-3 animate-scale-in"
                          style={{
                            backgroundColor: 'var(--bg-secondary)',
                            borderColor: 'var(--border)',
                            boxShadow: 'var(--shadow)',
                          }}
                        >
                          {COVER_GRADIENTS.map((grad, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => void handleSetCover(grad)}
                              className="h-10 rounded-lg border border-white/10 transition-transform hover:scale-105 cursor-pointer"
                              style={{ background: grad }}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  {/* Note Title */}
                  <input
                    type="text"
                    value={title}
                    placeholder={t(lang, 'untitled')}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTitle(v);
                      void db.notes.update(note.id, { title: v, updatedAt: Date.now() });
                    }}
                    className="mb-3 w-full bg-transparent text-3xl sm:text-4xl font-bold tracking-tight outline-none placeholder:opacity-40"
                    style={{ color: 'var(--text-primary)' }}
                  />

                  {/* Tags Bar */}
                  <div className="mb-5 flex flex-wrap items-center gap-1.5">
                    {note.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <Hash size={11} />
                        {tag}
                        <button
                          type="button"
                          onClick={() => void handleRemoveTag(tag)}
                          className="ml-0.5 hover:opacity-70 cursor-pointer"
                        >
                          <X size={11} />
                        </button>
                      </span>
                    ))}

                    {addingTag ? (
                      <form onSubmit={handleAddTag} className="inline-flex">
                        <input
                          autoFocus
                          type="text"
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          onBlur={() => setAddingTag(false)}
                          placeholder={t(lang, 'addTag')}
                          className="w-28 rounded-full border px-2.5 py-0.5 text-xs outline-none"
                          style={{
                            backgroundColor: 'var(--bg-secondary)',
                            borderColor: 'var(--accent)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAddingTag(true)}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Plus size={11} /> {t(lang, 'addTag')}
                      </button>
                    )}
                  </div>

                  {/* Full Hybrid TipTap Editor */}
                  <HybridEditor
                    note={note}
                    onHeadingsChange={setHeadings}
                    onStatsChange={setStats}
                  />
                </div>
              </div>

              {/* Right Inspector: TOC, Backlinks, Version Snapshots */}
              {inspectorOpen && (
                <aside
                  className="w-64 shrink-0 overflow-y-auto border-l p-4 space-y-6 text-xs"
                  style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                >
                  {/* TOC */}
                  <div>
                    <div
                      className="mb-2 flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <ListTree size={12} /> İçindekiler (TOC)
                    </div>
                    {headings.length === 0 ? (
                      <div className="opacity-50">Başlık yok (H1/H2/H3 ekle)</div>
                    ) : (
                      <ul className="space-y-1">
                        {headings.map((h) => (
                          <li
                            key={h.id}
                            className="truncate"
                            style={{
                              paddingLeft: `${(h.level - 1) * 10}px`,
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {h.text}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Backlinks */}
                  <div>
                    <div
                      className="mb-2 flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Link2 size={12} /> Backlinks ({backlinks.length})
                    </div>
                    {backlinks.length === 0 ? (
                      <div className="opacity-50">Bu nota bağlantı veren not yok.</div>
                    ) : (
                      <div className="space-y-1">
                        {backlinks.map((bl) => (
                          <button
                            key={bl.id}
                            type="button"
                            onClick={() => openNote(bl.id)}
                            className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                            style={{ color: 'var(--accent)' }}
                          >
                            <span>{bl.icon}</span>
                            <span className="truncate">{bl.title}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Version Snapshots */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <History size={12} /> Sürüm Geçmişi
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCreateSnapshot()}
                        className="rounded px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        + Kaydet
                      </button>
                    </div>
                    {snapshots.length === 0 ? (
                      <div className="opacity-50">Henüz kayıtlı sürüm yok.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {snapshots.map((snap) => (
                          <div
                            key={snap.id}
                            className="flex items-center justify-between rounded-lg border px-2 py-1.5"
                            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-primary)' }}
                          >
                            <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                              {new Date(snap.createdAt).toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRestoreSnapshot(snap.content, snap.title)}
                              title="Bu sürüme dön"
                              className="hover:text-[var(--accent)] cursor-pointer"
                            >
                              <RotateCcw size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </aside>
              )}
            </div>
          )}

          {/* Bottom Status Bar */}
          {!isSpecializedDoc && layout.showStatusBar && (
            <div
              className="flex h-8 shrink-0 items-center justify-between border-t px-4 text-[11px]"
              style={{
                backgroundColor: 'var(--bg-secondary)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <div className="flex items-center gap-3">
                <span>
                  {stats.words} {t(lang, 'words')}
                </span>
                <span>
                  {stats.chars} {t(lang, 'chars')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock size={11} /> ~{readMin} {t(lang, 'minRead')}
                </span>
              </div>
              <div>
                {t(lang, 'lastEdited')}:{' '}
                {new Date(note.updatedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
          )}
        </>
      )}

      {mindMapOpen && (
        <MindMapModal
          title={title}
          headings={headings}
          onClose={() => setMindMapOpen(false)}
        />
      )}

      {slideshowOpen && (
        <NoteSlideshowModal
          title={title}
          html={note.content}
          onClose={() => setSlideshowOpen(false)}
        />
      )}
    </div>
  );
};
