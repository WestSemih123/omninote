import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Sparkles,
  X,
  KeyRound,
  FileText,
  Wand2,
  Brain,
  CheckSquare,
  Send,
  Copy,
  PlusCircle,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import {
  callAiProvider,
  DEFAULT_AI_CONFIG,
  loadAiConfig,
  saveAiConfig,
  type AiConfig,
  type AiProvider,
} from '../../utils/aiClient';

export const AiAssistantModal: React.FC = () => {
  const open = useAppStore((s) => s.aiModalOpen);
  const setOpen = useAppStore((s) => s.setAiModalOpen);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const lang = useAppStore((s) => s.appearance.language);

  const activeNoteId = tabs.find((tab) => tab.id === activeTabId)?.noteId ?? null;
  const activeNote = useLiveQuery(
    () => (activeNoteId ? db.notes.get(activeNoteId) : undefined),
    [activeNoteId]
  );

  const [config, setConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      const loaded = await loadAiConfig();
      setConfig(loaded);
      if (!loaded.apiKey) setShowKeyConfig(true);
    })();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const langInstruction =
    lang === 'tr'
      ? 'Yanıtı Türkçe ver.'
      : lang === 'de'
        ? 'Antworte auf Deutsch.'
        : 'Respond in English.';

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAiConfig(config);
    setShowKeyConfig(false);
    setStatusMsg('API ayarları yerel olarak kaydedildi!');
    setTimeout(() => setStatusMsg(null), 2000);
  };

  const runAction = async (
    kind: 'summarize' | 'polish' | 'flashcards' | 'tasks' | 'custom'
  ) => {
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    setOutput('');

    const noteTitle = activeNote?.title || 'İsimsiz Not';
    const noteBody = (activeNote?.plainText || '').slice(0, 12000);

    try {
      if (kind === 'flashcards') {
        const res = await callAiProvider(
          config,
          `You are a study assistant. Extract 4 to 6 concise flashcards from the user's note. Return ONLY a valid JSON array of objects like [{"front":"question","back":"answer"}] without markdown fences. ${langInstruction}`,
          `Title: ${noteTitle}\n\nContent:\n${noteBody}`
        );
        const cleanJson = res.replace(/```json|```/g, '').trim();
        const cards = JSON.parse(cleanJson) as { front: string; back: string }[];
        if (Array.isArray(cards) && cards.length > 0) {
          const now = Date.now();
          for (const c of cards) {
            if (c.front && c.back) {
              await db.flashcards.add({
                id: crypto.randomUUID(),
                workspaceId: activeWorkspaceId,
                noteId: activeNote?.id ?? null,
                front: String(c.front),
                back: String(c.back),
                interval: 1,
                easeFactor: 2.5,
                repetitions: 0,
                nextReviewAt: now,
                createdAt: now,
              });
            }
          }
          setOutput(
            cards.map((c, i) => `${i + 1}. S: ${c.front}\n   C: ${c.back}`).join('\n\n')
          );
          setStatusMsg(`${cards.length} flashcard üretilip Flashcards destene eklendi!`);
        } else {
          setOutput(res);
        }
      } else {
        const prompts = {
          summarize: `Summarize the following note into concise, clear bullet points. ${langInstruction}`,
          polish: `Fix spelling/grammar and improve clarity of the following note while keeping the original meaning and tone. ${langInstruction}`,
          tasks: `Extract actionable to-do items from the note as a clean bullet list (one task per line). ${langInstruction}`,
          custom: `You are OmniNote's helpful AI assistant. Answer the user's request based on the provided note context. ${langInstruction}`,
        };

        const userMsg =
          kind === 'custom'
            ? `Note Title: ${noteTitle}\nNote Content:\n${noteBody}\n\nUser Question: ${customPrompt}`
            : `Note Title: ${noteTitle}\n\nNote Content:\n${noteBody}`;

        const res = await callAiProvider(config, prompts[kind], userMsg);
        setOutput(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const appendOutputToNote = async () => {
    if (!activeNote || !output.trim()) return;
    const htmlBlock = `<blockquote><p><strong>✨ AI Asistanı:</strong></p>${output
      .split('\n')
      .map((l) => `<p>${l.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`)
      .join('')}</blockquote><p></p>`;
    await db.notes.update(activeNote.id, {
      content: `${activeNote.content || ''}${htmlBlock}`,
      plainText: `${activeNote.plainText}\n${output}`,
      updatedAt: Date.now(),
    });
    setStatusMsg('Yanıt aktif nota eklendi!');
    setTimeout(() => setStatusMsg(null), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <Sparkles size={18} style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">
              {lang === 'tr'
                ? 'AI Asistanı (Sunucusuz • Kendi API Anahtarınla)'
                : lang === 'de'
                  ? 'KI-Assistent (Ohne Server • Eigener API-Schlüssel)'
                  : 'AI Assistant (Serverless • Bring Your Own Key)'}
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowKeyConfig((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{
                borderColor: showKeyConfig ? 'var(--accent)' : 'var(--border)',
                color: showKeyConfig ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              <KeyRound size={12} /> API Ayarları
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* API Key Config Panel */}
          {showKeyConfig && (
            <form
              onSubmit={handleSaveConfig}
              className="rounded-2xl border p-4 space-y-3 text-xs"
              style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
            >
              <div className="font-bold">Sağlayıcı & API Anahtarı (Sadece Yerel Tarayıcıda Saklanır)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={config.provider}
                  onChange={(e) => {
                    const prov = e.target.value as AiProvider;
                    setConfig({
                      ...config,
                      provider: prov,
                      model: prov === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini',
                    });
                  }}
                  className="rounded-xl border px-3 py-2 outline-none"
                  style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                >
                  <option value="gemini">Google Gemini API</option>
                  <option value="openai">OpenAI API</option>
                </select>

                <input
                  type="text"
                  value={config.model}
                  onChange={(e) => setConfig({ ...config, model: e.target.value })}
                  placeholder="Model (ör: gemini-2.5-flash)"
                  className="rounded-xl border px-3 py-2 outline-none font-mono"
                  style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                />
              </div>

              <div className="flex gap-2">
                <input
                  type="password"
                  value={config.apiKey}
                  onChange={(e) => setConfig({ ...config, apiKey: e.target.value })}
                  placeholder="API anahtarını buraya yapıştır..."
                  className="flex-1 rounded-xl border px-3 py-2 outline-none font-mono"
                  style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
                />
                <button
                  type="submit"
                  className="rounded-xl px-4 py-2 font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                >
                  Kaydet
                </button>
              </div>
            </form>
          )}

          {/* Active Note Context Badge */}
          <div className="text-xs flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
            <span>Aktif Not Bağlamı:</span>
            <span
              className="rounded-lg px-2 py-0.5 font-semibold"
              style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-primary)' }}
            >
              {activeNote ? `${activeNote.icon} ${activeNote.title || 'İsimsiz Not'}` : 'Seçili not yok'}
            </span>
          </div>

          {/* 1-Click AI Quick Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'summarize' as const, label: 'Notu Özetle', icon: <FileText size={14} /> },
              { id: 'polish' as const, label: 'Yazıyı Düzelt', icon: <Wand2 size={14} /> },
              { id: 'flashcards' as const, label: 'Flashcard Üret', icon: <Brain size={14} /> },
              { id: 'tasks' as const, label: 'Görevleri Çıkar', icon: <CheckSquare size={14} /> },
            ].map((act) => (
              <button
                key={act.id}
                type="button"
                disabled={loading || !activeNote}
                onClick={() => void runAction(act.id)}
                className="flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-45 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
              >
                <span style={{ color: 'var(--accent)' }}>{act.icon}</span>
                {act.label}
              </button>
            ))}
          </div>

          {/* Custom Prompt Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (customPrompt.trim()) void runAction('custom');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Bu notla ilgili istediğini sor veya görev ver..."
              className="flex-1 rounded-xl border px-3.5 py-2.5 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
            />
            <button
              type="submit"
              disabled={loading || !customPrompt.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-45 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Send size={13} /> Gönder
            </button>
          </form>

          {error && (
            <div
              className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
              style={{ borderColor: 'var(--danger)', color: 'var(--danger)', backgroundColor: 'rgba(239,68,68,0.1)' }}
            >
              <AlertTriangle size={14} /> {error}
            </div>
          )}

          {statusMsg && (
            <div
              className="flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium"
              style={{ borderColor: 'var(--success)', color: 'var(--success)', backgroundColor: 'rgba(16,185,129,0.1)' }}
            >
              <Check size={14} /> {statusMsg}
            </div>
          )}

          {loading && (
            <div className="py-8 text-center text-xs animate-pulse" style={{ color: 'var(--accent)' }}>
              ✨ AI düşünüyor...
            </div>
          )}

          {output && (
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
            >
              <div className="whitespace-pre-wrap text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {output}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(output);
                    setStatusMsg('Panoya kopyalandı!');
                    setTimeout(() => setStatusMsg(null), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <Copy size={12} /> Kopyala
                </button>
                {activeNote && activeNote.type === 'note' && (
                  <button
                    type="button"
                    onClick={() => void appendOutputToNote()}
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
                  >
                    <PlusCircle size={12} /> Aktif Nota Ekle
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
