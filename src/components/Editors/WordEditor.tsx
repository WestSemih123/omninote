import React, { useEffect, useRef } from 'react';
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';
import {
  Bold,
  Italic,
  Underline,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Download,
  Undo2,
  Redo2,
} from 'lucide-react';
import { db } from '../../db/database';
import type { Note } from '../../types';

interface WordEditorProps {
  note: Note;
}

export const WordEditor: React.FC<WordEditorProps> = ({ note }) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== note.content) {
      editorRef.current.innerHTML = note.content || '<p></p>';
    }
  }, [note.id]);

  const scheduleSave = () => {
    if (!editorRef.current) return;
    const html = editorRef.current.innerHTML;
    const text = editorRef.current.innerText;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      await db.notes.update(note.id, {
        content: html,
        plainText: text,
        updatedAt: Date.now(),
      });
    }, 300);
  };

  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
    scheduleSave();
  };

  const handleExportDocx = async () => {
    const container = editorRef.current;
    if (!container) return;

    const paragraphs: Paragraph[] = [];
    const blocks = Array.from(container.children);

    if (blocks.length === 0) {
      paragraphs.push(new Paragraph({ children: [new TextRun(container.innerText)] }));
    } else {
      for (const el of blocks) {
        const tag = el.tagName.toLowerCase();
        const text = (el as HTMLElement).innerText.trim();
        if (!text) continue;
        if (tag === 'h1') {
          paragraphs.push(new Paragraph({ text, heading: HeadingLevel.HEADING_1 }));
        } else if (tag === 'h2') {
          paragraphs.push(new Paragraph({ text, heading: HeadingLevel.HEADING_2 }));
        } else if (tag === 'h3') {
          paragraphs.push(new Paragraph({ text, heading: HeadingLevel.HEADING_3 }));
        } else if (tag === 'ul' || tag === 'ol') {
          const items = Array.from(el.querySelectorAll('li'));
          for (const li of items) {
            paragraphs.push(
              new Paragraph({
                text: (li as HTMLElement).innerText.trim(),
                bullet: tag === 'ul' ? { level: 0 } : undefined,
              })
            );
          }
        } else {
          paragraphs.push(new Paragraph({ children: [new TextRun(text)] }));
        }
      }
    }

    const doc = new Document({
      sections: [{ properties: {}, children: paragraphs }],
    });
    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title || 'document'}.docx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Word Formatting Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center gap-1">
          {[
            { icon: <Undo2 size={14} />, cmd: 'undo', title: 'Geri Al' },
            { icon: <Redo2 size={14} />, cmd: 'redo', title: 'İleri Al' },
            { icon: <Bold size={14} />, cmd: 'bold', title: 'Kalın' },
            { icon: <Italic size={14} />, cmd: 'italic', title: 'İtalik' },
            { icon: <Underline size={14} />, cmd: 'underline', title: 'Altı Çizili' },
            { icon: <Heading1 size={14} />, cmd: 'formatBlock', val: 'H1', title: 'Başlık 1' },
            { icon: <Heading2 size={14} />, cmd: 'formatBlock', val: 'H2', title: 'Başlık 2' },
            { icon: <List size={14} />, cmd: 'insertUnorderedList', title: 'Madde Listesi' },
            { icon: <ListOrdered size={14} />, cmd: 'insertOrderedList', title: 'Numaralı Liste' },
            { icon: <AlignLeft size={14} />, cmd: 'justifyLeft', title: 'Sola Yasla' },
            { icon: <AlignCenter size={14} />, cmd: 'justifyCenter', title: 'Ortala' },
            { icon: <AlignRight size={14} />, cmd: 'justifyRight', title: 'Sağa Yasla' },
          ].map((btn, idx) => (
            <button
              key={idx}
              type="button"
              title={btn.title}
              onClick={() => exec(btn.cmd, btn.val)}
              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              {btn.icon}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void handleExportDocx()}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
        >
          <Download size={13} /> Word (.docx) İndir
        </button>
      </div>

      {/* Document Page Canvas */}
      <div
        className="flex-1 overflow-y-auto p-6 sm:p-10"
        style={{ backgroundColor: 'var(--bg-tertiary)' }}
      >
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={scheduleSave}
          className="editor-surface mx-auto min-h-[75vh] max-w-[820px] rounded-xl border p-8 sm:p-12 shadow-lg outline-none [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:mb-5 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-6 [&_h2]:mb-3 [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mt-5 [&_h3]:mb-2 [&_p]:mb-3 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-4 [&_li]:mb-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-4 [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2 [&_a]:underline [&_img]:max-w-full"
          style={{
            backgroundColor: 'var(--bg-primary)',
            borderColor: 'var(--border)',
          }}
        />
      </div>
    </div>
  );
};
