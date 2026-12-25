import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  BookmarkPlus,
  Download,
  Trash2,
  Scissors,
  Clock,
  Repeat,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { Note, VideoBookmark, VideoMetaData } from '../../types';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function parseMeta(raw: string): VideoMetaData {
  try {
    const parsed = JSON.parse(raw) as Partial<VideoMetaData>;
    return {
      trimStart: parsed.trimStart ?? 0,
      trimEnd: parsed.trimEnd ?? null,
      bookmarks: parsed.bookmarks ?? [],
      notes: parsed.notes ?? '',
    };
  } catch {
    return { trimStart: 0, trimEnd: null, bookmarks: [], notes: '' };
  }
}

interface VideoEditorProps {
  note: Note;
}

export const VideoEditor: React.FC<VideoEditorProps> = ({ note }) => {
  const [meta, setMeta] = useState<VideoMetaData>(() => parseMeta(note.content));
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [loopTrim, setLoopTrim] = useState(false);
  const [bookmarkLabel, setBookmarkLabel] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const openNote = useAppStore((s) => s.openNote);

  useEffect(() => {
    setMeta(parseMeta(note.content));
  }, [note.id]);

  useEffect(() => {
    let url: string | null = null;
    (async () => {
      if (!note.fileId) return;
      const stored = await db.files.get(note.fileId);
      if (!stored) return;
      url = URL.createObjectURL(stored.blob);
      setObjectUrl(url);
    })();
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [note.fileId]);

  const updateMeta = async (patch: Partial<VideoMetaData>) => {
    const next = { ...meta, ...patch };
    setMeta(next);
    await db.notes.update(note.id, {
      content: JSON.stringify(next),
      plainText: `${note.title} ${next.notes} ${next.bookmarks.map((b) => b.label).join(' ')}`,
      updatedAt: Date.now(),
    });
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setSpeed(nextSpeed);
    if (videoRef.current) videoRef.current.playbackRate = nextSpeed;
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || !loopTrim) return;
    if (meta.trimEnd !== null && v.currentTime >= meta.trimEnd) {
      v.currentTime = meta.trimStart;
    }
  };

  const handleAddBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    const time = videoRef.current?.currentTime ?? 0;
    const bm: VideoBookmark = {
      id: crypto.randomUUID(),
      time,
      label: bookmarkLabel.trim() || `An @ ${formatTime(time)}`,
    };
    void updateMeta({
      bookmarks: [...meta.bookmarks, bm].sort((a, b) => a.time - b.time),
    });
    setBookmarkLabel('');
  };

  const handleCaptureFrame = async () => {
    const v = videoRef.current;
    if (!v || v.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!blob) return;

    const now = Date.now();
    const fileId = crypto.randomUUID();
    const newNoteId = crypto.randomUUID();
    const stamp = formatTime(v.currentTime);
    await db.files.add({
      id: fileId,
      workspaceId: note.workspaceId,
      name: `${note.title}-${stamp}.png`,
      mimeType: 'image/png',
      size: blob.size,
      blob,
      createdAt: now,
      updatedAt: now,
    });
    await db.notes.add({
      id: newNoteId,
      workspaceId: note.workspaceId,
      parentId: note.parentId,
      type: 'image',
      title: `${note.title} — Kare (${stamp})`,
      icon: '🖼️',
      cover: null,
      content: JSON.stringify({
        brightness: 100,
        contrast: 100,
        saturate: 100,
        grayscale: 0,
        rotation: 0,
        flipH: false,
        flipV: false,
        caption: `${note.title} videosundan ${stamp} anında yakalandı.`,
      }),
      plainText: `${note.title} kare ${stamp}`,
      fileId,
      mimeType: 'image/png',
      fileName: `${note.title}-${stamp}.png`,
      fileSize: blob.size,
      tags: ['fotoğraf', 'video-kare'],
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: 99,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    setStatusMsg(`Kare (${stamp}) yeni fotoğraf notu olarak kaydedildi!`);
    setTimeout(() => setStatusMsg(null), 2500);
    openNote(newNoteId, true);
  };

  const handleDownload = async () => {
    if (!note.fileId) return;
    const stored = await db.files.get(note.fileId);
    if (!stored) return;
    const url = URL.createObjectURL(stored.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = stored.name || `${note.title || 'video'}.mp4`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span style={{ color: 'var(--text-muted)' }}>Hız:</span>
          {[0.5, 1, 1.25, 1.5, 2].map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => handleSpeedChange(sp)}
              className="rounded-md px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor: speed === sp ? 'var(--accent-soft)' : 'transparent',
                color: speed === sp ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {sp}x
            </button>
          ))}

          <div className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--border)' }} />

          <button
            type="button"
            onClick={() =>
              void updateMeta({ trimStart: videoRef.current?.currentTime ?? 0 })
            }
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Scissors size={12} /> Başlangıç ({formatTime(meta.trimStart)})
          </button>

          <button
            type="button"
            onClick={() =>
              void updateMeta({ trimEnd: videoRef.current?.currentTime ?? null })
            }
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Scissors size={12} /> Bitiş ({meta.trimEnd !== null ? formatTime(meta.trimEnd) : '--:--'})
          </button>

          <button
            type="button"
            onClick={() => setLoopTrim((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 cursor-pointer"
            style={{
              backgroundColor: loopTrim ? 'var(--accent-soft)' : 'transparent',
              borderColor: loopTrim ? 'var(--accent)' : 'var(--border)',
              color: loopTrim ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Repeat size={12} /> Aralığı Döngüle
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCaptureFrame()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}
          >
            <Camera size={13} /> Kare Yakala
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Download size={13} /> İndir
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className="px-4 py-1 text-center text-xs font-medium"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {statusMsg}
        </div>
      )}

      {/* Main Split: Video Player + Timestamped Notes */}
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row overflow-hidden">
        <div
          className="flex flex-1 items-center justify-center p-6 overflow-auto"
          style={{ backgroundColor: 'var(--bg-tertiary)' }}
        >
          {objectUrl ? (
            <video
              ref={videoRef}
              src={objectUrl}
              controls
              onTimeUpdate={handleTimeUpdate}
              className="max-h-[68vh] w-full max-w-4xl rounded-2xl bg-black shadow-2xl"
            />
          ) : (
            <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
              Video yükleniyor...
            </div>
          )}
        </div>

        <div
          className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l p-4 flex flex-col gap-4 overflow-y-auto"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        >
          <div>
            <div
              className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <Clock size={12} /> Zaman Damgalı Notlar
            </div>

            <form onSubmit={handleAddBookmark} className="mb-3 flex gap-1.5">
              <input
                type="text"
                value={bookmarkLabel}
                onChange={(e) => setBookmarkLabel(e.target.value)}
                placeholder="Bu ana not düş..."
                className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-primary)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                className="flex items-center justify-center rounded-lg px-2.5 py-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                <BookmarkPlus size={14} />
              </button>
            </form>

            <div className="space-y-1.5">
              {meta.bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  onClick={() => {
                    if (videoRef.current) {
                      videoRef.current.currentTime = bm.time;
                      void videoRef.current.play();
                    }
                  }}
                  className="group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer hover:bg-[var(--bg-hover)]"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-primary)' }}
                >
                  <div className="min-w-0 flex-1">
                    <span
                      className="mr-2 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {formatTime(bm.time)}
                    </span>
                    <span className="truncate">{bm.label}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void updateMeta({
                        bookmarks: meta.bookmarks.filter((b) => b.id !== bm.id),
                      });
                    }}
                    className="opacity-0 group-hover:opacity-100 hover:text-[var(--danger)]"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex-1 flex flex-col pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <label className="mb-1.5 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Genel Video Notları
            </label>
            <textarea
              rows={5}
              value={meta.notes}
              onChange={(e) => void updateMeta({ notes: e.target.value })}
              placeholder="Video özeti, önemli noktalar..."
              className="flex-1 w-full rounded-xl border p-2.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-primary)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
