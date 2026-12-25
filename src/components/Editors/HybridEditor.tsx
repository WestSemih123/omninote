import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import Underline from '@tiptap/extension-underline';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import ImageExt from '@tiptap/extension-image';
import LinkExt from '@tiptap/extension-link';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';
import katex from 'katex';
import mermaid from 'mermaid';
import TurndownService from 'turndown';
import { marked } from 'marked';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  Table as TableIcon,
  Minus,
  Image as ImageIcon,
  FileCode2,
  Mic,
  MicOff,
  Sigma,
  GitBranch,
  AlertCircle,
  Link2,
  Volume2,
  Square,
  Download,
  PenTool,
  Columns2,
  ChevronRightSquare,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';
import { InlineSketchModal } from '../Modals/InlineSketchModal';
import type { Note } from '../../types';

const lowlight = createLowlight(common);

mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'loose' });

function toHtmlIfPlainText(raw: string): string {
  if (!raw) return '<p></p>';
  if (raw.trim().startsWith('<')) return raw;
  return raw
    .split('\n')
    .map((line) => `<p>${line.replace(/</g, '&lt;').replace(/>/g, '&gt;') || '<br>'}</p>`)
    .join('');
}

interface SlashCommandItem {
  id: string;
  label: string;
  hint: string;
  run: () => void;
}

interface HybridEditorProps {
  note: Note;
  onHeadingsChange?: (headings: { id: string; level: number; text: string }[]) => void;
  onStatsChange?: (stats: { words: number; chars: number }) => void;
}

export const HybridEditor: React.FC<HybridEditorProps> = ({
  note,
  onHeadingsChange,
  onStatsChange,
}) => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);

  const [rawMarkdownMode, setRawMarkdownMode] = useState(false);
  const [markdownText, setMarkdownText] = useState('');
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const [slashIdx, setSlashIdx] = useState(0);

  const [wikiOpen, setWikiOpen] = useState(false);
  const [wikiQuery, setWikiQuery] = useState('');

  const [dictating, setDictating] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [sketchModalOpen, setSketchModalOpen] = useState(false);
  const [bubblePos, setBubblePos] = useState<{ top: number; left: number } | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  const workspaceNotes =
    useLiveQuery(
      () =>
        db.notes
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .filter((n) => !n.deletedAt && n.id !== note.id)
          .toArray(),
      [activeWorkspaceId, note.id]
    ) ?? [];

  const turndown = useMemo(() => {
    const td = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });
    td.addRule('taskListItem', {
      filter: (node) =>
        node.nodeName === 'LI' &&
        (node.getAttribute('data-type') === 'taskItem' || node.hasAttribute('data-checked')),
      replacement: (content, node) => {
        const el = node as HTMLElement;
        const checked = el.getAttribute('data-checked') === 'true';
        const clean = content.trim().replace(/\n+/g, '\n  ');
        return `- [${checked ? 'x' : ' '}] ${clean}\n`;
      },
    });
    return td;
  }, []);

  const markdownToTiptapHtml = (md: string): string => {
    const rawHtml = String(marked.parse(md));
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');
    const lists = Array.from(doc.querySelectorAll('ul'));
    for (const ul of lists) {
      const items = Array.from(ul.children).filter((c) => c.tagName === 'LI');
      const hasTask = items.some((li) => li.querySelector('input[type="checkbox"]'));
      if (hasTask) {
        ul.setAttribute('data-type', 'taskList');
        for (const li of items) {
          const cb = li.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
          if (cb) {
            const checked = cb.checked || cb.hasAttribute('checked');
            cb.remove();
            li.setAttribute('data-type', 'taskItem');
            li.setAttribute('data-checked', checked ? 'true' : 'false');
          }
        }
      }
    }
    return doc.body.innerHTML;
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
      }),
      CodeBlockLowlight.configure({ lowlight }),
      Placeholder.configure({
        placeholder:
          "Yazmaya başla... '/' ile blok menüsü, '[[' ile not bağlantısı, '# ' veya '**kalın**' ile Markdown kullanabilirsin.",
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Underline,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyle,
      Color,
      ImageExt.configure({ allowBase64: true }),
      LinkExt.configure({ openOnClick: false }),
    ],
    content: toHtmlIfPlainText(note.content),
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      const text = ed.getText();

      // Update stats
      const words = text.trim() ? text.trim().split(/\s+/).length : 0;
      onStatsChange?.({ words, chars: text.length });

      // Extract headings for TOC
      const headings: { id: string; level: number; text: string }[] = [];
      ed.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading') {
          headings.push({
            id: `h-${pos}`,
            level: node.attrs.level as number,
            text: node.textContent,
          });
        }
      });
      onHeadingsChange?.(headings);

      // Detect "/" slash trigger or "[[" wiki-link trigger
      const { from } = ed.state.selection;
      const textBefore = ed.state.doc.textBetween(Math.max(0, from - 30), from, '\n');

      const slashMatch = textBefore.match(/(?:^|\s)\/([^\s/]*)$/);
      if (slashMatch) {
        setSlashOpen(true);
        setSlashQuery(slashMatch[1]);
        setSlashIdx(0);
        setWikiOpen(false);
      } else {
        setSlashOpen(false);
      }

      const wikiMatch = textBefore.match(/\[\[([^\]]*)$/);
      if (wikiMatch) {
        setWikiOpen(true);
        setWikiQuery(wikiMatch[1]);
        setSlashOpen(false);
      } else {
        setWikiOpen(false);
      }

      // Debounced IndexedDB save
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        await db.notes.update(note.id, {
          content: html,
          plainText: text,
          updatedAt: Date.now(),
        });
      }, 280);
    },
  });

  // Sync editor when switching noteId
  useEffect(() => {
    if (!editor) return;
    const html = toHtmlIfPlainText(note.content);
    if (editor.getHTML() !== html) {
      editor.commands.setContent(html, { emitUpdate: false });
    }
    setRawMarkdownMode(false);
    const text = editor.getText();
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    onStatsChange?.({ words, chars: text.length });

    const headings: { id: string; level: number; text: string }[] = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        headings.push({
          id: `h-${pos}`,
          level: node.attrs.level as number,
          text: node.textContent,
        });
      }
    });
    onHeadingsChange?.(headings);
  }, [note.id, editor]);

  const deleteTriggerText = (pattern: RegExp) => {
    if (!editor) return;
    const { from } = editor.state.selection;
    const before = editor.state.doc.textBetween(Math.max(0, from - 30), from, '\n');
    const match = before.match(pattern);
    if (match) {
      const len = match[0].trimStart().length;
      editor
        .chain()
        .focus()
        .deleteRange({ from: from - len, to: from })
        .run();
    }
  };

  const insertLatex = () => {
    if (!editor) return;
    const formula = window.prompt('LaTeX formülü gir (ör: E = mc^2 veya \\frac{a}{b}):', 'E = mc^2');
    if (!formula) return;
    try {
      const rendered = katex.renderToString(formula, { throwOnError: false, displayMode: true });
      editor
        .chain()
        .focus()
        .insertContent(`<div class="omninote-math">${rendered}</div><p></p>`)
        .run();
    } catch {
      editor.chain().focus().insertContent(`<code>${formula}</code>`).run();
    }
  };

  const insertMermaid = async () => {
    if (!editor) return;
    const code = window.prompt(
      'Mermaid diyagram kodu gir:',
      'graph LR\n  A[Fikir] --> B[Plan]\n  B --> C[Uygulama]'
    );
    if (!code) return;
    try {
      const id = `mmd-${Date.now()}`;
      const { svg } = await mermaid.render(id, code);
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      editor.chain().focus().setImage({ src: dataUrl, alt: 'Mermaid Diagram' }).run();
    } catch {
      editor
        .chain()
        .focus()
        .insertContent(`<pre><code class="language-mermaid">${code}</code></pre>`)
        .run();
    }
  };

  const insertCallout = () => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent(
        `<blockquote><p><strong>💡 Bilgi / İpucu:</strong> Önemli notunu buraya yazabilirsin.</p></blockquote><p></p>`
      )
      .run();
  };

  const insertToggleBlock = () => {
    if (!editor) return;
    const title = window.prompt('Açılır-kapanır başlık (Toggle):', 'Detayları Göster');
    if (!title) return;
    editor
      .chain()
      .focus()
      .insertContent(
        `<blockquote><p><strong>▸ ${title}</strong></p><p>Gizli detay içeriğini buraya yazabilirsin...</p></blockquote><p></p>`
      )
      .run();
  };

  const insertColumnsBlock = (cols: 2 | 3) => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertTable({ rows: 1, cols, withHeaderRow: false })
      .run();
  };

  const moveCurrentBlock = (dir: -1 | 1) => {
    if (!editor) return;
    const { state } = editor;
    const { $from } = state.selection;
    if ($from.depth < 1) return;
    const idx = $from.index(0);
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= state.doc.childCount) return;

    const curNode = state.doc.child(idx);
    const targetNode = state.doc.child(targetIdx);
    const curPos = $from.before(1);

    const tr = state.tr;
    if (dir === -1) {
      const targetPos = curPos - targetNode.nodeSize;
      tr.delete(curPos, curPos + curNode.nodeSize);
      tr.insert(targetPos, curNode);
    } else {
      const targetEnd = curPos + curNode.nodeSize + targetNode.nodeSize;
      tr.insert(targetEnd, curNode);
      tr.delete(curPos, curPos + curNode.nodeSize);
    }
    editor.view.dispatch(tr);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editor.chain().focus().setImage({ src: reader.result, alt: file.name }).run();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Speech-to-Text Dictation (Web Speech API)
  const toggleDictation = () => {
    if (dictating) {
      speechRecRef.current?.stop();
      setDictating(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      window.alert('Bu tarayıcı sesli dikte (Web Speech API) desteklemiyor. Chrome veya Edge kullanabilirsin.');
      return;
    }

    const rec = new SpeechRec() as {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.lang = 'tr-TR';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      if (last?.isFinal && editor) {
        editor.chain().focus().insertContent(`${last[0].transcript} `).run();
      }
    };
    rec.onend = () => setDictating(false);
    rec.start();
    speechRecRef.current = rec;
    setDictating(true);
  };

  // Voice Note Audio Recorder
  const toggleAudioRecord = async () => {
    if (recordingAudio && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setRecordingAudio(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setAudioDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      mediaRecRef.current = mr;
      setRecordingAudio(true);
    } catch {
      window.alert('Mikrofon erişimi verilmedi.');
    }
  };

  const toggleMarkdownMode = () => {
    if (!editor) return;
    if (!rawMarkdownMode) {
      setMarkdownText(turndown.turndown(editor.getHTML()));
      setRawMarkdownMode(true);
    } else {
      const html = markdownToTiptapHtml(markdownText);
      editor.commands.setContent(html, { emitUpdate: false });
      void db.notes.update(note.id, {
        content: html,
        plainText: editor.getText(),
        updatedAt: Date.now(),
      });
      setSlashOpen(false);
      setWikiOpen(false);
      setRawMarkdownMode(false);
    }
  };

  const exportNoteAs = (format: 'md' | 'html' | 'print') => {
    if (!editor) return;
    if (format === 'print') {
      window.print();
      return;
    }
    const contentStr =
      format === 'md'
        ? `# ${note.title}\n\n${turndown.turndown(editor.getHTML())}`
        : `<!doctype html><html><head><meta charset="utf-8"><title>${note.title}</title></head><body style="max-width:800px;margin:40px auto;font-family:Inter,sans-serif;line-height:1.7;"><h1>${note.title}</h1>${editor.getHTML()}</body></html>`;
    const blob = new Blob([contentStr], {
      type: format === 'md' ? 'text/markdown' : 'text/html',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'not'}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const slashCommands: SlashCommandItem[] = useMemo(() => {
    if (!editor) return [];
    const all: SlashCommandItem[] = [
      {
        id: 'h1',
        label: 'Başlık 1',
        hint: '# Büyük başlık',
        run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
      },
      {
        id: 'h2',
        label: 'Başlık 2',
        hint: '## Alt başlık',
        run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        id: 'h3',
        label: 'Başlık 3',
        hint: '### Küçük başlık',
        run: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      },
      {
        id: 'todo',
        label: 'Yapılacaklar Listesi',
        hint: '[] Görev kutucuğu',
        run: () => editor.chain().focus().toggleTaskList().run(),
      },
      {
        id: 'bullet',
        label: 'Madde İşaretli Liste',
        hint: '- Liste',
        run: () => editor.chain().focus().toggleBulletList().run(),
      },
      {
        id: 'ordered',
        label: 'Numaralı Liste',
        hint: '1. Liste',
        run: () => editor.chain().focus().toggleOrderedList().run(),
      },
      {
        id: 'table',
        label: 'Tablo Ekle (3×3)',
        hint: 'Düzenlenebilir tablo',
        run: () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      },
      {
        id: 'code',
        label: 'Kod Bloğu',
        hint: '``` Syntax highlighting',
        run: () => editor.chain().focus().toggleCodeBlock().run(),
      },
      {
        id: 'quote',
        label: 'Alıntı / Callout',
        hint: '> Vurgulu kutu',
        run: insertCallout,
      },
      {
        id: 'toggle',
        label: 'Açılır Başlık (Toggle)',
        hint: '▸ Notion tarzı blok',
        run: insertToggleBlock,
      },
      {
        id: 'columns2',
        label: '2 Sütunlu Düzen',
        hint: 'Yan yana 2 sütun',
        run: () => insertColumnsBlock(2),
      },
      {
        id: 'columns3',
        label: '3 Sütunlu Düzen',
        hint: 'Yan yana 3 sütun',
        run: () => insertColumnsBlock(3),
      },
      {
        id: 'cizim',
        label: 'Mini Çizim / İmza Bloğu',
        hint: '/çizim',
        run: () => setSketchModalOpen(true),
      },
      {
        id: 'latex',
        label: 'LaTeX Matematik Formülü',
        hint: 'KaTeX denklem',
        run: insertLatex,
      },
      {
        id: 'mermaid',
        label: 'Mermaid Diyagramı',
        hint: 'Akış şeması / grafik',
        run: () => void insertMermaid(),
      },
      {
        id: 'hr',
        label: 'Ayırıcı Çizgi (Slayt Bölücü)',
        hint: '---',
        run: () => editor.chain().focus().setHorizontalRule().run(),
      },
      {
        id: 'img',
        label: 'Görsel Ekle',
        hint: 'Bilgisayardan yükle',
        run: () => imgInputRef.current?.click(),
      },
    ];
    const q = slashQuery.trim().toLowerCase();
    return q ? all.filter((c) => c.label.toLowerCase().includes(q) || c.id.includes(q)) : all;
  }, [editor, slashQuery]);

  const filteredWikiNotes = useMemo(() => {
    const q = wikiQuery.trim().toLowerCase();
    return workspaceNotes
      .filter((n) => !q || n.title.toLowerCase().includes(q))
      .slice(0, 7);
  }, [workspaceNotes, wikiQuery]);

  const handleEditorKeyDown = (e: React.KeyboardEvent) => {
    if (slashOpen && slashCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIdx((i) => (i + 1) % slashCommands.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIdx((i) => (i - 1 + slashCommands.length) % slashCommands.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        deleteTriggerText(/(?:^|\s)\/([^\s/]*)$/);
        slashCommands[slashIdx]?.run();
        setSlashOpen(false);
      } else if (e.key === 'Escape') {
        setSlashOpen(false);
      }
    }
  };

  if (!editor) return null;

  return (
    <div className="relative flex flex-col" onKeyDown={handleEditorKeyDown}>
      {/* Sticky Hybrid Toolbar */}
      <div
        className="sticky top-0 z-10 mb-5 flex flex-wrap items-center justify-between gap-1 rounded-xl border px-2 py-1.5 backdrop-blur-md"
        style={{
          backgroundColor: 'var(--bg-secondary)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex flex-wrap items-center gap-0.5">
          {[
            { icon: <Bold size={14} />, active: editor.isActive('bold'), onClick: () => editor.chain().focus().toggleBold().run(), title: 'Kalın' },
            { icon: <Italic size={14} />, active: editor.isActive('italic'), onClick: () => editor.chain().focus().toggleItalic().run(), title: 'İtalik' },
            { icon: <UnderlineIcon size={14} />, active: editor.isActive('underline'), onClick: () => editor.chain().focus().toggleUnderline().run(), title: 'Altı Çizili' },
            { icon: <Strikethrough size={14} />, active: editor.isActive('strike'), onClick: () => editor.chain().focus().toggleStrike().run(), title: 'Üstü Çizili' },
            { icon: <Highlighter size={14} />, active: editor.isActive('highlight'), onClick: () => editor.chain().focus().toggleHighlight().run(), title: 'Vurgula' },
            { icon: <Heading1 size={14} />, active: editor.isActive('heading', { level: 1 }), onClick: () => editor.chain().focus().toggleHeading({ level: 1 }).run(), title: 'Başlık 1' },
            { icon: <Heading2 size={14} />, active: editor.isActive('heading', { level: 2 }), onClick: () => editor.chain().focus().toggleHeading({ level: 2 }).run(), title: 'Başlık 2' },
            { icon: <Heading3 size={14} />, active: editor.isActive('heading', { level: 3 }), onClick: () => editor.chain().focus().toggleHeading({ level: 3 }).run(), title: 'Başlık 3' },
            { icon: <List size={14} />, active: editor.isActive('bulletList'), onClick: () => editor.chain().focus().toggleBulletList().run(), title: 'Madde Listesi' },
            { icon: <ListOrdered size={14} />, active: editor.isActive('orderedList'), onClick: () => editor.chain().focus().toggleOrderedList().run(), title: 'Numaralı Liste' },
            { icon: <CheckSquare size={14} />, active: editor.isActive('taskList'), onClick: () => editor.chain().focus().toggleTaskList().run(), title: 'Görev Listesi' },
            { icon: <Quote size={14} />, active: editor.isActive('blockquote'), onClick: () => editor.chain().focus().toggleBlockquote().run(), title: 'Alıntı' },
            { icon: <AlertCircle size={14} />, active: false, onClick: insertCallout, title: 'Callout Kutusu' },
            { icon: <ChevronRightSquare size={14} />, active: false, onClick: insertToggleBlock, title: 'Toggle Bloğu' },
            { icon: <Columns2 size={14} />, active: false, onClick: () => insertColumnsBlock(2), title: '2 Sütun Ekle' },
            { icon: <PenTool size={14} />, active: false, onClick: () => setSketchModalOpen(true), title: 'Mini Çizim Ekle (/çizim)' },
            { icon: <ArrowUp size={13} />, active: false, onClick: () => moveCurrentBlock(-1), title: 'Bloğu Yukarı Taşı' },
            { icon: <ArrowDown size={13} />, active: false, onClick: () => moveCurrentBlock(1), title: 'Bloğu Aşağı Taşı' },
            { icon: <Code size={14} />, active: editor.isActive('codeBlock'), onClick: () => editor.chain().focus().toggleCodeBlock().run(), title: 'Kod Bloğu' },
            { icon: <TableIcon size={14} />, active: editor.isActive('table'), onClick: () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), title: 'Tablo Ekle' },
            { icon: <Sigma size={14} />, active: false, onClick: insertLatex, title: 'LaTeX Formül' },
            { icon: <GitBranch size={14} />, active: false, onClick: () => void insertMermaid(), title: 'Mermaid Diyagram' },
            { icon: <ImageIcon size={14} />, active: false, onClick: () => imgInputRef.current?.click(), title: 'Görsel Ekle' },
            { icon: <Minus size={14} />, active: false, onClick: () => editor.chain().focus().setHorizontalRule().run(), title: 'Ayırıcı Çizgi' },
          ].map((btn, i) => (
            <button
              key={i}
              type="button"
              title={btn.title}
              onClick={btn.onClick}
              className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer"
              style={{
                backgroundColor: btn.active ? 'var(--accent-soft)' : 'transparent',
                color: btn.active ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {btn.icon}
            </button>
          ))}

          <input
            ref={imgInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleImageUpload}
          />
        </div>

        {/* Right Controls: Dictation, Audio Record, Raw Markdown, Export */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleDictation}
            title="Konuşarak Yaz (Speech-to-Text)"
            className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: dictating ? 'var(--danger)' : 'transparent',
              color: dictating ? '#fff' : 'var(--text-secondary)',
            }}
          >
            {dictating ? <MicOff size={13} /> : <Mic size={13} />}
            <span className="hidden xl:inline">{dictating ? 'Dinliyor...' : 'Dikte'}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleAudioRecord()}
            title="Sesli Not Kaydet"
            className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: recordingAudio ? 'var(--danger)' : 'transparent',
              color: recordingAudio ? '#fff' : 'var(--text-secondary)',
            }}
          >
            {recordingAudio ? <Square size={12} /> : <Volume2 size={13} />}
            <span className="hidden xl:inline">{recordingAudio ? 'Durdur' : 'Ses'}</span>
          </button>

          <button
            type="button"
            onClick={toggleMarkdownMode}
            title="Ham Markdown Modu"
            className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold cursor-pointer"
            style={{
              backgroundColor: rawMarkdownMode ? 'var(--accent-soft)' : 'transparent',
              color: rawMarkdownMode ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <FileCode2 size={13} /> MD
          </button>

          <button
            type="button"
            onClick={() => exportNoteAs('md')}
            title="Markdown (.md) İndir"
            className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] hover:bg-[var(--bg-hover)] cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Download size={13} />
          </button>
        </div>
      </div>

      {/* Recorded Audio Player if any */}
      {audioDataUrl && (
        <div
          className="mb-4 flex items-center gap-3 rounded-xl border p-3"
          style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
        >
          <Volume2 size={16} style={{ color: 'var(--accent)' }} />
          <audio controls src={audioDataUrl} className="h-8 flex-1" />
        </div>
      )}

      {/* Slash Command Floating Menu */}
      {slashOpen && slashCommands.length > 0 && (
        <div
          className="sticky top-12 z-20 mb-3 max-h-60 max-w-xs overflow-y-auto rounded-xl border p-1.5 text-xs shadow-2xl animate-scale-in"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            / Blok Ekle
          </div>
          {slashCommands.map((cmd, idx) => (
            <button
              key={cmd.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                deleteTriggerText(/(?:^|\s)\/([^\s/]*)$/);
                cmd.run();
                setSlashOpen(false);
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left cursor-pointer"
              style={{
                backgroundColor: idx === slashIdx ? 'var(--bg-active)' : 'transparent',
                color: 'var(--text-primary)',
              }}
            >
              <span className="font-medium">{cmd.label}</span>
              <span className="text-[10px] opacity-55">{cmd.hint}</span>
            </button>
          ))}
        </div>
      )}

      {/* [[Wiki-Link]] Popup */}
      {wikiOpen && (
        <div
          className="mb-3 max-w-xs rounded-xl border p-1.5 text-xs shadow-2xl animate-scale-in"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow)',
          }}
        >
          <div className="flex items-center gap-1 px-2 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
            <Link2 size={11} /> Not Bağla ([[Backlink]])
          </div>
          {filteredWikiNotes.length === 0 ? (
            <div className="px-2.5 py-2 text-[11px] opacity-60">Eşleşen not yok</div>
          ) : (
            filteredWikiNotes.map((target) => (
              <button
                key={target.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  deleteTriggerText(/\[\[([^\]]*)$/);
                  editor
                    .chain()
                    .focus()
                    .insertContent(`[[${target.title || 'İsimsiz Not'}]] `)
                    .run();
                  setWikiOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-hover)] cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                <span>{target.icon || '📄'}</span>
                <span className="truncate font-medium">{target.title || 'İsimsiz Not'}</span>
              </button>
            ))
          )}
        </div>
      )}

      {/* Editor Body or Raw Markdown */}
      {rawMarkdownMode ? (
        <textarea
          value={markdownText}
          onChange={(e) => {
            setMarkdownText(e.target.value);
            const html = markdownToTiptapHtml(e.target.value);
            void db.notes.update(note.id, {
              content: html,
              plainText: e.target.value,
              updatedAt: Date.now(),
            });
          }}
          rows={22}
          className="w-full rounded-xl border p-4 font-mono text-sm leading-relaxed outline-none"
          style={{
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border)',
            color: 'var(--text-primary)',
          }}
        />
      ) : (
        <div
          className="omninote-prose editor-surface min-h-[420px]"
          onMouseUp={() => {
            const sel = window.getSelection();
            if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
              const rect = sel.getRangeAt(0).getBoundingClientRect();
              setBubblePos({
                top: Math.max(12, rect.top - 46),
                left: Math.min(window.innerWidth - 260, Math.max(16, rect.left)),
              });
            } else {
              setBubblePos(null);
            }
          }}
          onKeyUp={() => setBubblePos(null)}
          onClick={(e) => {
            // Allow clicking [[Note Title]] text to navigate
            const sel = window.getSelection()?.toString();
            if (!sel && e.ctrlKey) {
              const txt = (e.target as HTMLElement).innerText || '';
              const m = txt.match(/\[\[([^\]]+)\]\]/);
              if (m) {
                const found = workspaceNotes.find(
                  (n) => n.title.toLowerCase() === m[1].toLowerCase()
                );
                if (found) openNote(found.id);
              }
            }
          }}
        >
          <EditorContent editor={editor} />
        </div>
      )}

      {/* Notion-style Floating Bubble Toolbar on Text Selection */}
      {bubblePos && !rawMarkdownMode && (
        <div
          style={{
            position: 'fixed',
            top: bubblePos.top,
            left: bubblePos.left,
            backgroundColor: 'var(--bg-secondary)',
            borderColor: 'var(--border)',
            boxShadow: 'var(--shadow)',
          }}
          className="z-40 flex items-center gap-0.5 rounded-xl border px-1.5 py-1 animate-scale-in"
          onMouseDown={(e) => e.preventDefault()}
        >
          {[
            { icon: <Bold size={13} />, active: editor.isActive('bold'), run: () => editor.chain().focus().toggleBold().run() },
            { icon: <Italic size={13} />, active: editor.isActive('italic'), run: () => editor.chain().focus().toggleItalic().run() },
            { icon: <UnderlineIcon size={13} />, active: editor.isActive('underline'), run: () => editor.chain().focus().toggleUnderline().run() },
            { icon: <Strikethrough size={13} />, active: editor.isActive('strike'), run: () => editor.chain().focus().toggleStrike().run() },
            { icon: <Highlighter size={13} />, active: editor.isActive('highlight'), run: () => editor.chain().focus().toggleHighlight().run() },
            { icon: <Code size={13} />, active: editor.isActive('code'), run: () => editor.chain().focus().toggleCode().run() },
          ].map((b, i) => (
            <button
              key={i}
              type="button"
              onClick={b.run}
              className="flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
              style={{
                backgroundColor: b.active ? 'var(--accent-soft)' : 'transparent',
                color: b.active ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              {b.icon}
            </button>
          ))}
        </div>
      )}

      {sketchModalOpen && (
        <InlineSketchModal
          onInsert={(dataUrl) => editor.chain().focus().setImage({ src: dataUrl, alt: 'Çizim' }).run()}
          onClose={() => setSketchModalOpen(false)}
        />
      )}
    </div>
  );
};
