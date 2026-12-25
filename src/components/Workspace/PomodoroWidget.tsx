import React, { useEffect, useState } from 'react';
import { Timer, Play, Pause, RotateCcw } from 'lucide-react';

export const PomodoroWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          const nextMode = mode === 'focus' ? 'break' : 'focus';
          setMode(nextMode);
          return nextMode === 'focus' ? 25 * 60 : 5 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Pomodoro Sayacı"
        className="flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-mono font-semibold transition-colors hover:bg-[var(--bg-hover)] cursor-pointer"
        style={{
          backgroundColor: running ? 'var(--accent-soft)' : 'transparent',
          color: running ? 'var(--accent)' : 'var(--text-secondary)',
        }}
      >
        <Timer size={14} />
        {running && <span>{mm}:{ss}</span>}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            className="absolute right-0 top-9 z-40 w-56 rounded-2xl border p-4 text-center space-y-3 animate-scale-in"
            style={{
              backgroundColor: 'var(--bg-secondary)',
              borderColor: 'var(--border)',
              boxShadow: 'var(--shadow)',
            }}
          >
            <div className="flex justify-center gap-1 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setMode('focus');
                  setSecondsLeft(25 * 60);
                }}
                className="rounded-lg px-2.5 py-1 cursor-pointer"
                style={{
                  backgroundColor: mode === 'focus' ? 'var(--accent-soft)' : 'transparent',
                  color: mode === 'focus' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                Odak (25dk)
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setMode('break');
                  setSecondsLeft(5 * 60);
                }}
                className="rounded-lg px-2.5 py-1 cursor-pointer"
                style={{
                  backgroundColor: mode === 'break' ? 'var(--accent-soft)' : 'transparent',
                  color: mode === 'break' ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                Mola (5dk)
              </button>
            </div>

            <div className="font-mono text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {mm}:{ss}
            </div>

            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="inline-flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                {running ? <Pause size={13} /> : <Play size={13} />}
                {running ? 'Duraklat' : 'Başlat'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(mode === 'focus' ? 25 * 60 : 5 * 60);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-xl border hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border)' }}
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
