import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Flame, Plus, Trash2, CalendarCheck, Check } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { BUILTIN_TEMPLATES, renderTemplateVariables } from '../../utils/templates';

function getLast7Days(): string[] {
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function calcStreak(dates: string[]): number {
  const set = new Set(dates);
  let streak = 0;
  const d = new Date();
  while (true) {
    const key = d.toISOString().slice(0, 10);
    if (set.has(key)) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export const HabitsView: React.FC = () => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const setMainView = useAppStore((s) => s.setMainView);

  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('💧');

  const habits =
    useLiveQuery(
      () => db.habits.where('workspaceId').equals(activeWorkspaceId).toArray(),
      [activeWorkspaceId]
    ) ?? [];

  const allNotes =
    useLiveQuery(
      () =>
        db.notes
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .filter((n) => !n.deletedAt)
          .toArray(),
      [activeWorkspaceId]
    ) ?? [];

  // Build 84-day (12-week) Obsidian/GitHub-style Activity Heatmap
  const heatmapDays = Array.from({ length: 84 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (83 - idx));
    const key = d.toISOString().slice(0, 10);
    const count = allNotes.filter(
      (n) =>
        new Date(n.updatedAt).toISOString().slice(0, 10) === key ||
        new Date(n.createdAt).toISOString().slice(0, 10) === key
    ).length;
    return { key, count };
  });

  const last7 = getLast7Days();
  const today = last7[last7.length - 1];

  const handleAddHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await db.habits.add({
      id: crypto.randomUUID(),
      workspaceId: activeWorkspaceId,
      name: newName.trim(),
      icon: newIcon,
      color: '#6366f1',
      completedDates: [],
      createdAt: Date.now(),
    });
    setNewName('');
  };

  const toggleDate = async (habitId: string, date: string, current: string[]) => {
    const exists = current.includes(date);
    const next = exists ? current.filter((d) => d !== date) : [...current, date];
    await db.habits.update(habitId, { completedDates: next });
  };

  const openOrCreateDailyNote = async () => {
    const title = `Günlük — ${today}`;
    const existing = await db.notes
      .where('workspaceId')
      .equals(activeWorkspaceId)
      .filter((n) => !n.deletedAt && n.title === title)
      .first();

    if (existing) {
      openNote(existing.id);
      setMainView('editor');
      return;
    }

    const dailyTpl = BUILTIN_TEMPLATES[0];
    const html = renderTemplateVariables(dailyTpl.content);
    const now = Date.now();
    const id = crypto.randomUUID();
    await db.notes.add({
      id,
      workspaceId: activeWorkspaceId,
      parentId: null,
      type: 'note',
      title,
      icon: '☀️',
      cover: null,
      content: html,
      plainText: html.replace(/<[^>]+>/g, ' '),
      tags: ['günlük'],
      dueDate: today,
      isFavorite: false,
      isPinned: false,
      isLocked: false,
      order: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    openNote(id, true);
    setMainView('editor');
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-8" style={{ backgroundColor: 'var(--bg-primary)' }}>
      <div className="page-container space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Flame size={22} style={{ color: 'var(--warning)' }} /> Günlük Not & Alışkanlık Takibi
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Bugün: {today} • Zinciri kırmadan devam et!
            </p>
          </div>

          <button
            type="button"
            onClick={() => void openOrCreateDailyNote()}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <CalendarCheck size={15} /> Bugünün Günlük Notunu Aç
          </button>
        </div>

        {/* Add Habit Form */}
        <form onSubmit={handleAddHabit} className="flex gap-2">
          <select
            value={newIcon}
            onChange={(e) => setNewIcon(e.target.value)}
            className="rounded-xl border px-3 py-2 text-base"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
          >
            {['💧', '📚', '🏃', '🧘', '💻', '✍️', '🍎', '😴'].map((em) => (
              <option key={em} value={em}>
                {em}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Yeni alışkanlık ekle (ör: 30 dk kitap oku)..."
            className="flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
            style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Plus size={14} /> Ekle
          </button>
        </form>

        {/* Habit Grid */}
        <div className="space-y-2.5">
          {habits.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed py-12 text-center text-sm"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              Henüz alışkanlık eklemedin. Yukarıdan ilk alışkanlığını ekleyebilirsin!
            </div>
          ) : (
            habits.map((h) => {
              const streak = calcStreak(h.completedDates);
              return (
                <div
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-4"
                  style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-3 min-w-44">
                    <span className="text-2xl">{h.icon}</span>
                    <div>
                      <div className="font-semibold text-sm">{h.name}</div>
                      <div className="text-xs flex items-center gap-1" style={{ color: 'var(--warning)' }}>
                        <Flame size={12} /> {streak} gün seri
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {last7.map((d) => {
                      const done = h.completedDates.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => void toggleDate(h.id, d, h.completedDates)}
                          title={d}
                          className="flex flex-col items-center gap-1 cursor-pointer"
                        >
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {d.slice(8)}
                          </span>
                          <span
                            className="flex h-8 w-8 items-center justify-center rounded-xl border transition-all"
                            style={{
                              backgroundColor: done ? 'var(--success)' : 'var(--bg-primary)',
                              borderColor: done ? 'var(--success)' : 'var(--border)',
                              color: done ? '#fff' : 'transparent',
                            }}
                          >
                            <Check size={14} />
                          </span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => void db.habits.delete(h.id)}
                      className="ml-2 p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 12-Week Writing Activity Heatmap (Obsidian/GitHub style) */}
        <div
          className="rounded-2xl border p-5 space-y-3"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">📊 Yazma Aktivite Isı Haritası (Son 12 Hafta)</h2>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {allNotes.length} toplam not/belge
            </span>
          </div>
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 overflow-x-auto pb-1">
            {heatmapDays.map((cell) => {
              const opacity =
                cell.count === 0 ? 0.12 : cell.count === 1 ? 0.4 : cell.count === 2 ? 0.7 : 1;
              return (
                <div
                  key={cell.key}
                  title={`${cell.key}: ${cell.count} aktivite`}
                  className="h-4 w-4 rounded-sm transition-transform hover:scale-125"
                  style={{
                    backgroundColor: cell.count > 0 ? 'var(--accent)' : 'var(--text-muted)',
                    opacity,
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
