import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Sparkles,
  Activity,
  BarChart3,
  Grid3X3,
  Share2,
  ArrowUpRight,
  Copy,
  Check
} from 'lucide-react';
import { VizFrame } from '../../utils/cppVizHeader';
import { hapticLight } from '../../utils/iosNative';
import { useI18n } from '../../utils/i18n';

interface CppVisualizerModalProps {
  open: boolean;
  onClose: () => void;
  frames: VizFrame[];
  onCreateVizDemo?: (fileName: string, code: string) => Promise<void> | void;
  onAskAiAddViz?: () => void;
}

const VIZ_DEMOS: Array<{
  id: string;
  labelVi: string;
  labelEn: string;
  fileName: string;
  kindTag: string;
  code: string;
}> = [
  {
    id: 'sort',
    labelVi: 'Sắp xếp chọn / Nổi bọt',
    labelEn: 'Bubble Sort (Array)',
    fileName: 'viz_bubble_sort.cpp',
    kindTag: 'viz_array',
    code: `#include <bits/stdc++.h>
#include "viz.h"
using namespace std;

int main() {
    vector<int> a = {18, 7, 25, 11, 30, 5, 22, 14};
    int n = (int)a.size();
    viz_array(a, -1, -1, "Mảng ban đầu");

    for (int i = 0; i < n; ++i) {
        for (int j = 0; j + 1 < n - i; ++j) {
            viz_array(a, j, j + 1, "So sánh a[" + to_string(j) + "] và a[" + to_string(j + 1) + "]");
            if (a[j] > a[j + 1]) {
                swap(a[j], a[j + 1]);
                viz_array(a, j, j + 1, "Hoán đổi " + to_string(a[j]) + " <-> " + to_string(a[j + 1]));
            }
        }
    }
    viz_array(a, -1, -1, "Hoàn thành sắp xếp tăng dần!");
    for (int x : a) cout << x << ' ';
    cout << '\\n';
    return 0;
}
`
  },
  {
    id: 'dp-grid',
    labelVi: 'Quy hoạch động Lưới 2D',
    labelEn: '2D Grid DP (Matrix)',
    fileName: 'viz_grid_dp.cpp',
    kindTag: 'viz_matrix',
    code: `#include <bits/stdc++.h>
#include "viz.h"
using namespace std;

int main() {
    vector<vector<int>> grid = {
        {1, 3, 1, 2},
        {1, 5, 1, 4},
        {4, 2, 1, 3},
        {2, 1, 6, 1}
    };
    int n = 4, m = 4;
    vector<vector<int>> dp(n, vector<int>(m, 0));
    dp[0][0] = grid[0][0];
    viz_matrix(dp, 0, 0, "Khởi tạo dp[0][0] = " + to_string(dp[0][0]));

    for (int r = 0; r < n; ++r) {
        for (int c = 0; c < m; ++c) {
            if (r == 0 && c == 0) continue;
            int best = -1e9;
            if (r > 0) best = max(best, dp[r - 1][c]);
            if (c > 0) best = max(best, dp[r][c - 1]);
            dp[r][c] = best + grid[r][c];
            viz_matrix(dp, r, c, "Tính dp[" + to_string(r) + "][" + to_string(c) + "] = " + to_string(dp[r][c]));
        }
    }
    cout << "Max Path Sum = " << dp[n - 1][m - 1] << '\\n';
    return 0;
}
`
  },
  {
    id: 'bfs-graph',
    labelVi: 'BFS Đường đi ngắn nhất',
    labelEn: 'BFS Shortest Path (Graph)',
    fileName: 'viz_bfs_graph.cpp',
    kindTag: 'viz_graph',
    code: `#include <bits/stdc++.h>
#include "viz.h"
using namespace std;

int main() {
    int n = 7;
    vector<vector<int>> adj(n + 1);
    auto addEdge = [&](int u, int v) {
        adj[u].push_back(v);
        adj[v].push_back(u);
    };
    addEdge(1, 2); addEdge(1, 3);
    addEdge(2, 4); addEdge(2, 5);
    addEdge(3, 5); addEdge(3, 6);
    addEdge(4, 7); addEdge(5, 7); addEdge(6, 7);

    vector<int> dist(n + 1, -1);
    queue<int> q;
    dist[1] = 0;
    q.push(1);
    viz_graph(adj, dist, 1, "Bắt đầu BFS từ đỉnh 1 (dist = 0)");

    while (!q.empty()) {
        int u = q.front(); q.pop();
        viz_graph(adj, dist, u, "Lấy đỉnh " + to_string(u) + " từ hàng đợi");
        for (int v : adj[u]) {
            if (dist[v] == -1) {
                dist[v] = dist[u] + 1;
                q.push(v);
                viz_graph(adj, dist, v, "Thăm đỉnh " + to_string(v) + " · dist = " + to_string(dist[v]));
            }
        }
    }
    cout << "dist[1 -> 7] = " << dist[7] << '\\n';
    return 0;
}
`
  }
];

const SPEEDS = [0.5, 1, 2, 4] as const;

export const CppVisualizerModal: React.FC<CppVisualizerModalProps> = ({
  open,
  onClose,
  frames,
  onCreateVizDemo,
  onAskAiAddViz
}) => {
  const { pick } = useI18n();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);

  useEffect(() => {
    setIndex(0);
    setPlaying(frames.length > 1);
  }, [frames]);

  useEffect(() => {
    if (!open || !playing || frames.length <= 1) return;
    const intervalMs = Math.max(90, Math.round(620 / speed));
    const id = window.setInterval(() => {
      setIndex((cur) => {
        if (cur >= frames.length - 1) {
          setPlaying(false);
          return cur;
        }
        return cur + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [open, playing, speed, frames.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setIndex((i) => Math.min(Math.max(0, frames.length - 1), i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, frames.length]);

  const currentFrame = frames[index] || null;

  const arrayScale = useMemo(() => {
    if (!currentFrame || currentFrame.kind !== 'array') return { min: 0, max: 1 };
    const vals = currentFrame.values;
    if (vals.length === 0) return { min: 0, max: 1 };
    const min = Math.min(0, ...vals);
    const max = Math.max(1, ...vals);
    return { min, max };
  }, [currentFrame]);

  if (!open) return null;

  const progressPct =
    frames.length > 1 ? Math.round((index / (frames.length - 1)) * 100) : frames.length === 1 ? 100 : 0;

  const handleCopyHelper = async (snippet: string) => {
    try {
      await navigator.clipboard.writeText(snippet);
      hapticLight();
      setCopiedSnippet(snippet);
      window.setTimeout(() => setCopiedSnippet((cur) => (cur === snippet ? null : cur)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const renderArrayStage = (frame: Extract<VizFrame, { kind: 'array' }>) => {
    const span = Math.max(1, arrayScale.max - arrayScale.min);
    const hiSet = new Set(frame.hi);
    return (
      <div className="w-full h-full flex flex-col justify-end px-5 sm:px-8 pt-8 pb-5">
        <div className="flex-1 min-h-[220px] flex items-end justify-center gap-2 sm:gap-3">
          {frame.values.map((val, i) => {
            const pct = Math.max(10, Math.round(((val - arrayScale.min) / span) * 100));
            const isHi = hiSet.has(i);
            return (
              <div
                key={i}
                className="flex-1 max-w-[56px] h-full flex flex-col items-center justify-end gap-2"
              >
                <span
                  style={{
                    backgroundColor: isHi
                      ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel))'
                      : 'transparent',
                    color: isHi ? 'var(--accent-primary)' : 'var(--text-primary)'
                  }}
                  className={`px-1.5 py-0.5 rounded-full font-mono text-[11px] sm:text-[12px] tabular-nums transition-all duration-200 ${
                    isHi ? 'font-bold scale-105' : 'opacity-80'
                  }`}
                >
                  {val}
                </span>
                <div
                  style={{
                    height: `${pct}%`,
                    background: isHi
                      ? 'linear-gradient(180deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)'
                      : 'linear-gradient(180deg, color-mix(in srgb, var(--text-primary) 24%, var(--bg-panel-alt)) 0%, color-mix(in srgb, var(--text-primary) 11%, var(--bg-panel-alt)) 100%)',
                    boxShadow: isHi
                      ? '0 8px 26px -4px color-mix(in srgb, var(--accent-primary) 48%, transparent)'
                      : undefined
                  }}
                  className="w-full rounded-t-xl rounded-b-[4px] transition-all duration-200"
                />
                <span
                  style={{ color: isHi ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                  className={`font-mono text-[10px] tabular-nums transition-opacity ${
                    isHi ? 'font-bold opacity-100' : 'opacity-45'
                  }`}
                >
                  [{i}]
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderMatrixStage = (frame: Extract<VizFrame, { kind: 'matrix' }>) => {
    const flat = frame.rows.flat();
    const minVal = flat.length ? Math.min(...flat) : 0;
    const maxVal = flat.length ? Math.max(...flat) : 1;
    const span = Math.max(1, maxVal - minVal);
    const [ar, ac] = frame.active;
    const colCount = frame.rows[0]?.length || 0;

    return (
      <div className="w-full h-full flex items-center justify-center p-5 overflow-auto">
        <div className="inline-block space-y-2">
          {/* Column Index Header */}
          {colCount > 0 && (
            <div className="flex items-center gap-2 pl-7">
              {Array.from({ length: colCount }, (_, c) => (
                <span
                  key={c}
                  style={{ color: c === ac ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                  className={`w-12 sm:w-14 text-center font-mono text-[10px] select-none transition-opacity ${
                    c === ac ? 'font-bold opacity-100' : 'opacity-40'
                  }`}
                >
                  c={c}
                </span>
              ))}
            </div>
          )}

          {frame.rows.map((row, r) => (
            <div key={r} className="flex items-center gap-2">
              <span
                style={{ color: r === ar ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                className={`w-5 text-right font-mono text-[10px] select-none transition-opacity ${
                  r === ar ? 'font-bold opacity-100' : 'opacity-40'
                }`}
              >
                {r}
              </span>
              {row.map((cell, c) => {
                const isActive = r === ar && c === ac;
                const intensity = Math.max(0.08, Math.min(0.42, ((cell - minVal) / span) * 0.36 + 0.08));
                return (
                  <div
                    key={c}
                    style={{
                      background: isActive
                        ? 'linear-gradient(135deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)'
                        : cell === 0
                          ? 'var(--bg-panel-alt)'
                          : `color-mix(in srgb, var(--accent-primary) ${Math.round(intensity * 100)}%, var(--bg-panel-alt))`,
                      color: isActive ? '#FFFFFF' : 'var(--text-primary)',
                      boxShadow: isActive
                        ? '0 10px 26px -6px color-mix(in srgb, var(--accent-primary) 58%, transparent)'
                        : '0 6px 16px -12px rgba(0, 0, 0, 0.45)'
                    }}
                    className={`w-12 h-11 sm:w-14 sm:h-12 rounded-[14px] font-mono text-[13px] font-bold flex items-center justify-center tabular-nums transition-all duration-200 ${
                      isActive ? 'scale-105' : ''
                    }`}
                  >
                    {cell}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderGraphStage = (frame: Extract<VizFrame, { kind: 'graph' }>) => {
    const nodes: number[] = [];
    for (let u = frame.startIdx; u < frame.n; u++) nodes.push(u);
    const count = Math.max(1, nodes.length);
    const cx = 320;
    const cy = 172;
    const radius = Math.min(126, 70 + count * 8);

    const pos = new Map<number, { x: number; y: number }>();
    nodes.forEach((u, idx) => {
      const angle = -Math.PI / 2 + (idx / count) * Math.PI * 2;
      pos.set(u, {
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius
      });
    });

    const drawnEdges = new Set<string>();

    return (
      <div className="w-full h-full flex items-center justify-center p-2">
        <svg viewBox="0 0 640 355" className="w-full h-full max-h-[345px]">
          <defs>
            <radialGradient id="vizActiveNodeAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.45" />
              <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0" />
            </radialGradient>
          </defs>

          {frame.edges.map((e, idx) => {
            const u = e[0];
            const v = e[1];
            const w = e.length === 3 ? e[2] : null;
            const key = u < v ? `${u}-${v}-${w}` : `${v}-${u}-${w}`;
            if (w === null && drawnEdges.has(key)) return null;
            drawnEdges.add(key);

            const p1 = pos.get(u);
            const p2 = pos.get(v);
            if (!p1 || !p2) return null;
            const touchesActive = u === frame.active || v === frame.active;
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            return (
              <g key={idx}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={touchesActive ? 'var(--accent-primary)' : 'currentColor'}
                  strokeOpacity={touchesActive ? 0.9 : 0.18}
                  strokeWidth={touchesActive ? 2.6 : 1.6}
                  strokeLinecap="round"
                />
                {w !== null && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect
                      x={-13}
                      y={-9}
                      width={26}
                      height={18}
                      rx={9}
                      fill="var(--bg-panel)"
                    />
                    <text
                      y={3.5}
                      textAnchor="middle"
                      fill={touchesActive ? 'var(--accent-primary)' : 'var(--text-secondary)'}
                      fontSize="10"
                      fontWeight="700"
                      fontFamily="monospace"
                    >
                      {w}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {nodes.map((u) => {
            const p = pos.get(u);
            if (!p) return null;
            const d = u < frame.dist.length ? frame.dist[u] : -1;
            const isActive = u === frame.active;
            const visited = d >= 0;
            return (
              <g key={u}>
                {isActive && (
                  <circle cx={p.x} cy={p.y} r={34} fill="url(#vizActiveNodeAura)" />
                )}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={20}
                  fill={
                    isActive
                      ? 'var(--accent-primary)'
                      : visited
                        ? 'rgba(16, 185, 129, 0.22)'
                        : 'var(--bg-panel-alt)'
                  }
                  stroke={isActive ? 'none' : visited ? '#34D399' : 'none'}
                  strokeWidth={visited && !isActive ? 1.8 : 0}
                />
                <text
                  x={p.x}
                  y={p.y + 4.5}
                  textAnchor="middle"
                  fill={isActive ? '#FFFFFF' : 'var(--text-primary)'}
                  fontSize="13.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {u}
                </text>
                <g transform={`translate(${p.x}, ${p.y + 32})`}>
                  <rect
                    x={-19}
                    y={-8.5}
                    width={38}
                    height={17}
                    rx={8.5}
                    fill={
                      isActive
                        ? 'color-mix(in srgb, var(--accent-primary) 22%, var(--bg-panel))'
                        : visited
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'var(--bg-panel-alt)'
                    }
                  />
                  <text
                    y={3}
                    textAnchor="middle"
                    fill={
                      isActive
                        ? 'var(--accent-primary)'
                        : visited
                          ? '#34D399'
                          : 'var(--text-secondary)'
                    }
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="monospace"
                    opacity={visited || isActive ? 1 : 0.65}
                  >
                    d={d >= 0 ? d : '∞'}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  const demoVisualMeta: Record<
    string,
    { accent: string; icon: React.ReactNode; preview: React.ReactNode }
  > = {
    sort: {
      accent: '#38BDF8',
      icon: <BarChart3 size={15} />,
      preview: (
        <div className="h-12 flex items-end justify-center gap-1.5 px-2 pt-2">
          {[38, 72, 52, 92, 64, 84].map((h, idx) => (
            <div
              key={idx}
              style={{
                height: `${h}%`,
                background:
                  idx === 2 || idx === 3
                    ? 'linear-gradient(180deg, #38BDF8 0%, #0EA5E9 100%)'
                    : 'color-mix(in srgb, var(--text-primary) 16%, var(--bg-panel))'
              }}
              className="flex-1 rounded-t-md"
            />
          ))}
        </div>
      )
    },
    'dp-grid': {
      accent: '#A78BFA',
      icon: <Grid3X3 size={15} />,
      preview: (
        <div className="h-12 grid grid-cols-4 gap-1 px-3 py-1">
          {[1, 4, 5, 7, 2, 9, 10, 14].map((v, idx) => (
            <div
              key={idx}
              style={{
                backgroundColor:
                  idx === 5
                    ? '#A78BFA'
                    : idx < 5
                      ? 'rgba(167, 139, 250, 0.22)'
                      : 'color-mix(in srgb, var(--text-primary) 10%, var(--bg-panel))',
                color: idx === 5 ? '#FFFFFF' : 'var(--text-secondary)'
              }}
              className="rounded-md flex items-center justify-center font-mono text-[9px] font-bold"
            >
              {v}
            </div>
          ))}
        </div>
      )
    },
    'bfs-graph': {
      accent: '#34D399',
      icon: <Share2 size={15} />,
      preview: (
        <svg viewBox="0 0 120 48" className="w-full h-12">
          <line x1="22" y1="24" x2="56" y2="12" stroke="#34D399" strokeOpacity="0.5" strokeWidth="1.6" />
          <line x1="22" y1="24" x2="56" y2="36" stroke="#34D399" strokeOpacity="0.5" strokeWidth="1.6" />
          <line x1="56" y1="12" x2="96" y2="24" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.4" />
          <line x1="56" y1="36" x2="96" y2="24" stroke="#34D399" strokeOpacity="0.7" strokeWidth="1.8" />
          <circle cx="22" cy="24" r="6.5" fill="rgba(52, 211, 153, 0.28)" stroke="#34D399" strokeWidth="1.5" />
          <circle cx="56" cy="12" r="6.5" fill="rgba(52, 211, 153, 0.28)" stroke="#34D399" strokeWidth="1.5" />
          <circle cx="56" cy="36" r="7.5" fill="#10B981" />
          <circle cx="96" cy="24" r="6.5" fill="var(--bg-panel)" />
        </svg>
      )
    }
  };

  const quickHelpers = [
    'viz_array(a, i, j, "step");',
    'viz_matrix(dp, r, c, "dp");',
    'viz_graph(adj, dist, u, "bfs");'
  ];

  const frameKindLabel =
    currentFrame?.kind === 'array'
      ? 'Array'
      : currentFrame?.kind === 'matrix'
        ? 'Matrix 2D'
        : currentFrame?.kind === 'graph'
          ? 'Graph'
          : null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[112] bg-black/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 ios-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background:
            'radial-gradient(440px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 15%, transparent), transparent 68%), radial-gradient(360px circle at 92% 4%, rgba(167, 139, 250, 0.12), transparent 66%), var(--bg-panel)',
          color: 'var(--text-primary)',
          boxShadow: '0 34px 92px -20px rgba(0, 0, 0, 0.68)'
        }}
        className="w-full max-w-[840px] max-h-[88vh] rounded-[28px] flex flex-col overflow-hidden arena-modal-bloom"
      >
        {/* Borderless Sculpted Header */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              style={{
                background:
                  'radial-gradient(36px circle at 30% 20%, color-mix(in srgb, var(--accent-primary) 30%, transparent), transparent 75%), var(--bg-panel-alt)',
                color: 'var(--accent-primary)',
                boxShadow: '0 10px 24px -12px rgba(0, 0, 0, 0.45)'
              }}
              className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0"
            >
              <Activity size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-[16px] font-bold tracking-[-0.02em] truncate">
                  C++ Algorithm Visualizer
                </h3>
                {frameKindLabel && (
                  <span
                    style={{
                      backgroundColor:
                        'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                      color: 'var(--accent-primary)'
                    }}
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0"
                  >
                    {frameKindLabel}
                  </span>
                )}
              </div>
              <div
                className="hidden sm:flex items-center gap-1.5 mt-0.5 text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="font-mono opacity-85">#include &quot;viz.h&quot;</span>
                <span className="opacity-35">·</span>
                <span className="opacity-75 truncate">
                  {pick(
                    'Mô phỏng mảng, bảng DP 2D và đồ thị trực quan từng bước',
                    'Step-by-step Array, 2D DP Matrix & Graph playback'
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onAskAiAddViz && (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onClose();
                  onAskAiAddViz();
                }}
                style={{
                  backgroundColor:
                    'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                  color: 'var(--accent-primary)'
                }}
                className="arena-sheen-card h-8 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
              >
                <Sparkles size={12.5} />
                <span>{pick('AI tự gắn viz.h', 'AI Add viz.h')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-8 h-8 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
              aria-label={pick('Đóng', 'Close')}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Stage Area */}
        {frames.length === 0 ? (
          <div className="px-5 pb-5 pt-1 space-y-4 overflow-y-auto no-scrollbar">
            {/* Concise Intro Banner (Borderless Tonal) */}
            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="rounded-[20px] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <h4 className="text-[14px] font-bold tracking-tight">
                  {pick(
                    'Xem thuật toán C++ chạy sống động từng bước',
                    'Watch your C++ algorithms animate frame by frame'
                  )}
                </h4>
                <p
                  className="text-[12px] leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {pick(
                    'Mở nhanh 1 trong 3 bài mẫu bên dưới để chạy thử ngay, hoặc bấm "AI tự gắn viz.h" để AI chèn lệnh vẽ vào bài hiện tại.',
                    'Launch one of 3 interactive demos below, or click "AI Add viz.h" to instrument your active C++ file.'
                  )}
                </p>
              </div>
            </div>

            {/* 3 Visual Borderless Bento Demo Cards */}
            {onCreateVizDemo && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {VIZ_DEMOS.map((demo, idx) => {
                  const visual = demoVisualMeta[demo.id];
                  return (
                    <button
                      key={demo.id}
                      type="button"
                      onClick={async () => {
                        hapticLight();
                        await onCreateVizDemo(demo.fileName, demo.code);
                        onClose();
                      }}
                      style={{
                        background: `radial-gradient(170px circle at 14% 0%, color-mix(in srgb, ${visual.accent} 18%, transparent), transparent 74%), var(--bg-panel-alt)`,
                        boxShadow: '0 14px 30px -18px rgba(0, 0, 0, 0.5)',
                        animationDelay: `${idx * 45}ms`
                      }}
                      className="arena-card-rise arena-sheen-card group rounded-[22px] p-4 text-left flex flex-col justify-between gap-3 hover:-translate-y-1 hover:brightness-110 active:scale-[0.98] transition-all duration-300 overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          style={{
                            backgroundColor: `color-mix(in srgb, ${visual.accent} 18%, var(--bg-panel))`,
                            color: visual.accent
                          }}
                          className="w-8 h-8 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform"
                        >
                          {visual.icon}
                        </span>
                        <span
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))',
                            color: visual.accent
                          }}
                          className="px-2 py-0.5 rounded-full font-mono text-[10px] font-bold"
                        >
                          {demo.kindTag}
                        </span>
                      </div>

                      {/* Mini Graphic Preview */}
                      <div
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
                        }}
                        className="rounded-[14px] py-2 px-1"
                      >
                        {visual.preview}
                      </div>

                      <div className="space-y-1">
                        <div className="text-[13.5px] font-bold tracking-tight truncate">
                          {pick(demo.labelVi, demo.labelEn)}
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-[10.5px] font-mono opacity-65 truncate"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {demo.fileName}
                          </span>
                          <span
                            style={{ color: visual.accent }}
                            className="text-[11px] font-bold inline-flex items-center gap-0.5 shrink-0"
                          >
                            {pick('Chạy', 'Run')}
                            <ArrowUpRight
                              size={12}
                              className="group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                            />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 1-Click Copy Quick Helper Strip */}
            <div className="space-y-1.5">
              <div
                className="text-[10.5px] font-semibold uppercase tracking-wider px-1 opacity-60"
                style={{ color: 'var(--text-secondary)' }}
              >
                {pick('Cú pháp gọi nhanh (bấm để sao chép)', 'Quick syntax (click to copy)')}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {quickHelpers.map((snippet) => {
                  const copied = copiedSnippet === snippet;
                  return (
                    <button
                      key={snippet}
                      type="button"
                      onClick={() => void handleCopyHelper(snippet)}
                      style={{
                        backgroundColor: copied
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'var(--bg-panel-alt)',
                        color: copied ? '#34D399' : 'var(--text-primary)'
                      }}
                      className="h-8 px-3 rounded-full font-mono text-[11px] inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <span>{snippet}</span>
                      {copied ? (
                        <Check size={11.5} className="shrink-0" />
                      ) : (
                        <Copy size={11} className="shrink-0 opacity-50" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Floating Caption Pill Bar */}
            <div className="px-5 pb-2.5 flex items-center justify-between gap-2.5 shrink-0">
              <div
                style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                className="flex-1 min-w-0 px-3.5 py-2 rounded-[14px] flex items-center justify-between gap-3"
              >
                <span className="text-[12.5px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {currentFrame?.label || pick('Khung hình mô phỏng', 'Visualization Frame')}
                </span>
                <span
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 60%, var(--bg-panel))',
                    color: 'var(--accent-primary)'
                  }}
                  className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold tabular-nums shrink-0"
                >
                  {index + 1} / {frames.length}
                </span>
              </div>
            </div>

            {/* Main Borderless Spotlight Visualization Canvas */}
            <div
              style={{
                background:
                  'radial-gradient(380px circle at 50% 45%, color-mix(in srgb, var(--accent-primary) 9%, transparent), transparent 72%), color-mix(in srgb, var(--bg-canvas) 85%, var(--bg-panel))'
              }}
              className="mx-5 rounded-[22px] min-h-[290px] sm:min-h-[345px] flex-1 flex items-center justify-center overflow-hidden"
            >
              {currentFrame?.kind === 'array' && renderArrayStage(currentFrame)}
              {currentFrame?.kind === 'matrix' && renderMatrixStage(currentFrame)}
              {currentFrame?.kind === 'graph' && renderGraphStage(currentFrame)}
            </div>

            {/* Floating Borderless Playback Dock */}
            <div className="px-5 py-4 shrink-0">
              <div
                style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                className="rounded-[20px] p-3.5 space-y-3"
              >
                {/* Custom Glowing Scrubber Track */}
                <div className="relative h-5 flex items-center">
                  <div
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 70%, transparent)'
                    }}
                    className="w-full h-2 rounded-full overflow-hidden"
                  >
                    <div
                      style={{
                        width: `${progressPct}%`,
                        background:
                          'linear-gradient(90deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)',
                        boxShadow: '0 0 12px var(--accent-glow)'
                      }}
                      className="h-full rounded-full transition-all duration-150"
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, frames.length - 1)}
                    value={index}
                    onChange={(e) => {
                      setPlaying(false);
                      setIndex(Number(e.target.value));
                    }}
                    aria-label={pick('Thanh tua bước thuật toán', 'Algorithm timeline scrubber')}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between gap-2.5 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setPlaying(false);
                        setIndex(0);
                      }}
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))',
                        color: 'var(--text-secondary)'
                      }}
                      className="w-9 h-9 rounded-full hover:text-[var(--text-primary)] active:scale-90 flex items-center justify-center transition-all"
                      title={pick('Về bước đầu', 'Reset')}
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setPlaying(false);
                        setIndex((i) => Math.max(0, i - 1));
                      }}
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))',
                        color: 'var(--text-secondary)'
                      }}
                      className="w-9 h-9 rounded-full hover:text-[var(--text-primary)] active:scale-90 flex items-center justify-center transition-all"
                      title={pick('Lùi 1 bước (←)', 'Prev Step (←)')}
                    >
                      <SkipBack size={14.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        if (index >= frames.length - 1) setIndex(0);
                        setPlaying((p) => !p);
                      }}
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: '#FFFFFF',
                        boxShadow: '0 10px 24px -10px var(--accent-glow)'
                      }}
                      className="arena-sheen-card h-9 px-5 rounded-full text-[12.5px] font-bold inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
                    >
                      {playing ? (
                        <Pause size={13.5} fill="currentColor" />
                      ) : (
                        <Play size={13.5} fill="currentColor" />
                      )}
                      <span>{playing ? pick('Tạm dừng', 'Pause') : pick('Phát', 'Play')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setPlaying(false);
                        setIndex((i) => Math.min(frames.length - 1, i + 1));
                      }}
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))',
                        color: 'var(--text-secondary)'
                      }}
                      className="w-9 h-9 rounded-full hover:text-[var(--text-primary)] active:scale-90 flex items-center justify-center transition-all"
                      title={pick('Tiến 1 bước (→)', 'Next Step (→)')}
                    >
                      <SkipForward size={14.5} />
                    </button>
                  </div>

                  {/* Speed Segmented Pill */}
                  <div className="flex items-center gap-2.5">
                    <span
                      className="hidden md:inline text-[10.5px] font-mono opacity-50"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Space · ← →
                    </span>
                    <div
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
                      }}
                      className="p-0.5 rounded-full inline-flex items-center gap-0.5"
                    >
                      {SPEEDS.map((s) => {
                        const active = speed === s;
                        return (
                          <button
                            key={s}
                            type="button"
                            onClick={() => {
                              hapticLight();
                              setSpeed(s);
                            }}
                            style={
                              active
                                ? {
                                    backgroundColor: 'var(--accent-primary)',
                                    color: '#FFFFFF',
                                    boxShadow: '0 4px 12px -4px var(--accent-glow)'
                                  }
                                : { color: 'var(--text-secondary)' }
                            }
                            className="h-7 px-2.5 rounded-full font-mono text-[11px] font-bold transition-all"
                          >
                            {s}x
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default CppVisualizerModal;
