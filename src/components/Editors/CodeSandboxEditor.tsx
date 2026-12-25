import React, { useEffect, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { db } from '../../db/database';
import type { CodeSandboxData, Note } from '../../types';

const DEFAULT_SANDBOX: CodeSandboxData = {
  mode: 'web',
  html: `<div class="card">\n  <h2>OmniNote Canlı Kod 🚀</h2>\n  <p>HTML, CSS ve JavaScript kodlarını anlık çalıştır!</p>\n  <button id="btn">Tıkla: <span id="count">0</span></button>\n</div>`,
  css: `body { font-family: Inter, sans-serif; background: #0f172a; color: #f8fafc; display: grid; place-items: center; min-height: 90vh; margin: 0; }\n.card { background: #1e293b; padding: 2rem; border-radius: 16px; text-align: center; box-shadow: 0 12px 30px rgba(0,0,0,0.4); }\nbutton { background: #6366f1; color: white; border: none; padding: 10px 20px; border-radius: 10px; font-weight: 600; cursor: pointer; }`,
  js: `let c = 0;\ndocument.getElementById('btn').addEventListener('click', () => {\n  c++;\n  document.getElementById('count').textContent = c;\n  console.log('Sayaç:', c);\n});`,
};

function parseSandbox(raw: string): CodeSandboxData {
  try {
    const p = JSON.parse(raw) as Partial<CodeSandboxData>;
    if (p && (p.html !== undefined || p.js !== undefined)) {
      return { ...DEFAULT_SANDBOX, ...p };
    }
  } catch {
    // fallback
  }
  return { ...DEFAULT_SANDBOX };
}

interface CodeSandboxEditorProps {
  note: Note;
}

export const CodeSandboxEditor: React.FC<CodeSandboxEditorProps> = ({ note }) => {
  const [data, setData] = useState<CodeSandboxData>(() => parseSandbox(note.content));
  const [activeFile, setActiveFile] = useState<'html' | 'css' | 'js'>('html');
  const [runKey, setRunKey] = useState(0);

  useEffect(() => {
    setData(parseSandbox(note.content));
  }, [note.id]);

  const update = async (patch: Partial<CodeSandboxData>) => {
    const next = { ...data, ...patch };
    setData(next);
    await db.notes.update(note.id, {
      content: JSON.stringify(next),
      plainText: `${note.title} ${next.html} ${next.js}`,
      updatedAt: Date.now(),
    });
  };

  const srcDoc = `<!doctype html>
<html>
<head><style>${data.css}</style></head>
<body>
${data.html}
<div id="__console" style="position:fixed;bottom:0;left:0;right:0;max-height:90px;overflow:auto;background:rgba(0,0,0,0.8);color:#34d399;font:11px monospace;padding:6px 10px;display:none;"></div>
<script>
const __c = document.getElementById('__console');
const __log = (...args) => {
  __c.style.display = 'block';
  const line = document.createElement('div');
  line.textContent = '> ' + args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
  __c.appendChild(line);
};
console.log = __log;
console.error = (...args) => __log('ERROR:', ...args);
try {
${data.js}
} catch (err) {
  console.error(err.message);
}
</script>
</body>
</html>`;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div
        className="flex items-center justify-between border-b px-4 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-1">
          {(['html', 'css', 'js'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveFile(tab)}
              className="rounded-lg px-3 py-1 font-mono font-semibold uppercase cursor-pointer"
              style={{
                backgroundColor: activeFile === tab ? 'var(--accent-soft)' : 'transparent',
                color: activeFile === tab ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void update(DEFAULT_SANDBOX)}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <RotateCcw size={13} /> Sıfırla
          </button>
          <button
            type="button"
            onClick={() => setRunKey((k) => k + 1)}
            className="inline-flex items-center gap-1 rounded-lg px-3 py-1 font-semibold cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            <Play size={13} /> Çalıştır
          </button>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
        <textarea
          value={data[activeFile]}
          onChange={(e) => void update({ [activeFile]: e.target.value })}
          spellCheck={false}
          className="h-1/2 lg:h-full lg:w-1/2 resize-none border-b lg:border-b-0 lg:border-r p-4 font-mono text-xs leading-relaxed outline-none"
          style={{
            backgroundColor: 'var(--bg-primary)',
            borderColor: 'var(--border)',
            color: 'var(--text-primary)',
          }}
        />
        <iframe
          key={runKey}
          title="OmniNote Live Code Preview"
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="h-1/2 lg:h-full lg:w-1/2 bg-white"
        />
      </div>
    </div>
  );
};
