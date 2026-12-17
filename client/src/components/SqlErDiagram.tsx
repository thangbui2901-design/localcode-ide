import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyRound,
  Link2,
  Table2,
  Eye,
  ZoomIn,
  ZoomOut,
  Maximize2,
  LayoutGrid,
  Download,
  Zap,
  GitFork
} from 'lucide-react';
import type { SqlSchemaTable } from '../services/sqlRunner';
import { useI18n } from '../utils/i18n';

interface SqlErDiagramProps {
  schema: SqlSchemaTable[];
  onBrowseTable?: (tableName: string) => void;
  onInsertToken?: (token: string, label?: string) => void;
}

interface NodePos {
  x: number;
  y: number;
}

interface EdgeInfo {
  id: string;
  fromTable: string;
  fromCol: string;
  toTable: string;
  toCol: string;
  fromColIdx: number;
  toColIdx: number;
}

const CARD_W = 240;
const HEADER_H = 42;
const ROW_H = 26;
const BODY_PAD_TOP = 6;

function getCardHeight(tbl: SqlSchemaTable): number {
  const rows = Math.max(1, tbl.columns.length);
  const triggerFooter = tbl.triggers && tbl.triggers.length > 0 ? 28 : 0;
  return HEADER_H + BODY_PAD_TOP + rows * ROW_H + 10 + triggerFooter;
}

function getColumnAnchorY(pos: NodePos, colIdx: number): number {
  const safeIdx = Math.max(0, colIdx);
  return pos.y + HEADER_H + BODY_PAD_TOP + safeIdx * ROW_H + ROW_H / 2;
}

/** Smart relationship-aware tiered auto-layout (Parents left → Entities mid → Junction/Child right) */
function computeAutoLayout(schema: SqlSchemaTable[]): Record<string, NodePos> {
  const positions: Record<string, NodePos> = {};
  if (schema.length === 0) return positions;

  const incomingCount = new Map<string, number>();
  const outgoingCount = new Map<string, number>();
  schema.forEach((t) => {
    incomingCount.set(t.name, 0);
    outgoingCount.set(t.name, t.foreignKeys.length);
  });

  const nameLookup = new Map<string, string>();
  schema.forEach((t) => nameLookup.set(t.name.toLowerCase(), t.name));

  let totalFks = 0;
  for (const t of schema) {
    for (const fk of t.foreignKeys) {
      const target = nameLookup.get(fk.table.toLowerCase());
      if (target && target !== t.name) {
        incomingCount.set(target, (incomingCount.get(target) || 0) + 1);
        totalFks += 1;
      }
    }
  }

  const GAP_X = 96;
  const GAP_Y = 38;
  const START_X = 48;
  const START_Y = 44;

  // If no FKs exist, arrange cleanly in a 2-3 column grid
  if (totalFks === 0) {
    const cols = schema.length <= 2 ? schema.length : Math.min(3, Math.ceil(Math.sqrt(schema.length)));
    const colY = Array.from({ length: cols }, () => START_Y);
    schema.forEach((tbl, idx) => {
      const c = idx % cols;
      positions[tbl.name] = {
        x: START_X + c * (CARD_W + GAP_X),
        y: colY[c]
      };
      colY[c] += getCardHeight(tbl) + GAP_Y;
    });
    return positions;
  }

  // Group into tiers: 0 = parent/referenced-only, 1 = bridge/standalone, 2 = child/junction
  const tier0: SqlSchemaTable[] = [];
  const tier1: SqlSchemaTable[] = [];
  const tier2: SqlSchemaTable[] = [];

  for (const tbl of schema) {
    const inc = incomingCount.get(tbl.name) || 0;
    const out = outgoingCount.get(tbl.name) || 0;
    if (inc > 0 && out === 0) {
      tier0.push(tbl);
    } else if (out > 0 && inc === 0) {
      tier2.push(tbl);
    } else {
      tier1.push(tbl);
    }
  }

  const nonEmptyTiers = [tier0, tier1, tier2].filter((arr) => arr.length > 0);
  // Split large tiers into sub-columns (max 3 tables stacked per column)
  const columns: SqlSchemaTable[][] = [];
  for (const tier of nonEmptyTiers) {
    for (let i = 0; i < tier.length; i += 3) {
      columns.push(tier.slice(i, i + 3));
    }
  }

  const colHeights = columns.map((col) =>
    col.reduce((acc, t, idx) => acc + getCardHeight(t) + (idx > 0 ? GAP_Y : 0), 0)
  );
  const maxH = Math.max(...colHeights, 220);

  columns.forEach((col, cIdx) => {
    const h = colHeights[cIdx];
    let curY = START_Y + Math.max(0, Math.round((maxH - h) / 2));
    const curX = START_X + cIdx * (CARD_W + GAP_X);
    for (const tbl of col) {
      positions[tbl.name] = { x: curX, y: curY };
      curY += getCardHeight(tbl) + GAP_Y;
    }
  });

  return positions;
}

function buildEdgeGeometry(
  pFrom: NodePos,
  pTo: NodePos,
  fromColIdx: number,
  toColIdx: number,
  isSelfRef: boolean
): {
  pathD: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  fromDir: -1 | 1;
  toDir: -1 | 1;
  midX: number;
  midY: number;
} {
  const y1 = getColumnAnchorY(pFrom, fromColIdx);
  const y2 = getColumnAnchorY(pTo, toColIdx);

  if (isSelfRef) {
    const x = pFrom.x + CARD_W;
    const loop = 56;
    const targetY = Math.abs(y2 - y1) < 12 ? y1 - 24 : y2;
    return {
      pathD: `M ${x} ${y1} C ${x + loop} ${y1}, ${x + loop} ${targetY}, ${x} ${targetY}`,
      fromX: x,
      fromY: y1,
      toX: x,
      toY: targetY,
      fromDir: 1,
      toDir: 1,
      midX: x + loop * 0.78,
      midY: (y1 + targetY) / 2
    };
  }

  const dx = pTo.x - pFrom.x;
  // Vertically stacked (same X column) → curve smoothly along the right side so it never crosses card body
  if (Math.abs(dx) < CARD_W * 0.55) {
    const x1 = pFrom.x + CARD_W;
    const x2 = pTo.x + CARD_W;
    const bulge = Math.max(x1, x2) + 54;
    return {
      pathD: `M ${x1} ${y1} C ${bulge} ${y1}, ${bulge} ${y2}, ${x2} ${y2}`,
      fromX: x1,
      fromY: y1,
      toX: x2,
      toY: y2,
      fromDir: 1,
      toDir: 1,
      midX: bulge - 8,
      midY: (y1 + y2) / 2
    };
  }

  if (dx > 0) {
    // Target is to the RIGHT of source
    const x1 = pFrom.x + CARD_W;
    const x2 = pTo.x;
    const ctrl = Math.max(46, Math.min(130, Math.abs(x2 - x1) * 0.48));
    return {
      pathD: `M ${x1} ${y1} C ${x1 + ctrl} ${y1}, ${x2 - ctrl} ${y2}, ${x2} ${y2}`,
      fromX: x1,
      fromY: y1,
      toX: x2,
      toY: y2,
      fromDir: 1,
      toDir: -1,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2
    };
  }

  // Target is to the LEFT of source
  const x1 = pFrom.x;
  const x2 = pTo.x + CARD_W;
  const ctrl = Math.max(46, Math.min(130, Math.abs(x1 - x2) * 0.48));
  return {
    pathD: `M ${x1} ${y1} C ${x1 - ctrl} ${y1}, ${x2 + ctrl} ${y2}, ${x2} ${y2}`,
    fromX: x1,
    fromY: y1,
    toX: x2,
    toY: y2,
    fromDir: -1,
    toDir: 1,
    midX: (x1 + x2) / 2,
    midY: (y1 + y2) / 2
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function exportErDiagramSvg(
  schema: SqlSchemaTable[],
  positions: Record<string, NodePos>,
  edges: EdgeInfo[]
): void {
  if (schema.length === 0) return;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const tbl of schema) {
    const p = positions[tbl.name] || { x: 0, y: 0 };
    const h = getCardHeight(tbl);
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x + CARD_W);
    maxY = Math.max(maxY, p.y + h);
  }

  const pad = 64;
  const vbX = Math.round(minX - pad);
  const vbY = Math.round(minY - pad);
  const vbW = Math.max(400, Math.round(maxX - minX + pad * 2));
  const vbH = Math.max(260, Math.round(maxY - minY + pad * 2));

  const edgeSvg = edges
    .map((e) => {
      const pFrom = positions[e.fromTable];
      const pTo = positions[e.toTable];
      if (!pFrom || !pTo) return '';
      const g = buildEdgeGeometry(pFrom, pTo, e.fromColIdx, e.toColIdx, e.fromTable === e.toTable);
      const cfX = g.fromX + g.fromDir * 10;
      const tickX = g.toX + g.toDir * 9;
      return `
  <g stroke="#22D3EE" stroke-width="1.8" fill="none">
    <path d="${g.pathD}" opacity="0.88" />
    <line x1="${cfX}" y1="${g.fromY}" x2="${g.fromX}" y2="${g.fromY - 6}" />
    <line x1="${cfX}" y1="${g.fromY}" x2="${g.fromX}" y2="${g.fromY + 6}" />
    <line x1="${tickX}" y1="${g.toY - 6}" x2="${tickX}" y2="${g.toY + 6}" stroke="#FBBF24" stroke-width="2" />
    <circle cx="${g.toX}" cy="${g.toY}" r="3.5" fill="#FBBF24" stroke="none" />
  </g>`;
    })
    .join('');

  const cardsSvg = schema
    .map((tbl) => {
      const p = positions[tbl.name] || { x: 0, y: 0 };
      const h = getCardHeight(tbl);
      const fkCols = new Set(tbl.foreignKeys.map((f) => f.from));
      const rowsSvg = tbl.columns
        .map((col, idx) => {
          const cy = p.y + HEADER_H + BODY_PAD_TOP + idx * ROW_H + 17;
          const isFk = fkCols.has(col.name);
          const tag = col.pk ? 'PK' : isFk ? 'FK' : '';
          const tagColor = col.pk ? '#FBBF24' : '#22D3EE';
          const nameX = tag ? p.x + 38 : p.x + 14;
          return `
    ${tag ? `<text x="${p.x + 14}" y="${cy}" fill="${tagColor}" font-size="9.5" font-weight="700" font-family="ui-monospace,Consolas,monospace">${tag}</text>` : ''}
    <text x="${nameX}" y="${cy}" fill="#F1F5F9" font-size="11.5" font-family="ui-monospace,Consolas,monospace">${escapeXml(col.name)}</text>
    <text x="${p.x + CARD_W - 12}" y="${cy}" fill="#94A3B8" font-size="10" text-anchor="end" font-family="ui-monospace,Consolas,monospace">${escapeXml(col.type)}</text>`;
        })
        .join('');

      return `
  <g>
    <rect x="${p.x}" y="${p.y}" width="${CARD_W}" height="${h}" rx="16" fill="#131722" stroke="#243047" stroke-width="1.2" />
    <rect x="${p.x}" y="${p.y}" width="${CARD_W}" height="${HEADER_H}" rx="16" fill="#192234" />
    <rect x="${p.x}" y="${p.y + HEADER_H - 12}" width="${CARD_W}" height="12" fill="#192234" />
    <text x="${p.x + 14}" y="${p.y + 26}" fill="#22D3EE" font-size="13" font-weight="700" font-family="ui-monospace,Consolas,monospace">${escapeXml(tbl.name)}</text>
    <text x="${p.x + CARD_W - 12}" y="${p.y + 25}" fill="#94A3B8" font-size="10" text-anchor="end" font-family="system-ui,sans-serif">${tbl.kind === 'view' ? 'VIEW' : `${tbl.rowCount} rows`}</text>
    ${rowsSvg}
  </g>`;
    })
    .join('');

  const svgDoc = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">
  <rect x="${vbX}" y="${vbY}" width="${vbW}" height="${vbH}" fill="#0B0E17" />
  ${edgeSvg}
  ${cardsSvg}
</svg>`;

  const blob = new Blob([svgDoc], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'er_diagram.svg';
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SqlErDiagram: React.FC<SqlErDiagramProps> = ({
  schema,
  onBrowseTable,
  onInsertToken
}) => {
  const { pick } = useI18n();
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const schemaSig = useMemo(
    () =>
      schema
        .map(
          (t) =>
            `${t.name}:${t.columns.map((c) => c.name).join(',')}:${t.foreignKeys
              .map((f) => `${f.from}>${f.table}.${f.to}`)
              .join(',')}`
        )
        .join('|'),
    [schema]
  );

  const [positions, setPositions] = useState<Record<string, NodePos>>(() =>
    computeAutoLayout(schema)
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<NodePos>({ x: 0, y: 0 });
  const [hoveredTable, setHoveredTable] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);

  const dragNodeRef = useRef<{
    tableName: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const fitViewToPositions = useCallback(
    (posMap: Record<string, NodePos>) => {
      const vp = viewportRef.current;
      if (!vp || schema.length === 0) return;
      const vpW = vp.clientWidth;
      const vpH = vp.clientHeight;
      if (vpW < 60 || vpH < 60) return;

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const tbl of schema) {
        const p = posMap[tbl.name] || { x: 0, y: 0 };
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x + CARD_W);
        maxY = Math.max(maxY, p.y + getCardHeight(tbl));
      }

      const contentW = Math.max(1, maxX - minX + 96);
      const contentH = Math.max(1, maxY - minY + 96);
      const nextZoom = Math.max(0.55, Math.min(1.05, Math.min(vpW / contentW, vpH / contentH)));
      const nextPanX = Math.round((vpW - (maxX - minX) * nextZoom) / 2 - minX * nextZoom);
      const nextPanY = Math.round((vpH - (maxY - minY) * nextZoom) / 2 - minY * nextZoom);

      setZoom(Number(nextZoom.toFixed(2)));
      setPan({ x: nextPanX, y: nextPanY });
    },
    [schema]
  );

  useEffect(() => {
    const nextPos = computeAutoLayout(schema);
    setPositions(nextPos);
    const raf = window.requestAnimationFrame(() => fitViewToPositions(nextPos));
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schemaSig]);

  const edges = useMemo<EdgeInfo[]>(() => {
    const byLower = new Map<string, SqlSchemaTable>();
    schema.forEach((t) => byLower.set(t.name.toLowerCase(), t));

    const result: EdgeInfo[] = [];
    for (const tbl of schema) {
      tbl.foreignKeys.forEach((fk, fkIdx) => {
        const target = byLower.get(fk.table.toLowerCase());
        if (!target) return;
        const fromColIdx = Math.max(
          0,
          tbl.columns.findIndex((c) => c.name.toLowerCase() === fk.from.toLowerCase())
        );
        const toColIdx = Math.max(
          0,
          target.columns.findIndex(
            (c) => c.name.toLowerCase() === (fk.to || '').toLowerCase() || (c.pk && !fk.to)
          )
        );
        result.push({
          id: `${tbl.name}.${fk.from}->${target.name}.${fk.to || 'pk'}#${fkIdx}`,
          fromTable: tbl.name,
          fromCol: fk.from,
          toTable: target.name,
          toCol: fk.to || target.columns[toColIdx]?.name || 'id',
          fromColIdx,
          toColIdx
        });
      });
    }
    return result;
  }, [schema]);

  const handleResetLayout = () => {
    const fresh = computeAutoLayout(schema);
    setPositions(fresh);
    window.requestAnimationFrame(() => fitViewToPositions(fresh));
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    panDragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panDragRef.current) return;
    const dx = e.clientX - panDragRef.current.startClientX;
    const dy = e.clientY - panDragRef.current.startClientY;
    setPan({
      x: panDragRef.current.origPanX + dx,
      y: panDragRef.current.origPanY + dy
    });
  };

  const handleCanvasPointerUp = () => {
    panDragRef.current = null;
  };

  const handleCardPointerDown = (tableName: string, e: React.PointerEvent<HTMLDivElement>) => {
    // Allow interactive buttons inside card to receive clicks normally
    if ((e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    const pos = positions[tableName] || { x: 0, y: 0 };
    dragNodeRef.current = {
      tableName,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragNodeRef.current;
    if (!drag) return;
    e.stopPropagation();
    const dx = (e.clientX - drag.startClientX) / zoom;
    const dy = (e.clientY - drag.startClientY) / zoom;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
    setPositions((prev) => ({
      ...prev,
      [drag.tableName]: {
        x: Math.round(drag.origX + dx),
        y: Math.round(drag.origY + dy)
      }
    }));
  };

  const handleCardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragNodeRef.current) {
      e.stopPropagation();
      dragNodeRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      setZoom((z) => Number(Math.max(0.5, Math.min(1.6, z + delta)).toFixed(2)));
    }
  };

  const hoveredEdge = edges.find((e) => e.id === hoveredEdgeId) || null;

  return (
    <div
      ref={viewportRef}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerUp}
      onWheel={handleWheel}
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 70%, var(--bg-panel))',
        backgroundImage:
          'radial-gradient(color-mix(in srgb, var(--text-secondary) 18%, transparent) 1px, transparent 1px)',
        backgroundSize: `${Math.round(22 * zoom)}px ${Math.round(22 * zoom)}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`
      }}
      className="relative flex-1 min-h-0 rounded-[18px] overflow-hidden cursor-grab active:cursor-grabbing touch-none select-none"
    >
      {/* Top-left Legend Pill */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-panel) 84%, transparent)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)'
        }}
        className="absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-full flex items-center gap-2.5 text-[10px] font-medium"
      >
        <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
          <KeyRound size={10} />
          PK (1)
        </span>
        <span className="inline-flex items-center gap-1 text-cyan-300 font-bold">
          <Link2 size={10} />
          FK (∞)
        </span>
        <span className="hidden sm:inline opacity-65" style={{ color: 'var(--text-secondary)' }}>
          {edges.length} {pick('liên kết · Kéo thả bảng tự do', 'relations · Drag tables freely')}
        </span>
      </div>

      {/* Active Hovered Relation Pill */}
      {hoveredEdge && (
        <div
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-panel) 92%, transparent)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            boxShadow: '0 8px 24px -10px rgba(6, 182, 212, 0.5)'
          }}
          className="pointer-events-none absolute top-2.5 right-2.5 z-20 px-3 py-1 rounded-full text-[11px] font-mono font-semibold text-cyan-300 flex items-center gap-1.5"
        >
          <GitFork size={11} />
          <span>
            {hoveredEdge.fromTable}.{hoveredEdge.fromCol} → {hoveredEdge.toTable}.{hoveredEdge.toCol}
          </span>
        </div>
      )}

      {/* Interactive Pan/Zoom Stage */}
      <div
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: '0 0'
        }}
        className="absolute inset-0 will-change-transform"
      >
        {/* SVG Layer: Exact Column-to-Column Bezier Curves + Crow's Foot (1 — ∞) */}
        <svg
          className="absolute left-0 top-0 overflow-visible pointer-events-none"
          width="1"
          height="1"
        >
          {edges.map((edge) => {
            const pFrom = positions[edge.fromTable];
            const pTo = positions[edge.toTable];
            if (!pFrom || !pTo) return null;

            const isHighlighted =
              hoveredEdgeId === edge.id ||
              hoveredTable === edge.fromTable ||
              hoveredTable === edge.toTable;
            const isDimmed =
              (hoveredEdgeId !== null || hoveredTable !== null) && !isHighlighted;

            const g = buildEdgeGeometry(
              pFrom,
              pTo,
              edge.fromColIdx,
              edge.toColIdx,
              edge.fromTable === edge.toTable
            );

            // Crow's Foot 3 prongs on FK (many) side
            const cfBaseX = g.fromX + g.fromDir * 12;
            // Perpendicular "1" tick mark on PK (one) side
            const oneTickX = g.toX + g.toDir * 10;

            return (
              <g key={edge.id} style={{ opacity: isDimmed ? 0.22 : 1, transition: 'opacity 0.2s ease' }}>
                {/* Wide invisible hover hit-target */}
                <path
                  d={g.pathD}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredEdgeId(edge.id)}
                  onMouseLeave={() => setHoveredEdgeId((prev) => (prev === edge.id ? null : prev))}
                />

                {/* Soft glow halo when highlighted */}
                {isHighlighted && (
                  <path
                    d={g.pathD}
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth={5.5}
                    opacity={0.22}
                  />
                )}

                {/* Main Smooth Bezier Curve */}
                <path
                  d={g.pathD}
                  fill="none"
                  stroke={isHighlighted ? '#22D3EE' : '#38BDF8'}
                  strokeWidth={isHighlighted ? 2.2 : 1.65}
                  strokeDasharray={isHighlighted ? '6 4' : undefined}
                  opacity={isHighlighted ? 1 : 0.72}
                />

                {/* Crow's Foot (Many / ∞) at FK column */}
                <line
                  x1={cfBaseX}
                  y1={g.fromY}
                  x2={g.fromX}
                  y2={g.fromY - 6}
                  stroke={isHighlighted ? '#22D3EE' : '#38BDF8'}
                  strokeWidth={1.7}
                  strokeLinecap="round"
                />
                <line
                  x1={cfBaseX}
                  y1={g.fromY}
                  x2={g.fromX}
                  y2={g.fromY + 6}
                  stroke={isHighlighted ? '#22D3EE' : '#38BDF8'}
                  strokeWidth={1.7}
                  strokeLinecap="round"
                />
                <circle
                  cx={g.fromX}
                  cy={g.fromY}
                  r={3}
                  fill="#22D3EE"
                />

                {/* "1" Cardinality Tick + Golden PK Dot at Target PK column */}
                <line
                  x1={oneTickX}
                  y1={g.toY - 6}
                  x2={oneTickX}
                  y2={g.toY + 6}
                  stroke="#FBBF24"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
                <circle
                  cx={g.toX}
                  cy={g.toY}
                  r={3.5}
                  fill="#FBBF24"
                />
              </g>
            );
          })}
        </svg>

        {/* HTML Liquid Glass Table Cards */}
        {schema.map((tbl) => {
          const pos = positions[tbl.name] || { x: 40, y: 40 };
          const isConnected =
            hoveredTable === tbl.name ||
            (hoveredEdge && (hoveredEdge.fromTable === tbl.name || hoveredEdge.toTable === tbl.name)) ||
            (hoveredTable !== null &&
              edges.some(
                (e) =>
                  (e.fromTable === hoveredTable && e.toTable === tbl.name) ||
                  (e.toTable === hoveredTable && e.fromTable === tbl.name)
              ));
          const isDimmed = (hoveredTable !== null || hoveredEdge !== null) && !isConnected;

          return (
            <div
              key={tbl.name}
              onPointerDown={(e) => handleCardPointerDown(tbl.name, e)}
              onPointerMove={handleCardPointerMove}
              onPointerUp={handleCardPointerUp}
              onPointerCancel={handleCardPointerUp}
              onMouseEnter={() => setHoveredTable(tbl.name)}
              onMouseLeave={() => setHoveredTable((prev) => (prev === tbl.name ? null : prev))}
              style={{
                width: `${CARD_W}px`,
                transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
                background:
                  'radial-gradient(200px circle at 10% 0%, rgba(6, 182, 212, 0.13), transparent 72%), var(--bg-panel)',
                boxShadow: isConnected
                  ? '0 16px 38px -12px rgba(6, 182, 212, 0.42), 0 0 0 1.5px rgba(34, 211, 238, 0.5)'
                  : '0 14px 32px -16px rgba(0, 0, 0, 0.55), 0 0 0 1px color-mix(in srgb, var(--text-primary) 7%, transparent)',
                opacity: isDimmed ? 0.55 : 1,
                transition: 'opacity 0.2s ease, box-shadow 0.2s ease'
              }}
              className="absolute left-0 top-0 rounded-[18px] overflow-hidden cursor-grab active:cursor-grabbing"
            >
              {/* Card Header */}
              <div
                style={{
                  height: `${HEADER_H}px`,
                  backgroundColor: 'color-mix(in srgb, var(--bg-panel-alt) 85%, transparent)'
                }}
                className="px-3 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Table2 size={13} className="text-cyan-400 shrink-0" />
                  <span className="font-mono text-[12.5px] font-bold text-cyan-300 truncate">
                    {tbl.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                    className="px-1.5 py-0.5 rounded-full text-[9.5px] font-mono tabular-nums"
                  >
                    {tbl.kind === 'view' ? 'VIEW' : tbl.rowCount}
                  </span>
                  {onBrowseTable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onBrowseTable(tbl.name);
                      }}
                      style={{ backgroundColor: 'rgba(6, 182, 212, 0.16)', color: '#22D3EE' }}
                      className="w-6 h-6 rounded-full flex items-center justify-center hover:brightness-110 active:scale-90 transition-all"
                      title={pick(`Xem dữ liệu bảng ${tbl.name}`, `Browse rows of ${tbl.name}`)}
                    >
                      <Eye size={11.5} />
                    </button>
                  )}
                </div>
              </div>

              {/* Columns List (Fixed ROW_H = 26px so SVG arrows hit exact row center!) */}
              <div style={{ paddingTop: `${BODY_PAD_TOP}px`, paddingBottom: '10px' }} className="px-1.5">
                {tbl.columns.map((col) => {
                  const fk = tbl.foreignKeys.find((f) => f.from === col.name);
                  return (
                    <button
                      key={col.name}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInsertToken?.(col.name, `${tbl.name}.${col.name}`);
                      }}
                      style={{ height: `${ROW_H}px` }}
                      className="w-full px-2 rounded-lg hover:bg-[var(--bg-panel-alt)] flex items-center justify-between gap-1.5 text-[11px] font-mono transition-colors text-left"
                      title={
                        fk
                          ? `${col.name} (${col.type}) · FK → ${fk.table}.${fk.to}`
                          : `${col.name} (${col.type})`
                      }
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {col.pk ? (
                          <KeyRound size={10.5} className="text-amber-400 shrink-0" />
                        ) : fk ? (
                          <Link2 size={10.5} className="text-cyan-400 shrink-0" />
                        ) : (
                          <span
                            style={{ backgroundColor: 'var(--text-secondary)' }}
                            className="w-1 h-1 rounded-full opacity-35 ml-1 mr-0.5 shrink-0"
                          />
                        )}
                        <span
                          className={`truncate ${col.pk ? 'font-bold' : 'font-medium'}`}
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {col.name}
                        </span>
                        {col.notnull && !col.pk && (
                          <span className="text-[9px] text-rose-400 opacity-75 shrink-0">*</span>
                        )}
                      </div>
                      <span
                        className="text-[9.5px] opacity-60 shrink-0 truncate max-w-[74px]"
                        style={{ color: fk ? '#22D3EE' : 'var(--text-secondary)' }}
                      >
                        {col.type}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Optional Trigger Badge Footer */}
              {tbl.triggers && tbl.triggers.length > 0 && (
                <div
                  style={{
                    height: '28px',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)'
                  }}
                  className="px-3 flex items-center gap-1.5 text-[10px] font-mono text-emerald-400 truncate"
                  title={`Triggers: ${tbl.triggers.join(', ')}`}
                >
                  <Zap size={10} className="shrink-0" />
                  <span className="truncate">{tbl.triggers.join(', ')}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Floating Bottom-Right Canvas Controls Pill */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-panel) 88%, transparent)',
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
          boxShadow: '0 10px 26px -12px rgba(0, 0, 0, 0.5)'
        }}
        className="absolute bottom-2.5 right-2.5 z-20 p-1 rounded-full flex items-center gap-0.5"
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Number(Math.max(0.5, z - 0.12).toFixed(2)))}
          style={{ color: 'var(--text-secondary)' }}
          className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
          title={pick('Thu nhỏ', 'Zoom Out')}
        >
          <ZoomOut size={12} />
        </button>
        <span
          style={{ color: 'var(--text-secondary)' }}
          className="px-1 text-[10px] font-mono font-semibold tabular-nums min-w-[34px] text-center"
        >
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Number(Math.min(1.6, z + 0.12).toFixed(2)))}
          style={{ color: 'var(--text-secondary)' }}
          className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
          title={pick('Phóng to', 'Zoom In')}
        >
          <ZoomIn size={12} />
        </button>

        <span
          style={{ backgroundColor: 'var(--text-secondary)' }}
          className="w-px h-3.5 opacity-20 mx-0.5"
        />

        <button
          type="button"
          onClick={() => fitViewToPositions(positions)}
          style={{ color: 'var(--text-secondary)' }}
          className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
          title={pick('Căn giữa toàn bộ sơ đồ', 'Fit to View')}
        >
          <Maximize2 size={11.5} />
        </button>
        <button
          type="button"
          onClick={handleResetLayout}
          style={{ color: 'var(--text-secondary)' }}
          className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-cyan-400 active:scale-90 transition-all"
          title={pick('Sắp xếp lại tự động (Auto Layout)', 'Auto Layout')}
        >
          <LayoutGrid size={11.5} />
        </button>
        <button
          type="button"
          onClick={() => exportErDiagramSvg(schema, positions, edges)}
          style={{ color: 'var(--text-secondary)' }}
          className="h-6 px-2 rounded-full flex items-center gap-1 text-[10px] font-semibold hover:bg-[var(--bg-panel-alt)] hover:text-cyan-400 active:scale-95 transition-all"
          title={pick('Tải xuống ảnh sơ đồ er_diagram.svg (dán vào báo cáo Word/Slide)', 'Export ER Diagram as SVG')}
        >
          <Download size={10.5} />
          <span>SVG</span>
        </button>
      </div>
    </div>
  );
};
