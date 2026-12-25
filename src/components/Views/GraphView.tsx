import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Network, Search } from 'lucide-react';
import { db } from '../../db/database';
import { useAppStore } from '../../store/useAppStore';

export const GraphView: React.FC = () => {
  const activeWorkspaceId = useAppStore((s) => s.activeWorkspaceId);
  const openNote = useAppStore((s) => s.openNote);
  const setMainView = useAppStore((s) => s.setMainView);
  const [filter, setFilter] = useState('');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const notes =
    useLiveQuery(
      () =>
        db.notes
          .where('workspaceId')
          .equals(activeWorkspaceId)
          .filter((n) => !n.deletedAt)
          .toArray(),
      [activeWorkspaceId]
    ) ?? [];

  const { nodes, edges } = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const filtered = notes.filter(
      (n) =>
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
    );

    const cx = 460;
    const cy = 280;
    const radius = Math.min(220, Math.max(90, filtered.length * 18));

    const nodeList = filtered.map((n, i) => {
      const angle = (i / Math.max(1, filtered.length)) * Math.PI * 2;
      return {
        id: n.id,
        title: n.title || 'İsimsiz',
        icon: n.icon || '📄',
        tags: n.tags,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
      };
    });

    const byTitle = new Map(nodeList.map((n) => [n.title.toLowerCase(), n]));
    const byId = new Map(nodeList.map((n) => [n.id, n]));
    const edgeList: { from: string; to: string; kind: 'link' | 'parent' | 'tag' }[] = [];

    for (const n of filtered) {
      // Parent-child edge
      if (n.parentId && byId.has(n.parentId)) {
        edgeList.push({ from: n.parentId, to: n.id, kind: 'parent' });
      }
      // [[Wiki-link]] edges
      const matches = n.plainText.matchAll(/\[\[([^\]]+)\]\]/g);
      for (const m of matches) {
        const target = byTitle.get(m[1].trim().toLowerCase());
        if (target && target.id !== n.id) {
          edgeList.push({ from: n.id, to: target.id, kind: 'link' });
        }
      }
    }

    // Shared tag edges (lightweight)
    for (let i = 0; i < filtered.length; i++) {
      for (let j = i + 1; j < filtered.length; j++) {
        const shared = filtered[i].tags.some((tg) => filtered[j].tags.includes(tg));
        if (shared) {
          edgeList.push({ from: filtered[i].id, to: filtered[j].id, kind: 'tag' });
        }
      }
    }

    return { nodes: nodeList, edges: edgeList };
  }, [notes, filter]);

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="flex flex-1 flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-primary)' }}>
      <div
        className="flex items-center justify-between gap-3 border-b px-6 py-3"
        style={{ backgroundColor: 'var(--bg-secondary)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <Network size={18} style={{ color: 'var(--accent)' }} />
          <h1 className="text-base font-bold">Graph View — Bilgi Ağı</h1>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            ({nodes.length} düğüm • {edges.length} bağlantı)
          </span>
        </div>

        <div className="flex items-center gap-2 rounded-xl border px-3 py-1.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-primary)' }}>
          <Search size={13} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Not veya etiket filtrele..."
            className="bg-transparent text-xs outline-none"
          />
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-auto p-4">
        <svg viewBox="0 0 920 560" className="h-full w-full max-w-5xl select-none">
          {/* Edges */}
          {edges.map((e, i) => {
            const a = nodeMap.get(e.from);
            const b = nodeMap.get(e.to);
            if (!a || !b) return null;
            const highlighted = hoveredId === a.id || hoveredId === b.id;
            return (
              <line
                key={i}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={e.kind === 'link' ? 'var(--accent)' : 'var(--border)'}
                strokeWidth={highlighted ? 2.4 : e.kind === 'link' ? 1.8 : 1}
                strokeDasharray={e.kind === 'tag' ? '4 4' : undefined}
                opacity={highlighted ? 1 : 0.55}
              />
            );
          })}

          {/* Nodes */}
          {nodes.map((n) => {
            const hovered = hoveredId === n.id;
            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(n.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => {
                  openNote(n.id);
                  setMainView('editor');
                }}
              >
                <circle
                  r={hovered ? 22 : 17}
                  fill="var(--bg-secondary)"
                  stroke={hovered ? 'var(--accent)' : 'var(--border)'}
                  strokeWidth={hovered ? 3 : 2}
                />
                <text textAnchor="middle" dy="5" fontSize="14">
                  {n.icon}
                </text>
                <text
                  textAnchor="middle"
                  dy="34"
                  fontSize="11"
                  fontWeight={hovered ? '700' : '500'}
                  fill="var(--text-primary)"
                >
                  {n.title.length > 20 ? `${n.title.slice(0, 18)}…` : n.title}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
