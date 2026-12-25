import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Brain, Plus, RotateCw, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import type { Flashcard } from '../../types';

export const FlashcardsView: React.FC = () => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [studyMode, setStudyMode] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const cards =
    useLiveQuery(
      () => db.flashcards.where('workspaceId').equals(activeWorkspaceId).toArray(),
      [activeWorkspaceId]
    ) ?? [];

  const now = Date.now();
  const dueCards = cards.filter((c) => c.nextReviewAt <= now);
  const currentCard = dueCards[0] ?? null;

  const handleAddCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    await db.flashcards.add({
      id: crypto.randomUUID(),
      workspaceId: activeWorkspaceId,
      noteId: null,
      front: front.trim(),
      back: back.trim(),
      interval: 1,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewAt: Date.now(),
      createdAt: Date.now(),
    });
    setFront('');
    setBack('');
  };

  // SM-2 spaced repetition rating (1=Again, 3=Hard, 4=Good, 5=Easy)
  const rateCard = async (card: Flashcard, quality: number) => {
    let reps = card.repetitions;
    let interval = card.interval;
    let ef = card.easeFactor;

    if (quality < 3) {
      reps = 0;
      interval = 1;
    } else {
      if (reps === 0) interval = 1;
      else if (reps === 1) interval = 6;
      else interval = Math.round(interval * ef);
      reps += 1;
    }
    ef = Math.max(1.3, ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));

    const nextReviewAt = Date.now() + interval * 24 * 60 * 60 * 1000;
    await db.flashcards.update(card.id, {
      repetitions: reps,
      interval,
      easeFactor: ef,
      nextReviewAt,
    });
    setFlipped(false);
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-8" style={{ backgroundColor: 'var(--bg-primary)' }}>
      <div className="page-container space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Brain size={22} style={{ color: 'var(--accent)' }} /> Flashcards — Aralıklı Tekrar
            </h1>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Toplam {cards.length} kart • Bugün çalışılacak: {dueCards.length} kart
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setStudyMode((v) => !v);
              setFlipped(false);
            }}
            className="rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            {studyMode ? 'Kart Listesine Dön' : `Çalışmaya Başla (${dueCards.length})`}
          </button>
        </div>

        {studyMode ? (
          currentCard ? (
            <div className="mx-auto max-w-xl space-y-4 pt-6">
              <div
                onClick={() => setFlipped((v) => !v)}
                className="flex min-h-64 flex-col items-center justify-center rounded-3xl border p-8 text-center cursor-pointer transition-all shadow-xl"
                style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
              >
                <div className="mb-3 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                  {flipped ? 'CEVAP' : 'SORU (Çevirmek için tıkla)'}
                </div>
                <div className="text-xl font-semibold whitespace-pre-wrap">
                  {flipped ? currentCard.back : currentCard.front}
                </div>
                <RotateCw size={14} className="mt-6 opacity-40" />
              </div>

              {flipped && (
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: 'Tekrar (1g)', q: 1, color: '#ef4444' },
                    { label: 'Zor', q: 3, color: '#f59e0b' },
                    { label: 'İyi', q: 4, color: '#10b981' },
                    { label: 'Kolay', q: 5, color: '#3b82f6' },
                  ].map((btn) => (
                    <button
                      key={btn.q}
                      type="button"
                      onClick={() => void rateCard(currentCard, btn.q)}
                      className="rounded-xl py-2.5 text-xs font-bold text-white cursor-pointer hover:opacity-90"
                      style={{ backgroundColor: btn.color }}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div
              className="rounded-2xl border border-dashed py-16 text-center text-sm"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              🎉 Harika! Bugün tekrar edilecek tüm kartları tamamladın.
            </div>
          )
        ) : (
          <>
            <form
              onSubmit={handleAddCard}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border p-4"
              style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
            >
              <input
                type="text"
                value={front}
                onChange={(e) => setFront(e.target.value)}
                placeholder="Ön Yüz (Soru / Kavram)..."
                className="rounded-xl border px-3 py-2 text-sm outline-none"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={back}
                  onChange={(e) => setBack(e.target.value)}
                  placeholder="Arka Yüz (Cevap)..."
                  className="flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
                  style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                >
                  <Plus size={14} /> Ekle
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {cards.map((c) => (
                <div
                  key={c.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border p-4"
                  style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                >
                  <div className="space-y-1">
                    <div className="text-sm font-bold">{c.front}</div>
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {c.back}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void db.flashcards.delete(c.id)}
                    className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
