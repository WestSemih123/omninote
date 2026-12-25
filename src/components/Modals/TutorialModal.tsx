import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Upload,
  Palette,
  Columns2,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';

interface TutorialStep {
  icon: React.ReactNode;
  badge: string;
  title: string;
  description: string;
  highlights: string[];
}

const STEPS_TR: TutorialStep[] = [
  {
    icon: <Sparkles size={28} />,
    badge: '1 / 4 • Hoş Geldin',
    title: "OmniNote'a Hoş Geldin!",
    description:
      'OmniNote tamamen tarayıcında (yerel IndexedDB) çalışan, hız ve zarafet odaklı hepsi-bir-arada not defterindir.',
    highlights: [
      'Sol menüden çalışma alanları (İş, Okul, Kişisel) ve iç içe klasör/alt sayfalar oluşturabilirsin.',
      'Tüm verilerin cihazında kalır, internet olmadan bile PWA olarak çalışır.',
      'Alt sayfa eklemek için herhangi bir notun üzerine gelip + simgesine tıkla.',
    ],
  },
  {
    icon: <Upload size={28} />,
    badge: '2 / 4 • Evrensel İçe Aktarma & Düzenleme',
    title: 'PDF, Word, Excel, PowerPoint, Fotoğraf & Video',
    description:
      'Sol menüdeki "İçe Aktar" butonunu kullan veya dosyaları doğrudan uygulama penceresine sürükleyip bırak!',
    highlights: [
      'PDF: Sayfa döndür, sil, üzerine renkli not ekle ve düzenlenmiş PDF olarak indir.',
      'Word (.docx) & Excel (.xlsx/.csv): Doğrudan düzenle, formül yaz (=SUM, =B2*C2) ve geri indir.',
      'PowerPoint (.pptx): Slaytları düzenle, tam ekran sunum yap ve .pptx indir.',
      'Fotoğraf & Video: Filtre/döndürme/çizim yap, videodan kare yakala ve zaman damgalı not al.',
    ],
  },
  {
    icon: <Palette size={28} />,
    badge: '3 / 4 • Tema Stüdyosu',
    title: 'Gözüne En Hoş Gelen Temayı Seç',
    description:
      'Sağ üstteki palet ikonundan veya Ctrl+, kısayoluyla Tema Stüdyosunu açıp uygulamayı tamamen kendine göre özelleştir.',
    highlights: [
      '7 hazır tema: Pure Light, Warm Paper, Nord Light, Midnight Dark, Obsidian, Nord Dark, AMOLED.',
      'Vurgu rengi, yazı tipi (Sans/Serif/Mono), sayfa genişliği, yoğunluk ve Özel CSS desteği.',
      'Kendi özel temanı kaydedip JSON olarak paylaşabilirsin.',
    ],
  },
  {
    icon: <Columns2 size={28} />,
    badge: '4 / 4 • Hızlı Çalışma & Kısayollar',
    title: 'Sekmeler, Çift Panel & Komut Paleti',
    description:
      'Birden fazla belgeyi sekmelerde aç, iki belgeyi yan yana karşılaştır (Split View) ve klavyeden hiç elini kaldırma.',
    highlights: [
      'Ctrl + K  →  Komut Paleti (not ara, tema değiştir, dosya içe aktar)',
      'Ctrl + Shift + \\  →  Çift Panel (Split View) aç/kapat',
      'Ctrl + \\  →  Sol menüyü gizle/göster   •   Ctrl + ,  →  Tema Stüdyosu',
    ],
  },
];

const STEPS_EN: TutorialStep[] = [
  {
    icon: <Sparkles size={28} />,
    badge: '1 / 4 • Welcome',
    title: 'Welcome to OmniNote!',
    description:
      'OmniNote is your local-first, all-in-one notebook running directly in your browser with IndexedDB.',
    highlights: [
      'Organize with multiple Workspaces, unlimited nested folders/pages, tags, and favorites.',
      'Everything stays private on your device and works offline as a PWA.',
      'Hover any note in the sidebar and click + to create nested subpages.',
    ],
  },
  {
    icon: <Upload size={28} />,
    badge: '2 / 4 • Universal Import & Editing',
    title: 'PDF, Word, Excel, PowerPoint, Photos & Videos',
    description:
      'Click "Import" in the sidebar or drag & drop any file straight into OmniNote to view and edit it.',
    highlights: [
      'PDF: Rotate/delete pages, add sticky annotations, and export edited PDFs.',
      'Word (.docx) & Excel (.xlsx/.csv): Edit richly, use formulas (=SUM, =B2*C2), and export back.',
      'PowerPoint (.pptx): Edit slides, present fullscreen, and export .pptx.',
      'Photo & Video: Adjust filters, draw on images, capture video frames, and add timestamped notes.',
    ],
  },
  {
    icon: <Palette size={28} />,
    badge: '3 / 4 • Theme Studio',
    title: 'Make It Feel Like Home',
    description:
      'Open Theme Studio from the top-right palette icon or press Ctrl+, to customize every visual detail.',
    highlights: [
      '7 handcrafted themes: Pure Light, Warm Paper, Nord Light, Midnight Dark, Obsidian, Nord Dark, AMOLED.',
      'Custom accent colors, fonts (Sans/Serif/Mono), page width, density, and Custom CSS.',
      'Save and export/import your own themes as JSON.',
    ],
  },
  {
    icon: <Columns2 size={28} />,
    badge: '4 / 4 • Power Shortcuts',
    title: 'Tabs, Split View & Command Palette',
    description:
      'Work with multiple tabs, compare documents side-by-side in Split View, and navigate at keyboard speed.',
    highlights: [
      'Ctrl + K  →  Command Palette (search notes, switch themes, import files)',
      'Ctrl + Shift + \\  →  Toggle Split View',
      'Ctrl + \\  →  Toggle Sidebar   •   Ctrl + ,  →  Theme Studio',
    ],
  },
];

const STEPS_DE: TutorialStep[] = [
  {
    icon: <Sparkles size={28} />,
    badge: '1 / 4 • Willkommen',
    title: 'Willkommen bei OmniNote!',
    description:
      'OmniNote ist dein lokales All-in-One-Notizbuch direkt im Browser (IndexedDB) — schnell, sicher und offline-fähig.',
    highlights: [
      'Organisiere Notizen mit Arbeitsbereichen, verschachtelten Ordnern, Schlagwörtern und Favoriten.',
      'Alle Daten bleiben privat auf deinem Gerät und funktionieren offline als PWA.',
      'Fahre über eine Notiz in der Seitenleiste und klicke auf +, um Unterseiten hinzuzufügen.',
    ],
  },
  {
    icon: <Upload size={28} />,
    badge: '2 / 4 • Universeller Import & Bearbeitung',
    title: 'PDF, Word, Excel, PowerPoint, Fotos & Videos',
    description:
      'Nutze den Import-Button links oder ziehe Dateien per Drag & Drop direkt ins Fenster!',
    highlights: [
      'PDF: Mit Stift & Textmarker zeichnen, Seiten drehen/zusammenführen, durchsuchen & Seitennotiz verknüpfen.',
      'Word (.docx) & Excel (.xlsx/.csv): Direkt bearbeiten, Formeln nutzen (=SUM, =B2*C2) & Diagramme erstellen.',
      'PowerPoint (.pptx): Folien bearbeiten, Vollbild-Präsentation starten & als .pptx exportieren.',
      'Fotos & Videos: Zuschneiden, Filter, Zeichnen, Offline-OCR, Video-Frames erfassen & Zeitstempel-Notizen.',
    ],
  },
  {
    icon: <Palette size={28} />,
    badge: '3 / 4 • Design- & Oberflächen-Studio',
    title: 'Gestalte deine eigene Oberfläche',
    description:
      'Öffne das Studio über das Paletten-Symbol oben rechts oder Strg+, um Designs und Layout anzupassen.',
    highlights: [
      '14 Designs (Pure Light, Warm Paper, Sakura, Matcha, Dracula, Catppuccin, Tokyo Night, AMOLED u.v.m.).',
      'Seitenleiste links/rechts, Breite, Eckenstil, Schriftarten, Tastenkürzel & eigenes CSS.',
      'Sprachwechsel jederzeit zwischen Deutsch (DE), Englisch (EN) und Türkisch (TR).',
    ],
  },
  {
    icon: <Columns2 size={28} />,
    badge: '4 / 4 • Produktivität & Kürzel',
    title: 'Tabs, Geteilte Ansicht & Befehlspalette',
    description:
      'Öffne Dokumente nebeneinander, nutze Kanban, Graph-Ansicht, Flashcards, Pomodoro & verschlüsselte .nbx-Backups.',
    highlights: [
      'Strg + K  →  Befehlspalette   •   Strg + Umschalt + F  →  Volltextsuche',
      'Strg + Umschalt + \\  →  Geteilte Ansicht (Split View)',
      'Strg + ,  →  Design- & Oberflächen-Studio',
    ],
  },
];

export const TutorialModal: React.FC = () => {
  const open = useAppStore((s) => s.tutorialOpen);
  const setOpen = useAppStore((s) => s.setTutorialOpen);
  const lang = useAppStore((s) => s.appearance.language);

  const [stepIdx, setStepIdx] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setStepIdx(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const steps = lang === 'tr' ? STEPS_TR : lang === 'de' ? STEPS_DE : STEPS_EN;
  const step = steps[stepIdx];
  const isLast = stepIdx === steps.length - 1;

  const handleClose = async (forceDismiss = false) => {
    if (forceDismiss || dontShowAgain) {
      await db.settings.put({ key: 'tutorialDismissed', value: true });
    }
    setOpen(false);
    setStepIdx(0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-fade-in"
      onClick={() => void handleClose(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Banner */}
        <div
          className="relative flex items-center justify-between px-6 pt-6 pb-4"
          style={{
            background:
              'linear-gradient(135deg, var(--accent-soft) 0%, transparent 100%)',
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              {step.icon}
            </div>
            <div>
              <div
                className="text-[11px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--accent)' }}
              >
                {step.badge}
              </div>
              <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                {step.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleClose(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-4 space-y-4">
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {step.description}
          </p>

          <ul className="space-y-2.5">
            {step.highlights.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg-primary)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <span
                  className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Check size={10} />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {/* Progress Dots */}
          <div className="flex items-center justify-center gap-1.5 pt-2">
            {steps.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIdx(idx)}
                className="h-2 rounded-full transition-all cursor-pointer"
                style={{
                  width: idx === stepIdx ? '24px' : '8px',
                  backgroundColor: idx === stepIdx ? 'var(--accent)' : 'var(--border)',
                }}
              />
            ))}
          </div>
        </div>

        {/* Footer with "Bir daha gösterme" */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-4"
          style={{
            backgroundColor: 'var(--bg-primary)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--accent)] cursor-pointer"
              />
              {lang === 'tr'
                ? 'Bir daha gösterme'
                : lang === 'de'
                  ? 'Nicht mehr anzeigen'
                  : "Don't show again"}
            </label>

            <button
              type="button"
              onClick={() => void handleClose(true)}
              className="text-xs font-medium underline opacity-75 hover:opacity-100 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              {lang === 'tr'
                ? 'Şimdi kapat & bir daha gösterme'
                : lang === 'de'
                  ? 'Dauerhaft schließen'
                  : 'Dismiss forever'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <ChevronLeft size={14} /> {lang === 'tr' ? 'Geri' : lang === 'de' ? 'Zurück' : 'Back'}
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={() => void handleClose(false)}
                className="inline-flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                {lang === 'tr' ? 'Başlayalım!' : lang === 'de' ? 'Los geht’s!' : "Let's Start!"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                className="inline-flex items-center gap-1 rounded-xl px-4 py-1.5 text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
              >
                {lang === 'tr' ? 'İleri' : lang === 'de' ? 'Weiter' : 'Next'} <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
