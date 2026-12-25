import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ShieldCheck,
  Download,
  Upload,
  FolderSync,
  FileArchive,
  FileJson,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import {
  exportEncryptedNbx,
  exportPlainJson,
  exportWorkspaceMarkdownZip,
  importEncryptedNbx,
  syncWorkspaceToLocalFolder,
} from '../../utils/crypto';

export const SecurityBackupModal: React.FC = () => {
  const open = useAppStore((s) => s.backupModalOpen);
  const setOpen = useAppStore((s) => s.setBackupModalOpen);
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const updateAppearance = useAppStore((s) => s.updateAppearance);

  const [exportPass, setExportPass] = useState('');
  const [importPass, setImportPass] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const nbxInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const handleEncryptedExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (exportPass.length < 4) {
      setMsg({ kind: 'err', text: 'Lütfen en az 4 karakterli güçlü bir şifre belirle.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await exportEncryptedNbx(exportPass);
      await updateAppearance({ lastBackupAt: Date.now() });
      setExportPass('');
      setMsg({ kind: 'ok', text: 'Şifreli .nbx yedek dosyası (AES-256-GCM) indirildi!' });
    } catch (err) {
      setMsg({ kind: 'err', text: String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleEncryptedImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!importPass) {
      setMsg({ kind: 'err', text: 'Önce yedek dosyasının şifresini gir.' });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await importEncryptedNbx(file, importPass, importMode);
      setImportPass('');
      setMsg({
        kind: 'ok',
        text: `Başarıyla geri yüklendi: ${res.workspaces} çalışma alanı, ${res.notes} not/belge.`,
      });
    } catch {
      setMsg({ kind: 'err', text: 'Şifre hatalı veya dosya bozuk!' });
    } finally {
      setBusy(false);
    }
  };

  const handleFolderSync = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const count = await syncWorkspaceToLocalFolder(activeWorkspaceId);
      setMsg({ kind: 'ok', text: `${count} not seçtiğin yerel klasöre .md olarak senkronize edildi!` });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs animate-fade-in"
      onClick={() => setOpen(false)}
    >
      <div
        className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-6 space-y-5 animate-scale-in"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
          boxShadow: 'var(--shadow)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={20} style={{ color: 'var(--accent)' }} />
            <h2 className="text-base font-bold">Şifreli Taşınabilirlik & Yedekleme</h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {msg && (
          <div
            className="flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium"
            style={{
              backgroundColor: msg.kind === 'ok' ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)',
              borderColor: msg.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
              color: msg.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
            }}
          >
            {msg.kind === 'ok' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
            <span>{msg.text}</span>
          </div>
        )}

        {/* Encrypted .nbx Export */}
        <form
          onSubmit={handleEncryptedExport}
          className="rounded-2xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
        >
          <div className="text-sm font-bold">1. Şifreli Dışa Aktar (.nbx — AES-256-GCM)</div>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Tüm çalışma alanların, notların, PDF/Office belgelerin, fotoğraf ve videoların belirlediğin şifre ile uçtan uca şifrelenip tek bir <code>.nbx</code> dosyasına paketlenir.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={exportPass}
              onChange={(e) => setExportPass(e.target.value)}
              placeholder="Yedek şifresi belirle..."
              className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              <Download size={14} /> Şifreli İndir (.nbx)
            </button>
          </div>
        </form>

        {/* Encrypted .nbx Import */}
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
        >
          <div className="text-sm font-bold">2. Şifreli Yedekten Geri Yükle (.nbx)</div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={importPass}
              onChange={(e) => setImportPass(e.target.value)}
              placeholder="Yedek dosyasının şifresi..."
              className="flex-1 min-w-44 rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
            />
            <select
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}
              className="rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
            >
              <option value="merge">Mevcutlarla Birleştir</option>
              <option value="replace">Üzerine Yaz (Sıfırla)</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => nbxInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              <Upload size={14} /> .nbx Seç & Yükle
            </button>
            <input
              ref={nbxInputRef}
              type="file"
              accept=".nbx"
              className="hidden"
              onChange={handleEncryptedImport}
            />
          </div>
        </div>

        {/* Standard Exports & Local Folder Sync */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void exportWorkspaceMarkdownZip(activeWorkspaceId)}
            className="flex flex-col items-center gap-2 rounded-2xl border p-4 text-center hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
          >
            <FileArchive size={20} style={{ color: 'var(--accent)' }} />
            <div className="text-xs font-bold">Markdown (.zip)</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Obsidian / Notion uyumlu
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void exportPlainJson(activeWorkspaceId)}
            className="flex flex-col items-center gap-2 rounded-2xl border p-4 text-center hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
          >
            <FileJson size={20} style={{ color: 'var(--accent)' }} />
            <div className="text-xs font-bold">JSON Yedek</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Şifresiz tam veri
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleFolderSync()}
            className="flex flex-col items-center gap-2 rounded-2xl border p-4 text-center hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ backgroundColor: 'var(--bg-primary)', borderColor: 'var(--border)' }}
          >
            <FolderSync size={20} style={{ color: 'var(--success)' }} />
            <div className="text-xs font-bold">Yerel Klasöre Yaz</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Chrome/Edge klasör senkronu
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};
