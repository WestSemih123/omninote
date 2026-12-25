import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bell, Plus, Trash2, X, CheckCircle2 } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';

export const RemindersModal: React.FC = () => {
  const open = useAppStore((s) => s.remindersModalOpen);
  const setOpen = useAppStore((s) => s.setRemindersModalOpen);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);

  const [title, setTitle] = useState('');
  const [dateTime, setDateTime] = useState(() => {
    const d = new Date(Date.now() + 15 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });

  const reminders =
    useLiveQuery(
      () =>
        db.reminders
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .sortBy('remindAt'),
      [activeWorkspaceId]
    ) ?? [];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const requestNotifPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !dateTime) return;
    await requestNotifPermission();
    const ts = new Date(dateTime).getTime();
    await db.reminders.add({
      id: crypto.randomUUID(),
      workspaceId: activeWorkspaceId,
      noteId: null,
      title: title.trim(),
      remindAt: ts,
      fired: false,
      createdAt: Date.now(),
    });
    setTitle('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-6 space-y-4 animate-scale-in"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-bold">
            <Bell size={18} style={{ color: 'var(--accent)' }} /> Hatırlatıcılar & Bildirimler
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleAdd} className="space-y-2.5">
          <input
            autoFocus
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ne hatırlatayım? (ör: Toplantı notlarını gözden geçir)"
            className="w-full rounded-xl border px-3 py-2 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
          />
          <div className="flex gap-2">
            <input
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Plus size={14} /> Kur
            </button>
          </div>
        </form>

        <div className="max-h-64 overflow-y-auto space-y-2">
          {reminders.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Henüz kurulu hatırlatıcı yok.
            </div>
          ) : (
            reminders.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
              >
                <div className="min-w-0 flex-1">
                  <div className={`font-semibold truncate ${r.fired ? 'line-through opacity-55' : ''}`}>
                    {r.fired && <CheckCircle2 size={12} className="inline mr-1 text-emerald-500" />}
                    {r.title}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {new Date(r.remindAt).toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void db.reminders.delete(r.id)}
                  className="p-1 rounded hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
