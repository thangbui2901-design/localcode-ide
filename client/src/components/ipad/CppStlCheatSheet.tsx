import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  Copy,
  Check,
  ArrowDownToLine,
  BookOpen,
  Lightbulb,
  Gauge
} from 'lucide-react';
import { hapticLight } from '../../utils/iosNative';
import { useI18n } from '../../utils/i18n';

interface CppStlCheatSheetProps {
  open: boolean;
  onClose: () => void;
  onInsertCode?: (code: string) => void;
}

type StlGroup = 'container' | 'assoc' | 'algo' | 'debug';

interface ComplexityRow {
  op: string;
  cost: string;
  tone?: 'fast' | 'mid' | 'slow';
}

interface StlItem {
  id: string;
  name: string;
  shortName: string;
  header: string;
  group: StlGroup;
  summaryVi: string;
  summaryEn: string;
  complexities: ComplexityRow[];
  noteVi?: string;
  noteEn?: string;
  code: string;
}

const GROUP_ORDER: Array<{ id: StlGroup; labelVi: string; labelEn: string; accent: string }> = [
  { id: 'container', labelVi: 'Chuỗi & Hàng đợi', labelEn: 'Sequences & Heaps', accent: '#38BDF8' },
  { id: 'assoc', labelVi: 'Cây & Bảng băm', labelEn: 'Trees & Hash Maps', accent: '#A78BFA' },
  { id: 'algo', labelVi: 'Thuật toán chuẩn', labelEn: 'Algorithms & Math', accent: '#34D399' },
  { id: 'debug', labelVi: 'Gỡ lỗi cục bộ', labelEn: 'Local Debugging', accent: '#F59E0B' }
];

const STL_ITEMS: StlItem[] = [
  {
    id: 'vector',
    name: 'vector<T>',
    shortName: 'vector',
    header: '<vector>',
    group: 'container',
    summaryVi:
      'Mảng động liên tiếp trong bộ nhớ. Nên ưu tiên dùng thay mảng C thuần để truyền hàm, gán kích thước và tránh lỗi bộ nhớ.',
    summaryEn:
      'Contiguous dynamic array. Prefer over raw C arrays for safe sizing, passing, and STL compatibility.',
    complexities: [
      { op: 'a[i], a.back()', cost: 'O(1)', tone: 'fast' },
      { op: 'push_back / pop_back', cost: 'O(1) amortized', tone: 'fast' },
      { op: 'insert / erase giữa mảng', cost: 'O(N)', tone: 'slow' }
    ],
    noteVi: 'Nếu biết trước kích thước N lớn, gọi a.reserve(N) để tránh cấp phát lại nhiều lần.',
    noteEn: 'Call a.reserve(N) upfront for large inputs to avoid repeated reallocations.',
    code: `vector<int> a(n, 0);                 // n phần tử = 0
vector<vector<int>> adj(n + 1);      // danh sách kề đồ thị
a.reserve(n);                        // cấp phát trước bộ nhớ
a.push_back(x);                      // thêm cuối O(1)
a.assign(n, -1);                     // đặt lại toàn bộ = -1`
  },
  {
    id: 'priority-queue',
    name: 'priority_queue',
    shortName: 'priority_queue',
    header: '<queue>',
    group: 'container',
    summaryVi:
      'Binary Heap cho Dijkstra, Prim, Greedy và truy vấn phần tử lớn nhất / nhỏ nhất liên tục.',
    summaryEn: 'Binary heap for Dijkstra, Prim, greedy algorithms, and streaming top-K queries.',
    complexities: [
      { op: 'top()', cost: 'O(1)', tone: 'fast' },
      { op: 'push() / pop()', cost: 'O(log N)', tone: 'mid' }
    ],
    noteVi: 'Mặc định là Max-Heap. Để tạo Min-Heap (như trong Dijkstra), bắt buộc truyền greater<T>.',
    noteEn: 'Defaults to Max-Heap. Pass greater<T> for a Min-Heap (e.g. Dijkstra).',
    code: `// Max-Heap (mặc định)
priority_queue<int> maxHeap;

// Min-Heap cho Dijkstra
using pii = pair<long long, int>;
priority_queue<pii, vector<pii>, greater<pii>> minHeap;
minHeap.push({0, start});
auto [d, u] = minHeap.top();
minHeap.pop();`
  },
  {
    id: 'deque-stack-queue',
    name: 'deque · stack · queue',
    shortName: 'deque / stack',
    header: '<deque>, <stack>, <queue>',
    group: 'container',
    summaryVi:
      'queue cho BFS chuẩn, stack cho ngoặc & Monotonic Stack, deque cho 0-1 BFS và Sliding Window Min/Max.',
    summaryEn:
      'queue for BFS, stack for monotonic stack, deque for 0-1 BFS and sliding window min/max.',
    complexities: [
      { op: 'push / pop 2 đầu', cost: 'O(1)', tone: 'fast' },
      { op: 'deque[i]', cost: 'O(1)', tone: 'fast' }
    ],
    code: `deque<int> dq; // Sliding Window Min độ dài k
for (int i = 0; i < n; ++i) {
    while (!dq.empty() && a[dq.back()] >= a[i]) dq.pop_back();
    dq.push_back(i);
    if (dq.front() <= i - k) dq.pop_front();
    // Min đoạn [i-k+1 .. i] là a[dq.front()]
}`
  },
  {
    id: 'bitset',
    name: 'bitset<N>',
    shortName: 'bitset',
    header: '<bitset>',
    group: 'container',
    summaryVi:
      'Mảng bit cố định kích thước tại compile-time, tăng tốc DP Subset Sum và phép toán tập hợp gấp 64 lần.',
    summaryEn:
      'Compile-time bit array providing a 64x speedup for subset-sum DP and dense bitmask operations.',
    complexities: [
      { op: 'dp |= (dp << w)', cost: 'O(N / 64)', tone: 'fast' },
      { op: 'count() / any()', cost: 'O(N / 64)', tone: 'fast' }
    ],
    code: `bitset<100005> dp;
dp[0] = 1;
for (int w : weights) {
    dp |= (dp << w);     // Subset Sum trong O(N * S / 64)
}
bool ok = dp[S];
int ones = dp.count();`
  },
  {
    id: 'set-multiset',
    name: 'set · multiset',
    shortName: 'set / multiset',
    header: '<set>',
    group: 'assoc',
    summaryVi:
      'Cây đỏ-đen luôn giữ phần tử tăng dần, tìm kiếm / thêm / xóa đều O(log N). multiset cho phép trùng giá trị.',
    summaryEn:
      'Balanced Red-Black Tree keeping elements sorted with O(log N) updates and lookups.',
    complexities: [
      { op: 'insert / erase / find', cost: 'O(log N)', tone: 'mid' },
      { op: 's.lower_bound(x)', cost: 'O(log N)', tone: 'mid' },
      { op: 'std::lower_bound(s...)', cost: 'O(N) — tránh dùng!', tone: 'slow' }
    ],
    noteVi:
      'ms.erase(x) xóa HẾT mọi bản sao của x. Muốn xóa đúng 1 bản sao phải truyền iterator: ms.erase(ms.find(x)).',
    noteEn:
      'ms.erase(x) deletes ALL occurrences. Pass an iterator ms.erase(ms.find(x)) to erase only one.',
    code: `multiset<int> ms = {5, 5, 8};
auto it = ms.lower_bound(5);         // O(log N) — đầu tiên >= 5
if (it != ms.end()) ms.erase(it);    // chỉ xóa ĐÚNG 1 phần tử
int mn = *ms.begin();
int mx = *ms.rbegin();`
  },
  {
    id: 'map-umap',
    name: 'map · unordered_map',
    shortName: 'map / umap',
    header: '<map>, <unordered_map>',
    group: 'assoc',
    summaryVi:
      'Ánh xạ key → value cho đếm tần suất, nén tọa độ và lưu trạng thái DP.',
    summaryEn: 'Key-value maps for frequency counting, coordinate compression, and memoization.',
    complexities: [
      { op: 'map[k] / find', cost: 'O(log N)', tone: 'mid' },
      { op: 'unordered_map trung bình', cost: 'O(1)', tone: 'fast' },
      { op: 'unordered_map xấu nhất', cost: 'O(N) nếu bị hack hash', tone: 'slow' }
    ],
    noteVi:
      'Đọc mp[k] sẽ TỰ THÊM key k = 0 nếu chưa tồn tại. Kiểm tra tồn tại nên dùng mp.find(k) != mp.end().',
    noteEn:
      'Accessing mp[k] inserts key k = 0 if absent. Check presence with mp.find(k) != mp.end().',
    code: `map<long long, int> freq;
for (long long x : a) freq[x]++;

for (auto& [val, cnt] : freq) {
    // duyệt theo thứ tự key tăng dần
}
if (freq.find(target) != freq.end()) {
    // key có tồn tại
}`
  },
  {
    id: 'algorithm-sort',
    name: 'sort · lower_bound · unique',
    shortName: '<algorithm>',
    header: '<algorithm>',
    group: 'algo',
    summaryVi:
      'Các hàm cốt lõi của <algorithm> cho sắp xếp, nén tọa độ, đếm tần suất trên mảng đã sort và sinh hoán vị.',
    summaryEn:
      'Core <algorithm> helpers for sorting, coordinate compression, sorted range counting, and permutations.',
    complexities: [
      { op: 'sort()', cost: 'O(N log N)', tone: 'mid' },
      { op: 'lower_bound / upper_bound', cost: 'O(log N)', tone: 'mid' },
      { op: 'unique() / nth_element()', cost: 'O(N)', tone: 'fast' }
    ],
    noteVi: 'lower_bound (>= x) và upper_bound (> x) chỉ đúng khi đoạn dữ liệu đã sắp xếp tăng dần.',
    noteEn: 'lower_bound (>= x) and upper_bound (> x) require a sorted range.',
    code: `sort(a.begin(), a.end());

// Nén tọa độ (loại phần tử trùng)
vector<int> vals = a;
vals.erase(unique(vals.begin(), vals.end()), vals.end());
int id = lower_bound(vals.begin(), vals.end(), x) - vals.begin();

// Đếm số lượng x trong mảng đã sort
int cnt = upper_bound(a.begin(), a.end(), x)
        - lower_bound(a.begin(), a.end(), x);`
  },
  {
    id: 'string-numeric',
    name: 'gcd · lcm · iota · accumulate',
    shortName: '<numeric>',
    header: '<numeric>, <string>',
    group: 'algo',
    summaryVi: 'Các hàm số học chuẩn C++17 rút gọn vòng lặp và tránh viết tay công thức cơ bản.',
    summaryEn: 'Standard C++17 numeric helpers to keep contest solutions clean and bug-free.',
    complexities: [
      { op: 'gcd(a, b) / lcm(a, b)', cost: 'O(log min(a, b))', tone: 'fast' },
      { op: 'accumulate / iota', cost: 'O(N)', tone: 'fast' }
    ],
    noteVi: 'Luôn viết 0LL trong accumulate(a.begin(), a.end(), 0LL) để không bị tràn int 32-bit.',
    noteEn: 'Always pass 0LL (not 0) to accumulate() to prevent 32-bit integer overflow.',
    code: `long long sum = accumulate(a.begin(), a.end(), 0LL);
long long g = std::gcd(a, b);
long long l = std::lcm(a, b);

vector<int> perm(n);
iota(perm.begin(), perm.end(), 1); // 1, 2, ..., n`
  },
  {
    id: 'debug-h',
    name: '#include "debug.h"',
    shortName: 'debug.h · dbg()',
    header: '"debug.h" (built-in)',
    group: 'debug',
    summaryVi:
      'Header ảo dựng sẵn trong Code With You. In đẹp mọi STL (vector, mảng 2D, map, set, pair, pq) ra kênh DBG màu tím riêng.',
    summaryEn:
      'Built-in virtual header in Code With You. Pretty-prints STL containers to the violet DBG channel.',
    complexities: [
      { op: 'Khi bật -DLOCAL', cost: 'In ra stderr [DBG]', tone: 'mid' },
      { op: 'Khi tắt / Run Tests', cost: 'O(0) — bỏ qua hoàn toàn', tone: 'fast' }
    ],
    noteVi: 'Bật/tắt nhanh bằng nút -DLOCAL ở thanh Console. Không bao giờ làm bẩn stdout khi chấm Test OJ.',
    noteEn: 'Toggle via -DLOCAL in the Console bar. Automatically stripped during OJ Test Judging.',
    code: `#include <bits/stdc++.h>
#include "debug.h"
using namespace std;

int main() {
    vector<int> a = {3, 1, 4, 1, 5};
    map<string, int> mp = {{"a", 2}, {"b", 5}};
    dbg(a, mp);          // in vector & map kèm số dòng
    int raw[4] = {2, 4, 6, 8};
    dbg_arr(raw, 4);     // in mảng C thuần
}`
  }
];

const CPP_KEYWORDS = new Set([
  'int',
  'long',
  'bool',
  'char',
  'void',
  'auto',
  'const',
  'using',
  'namespace',
  'for',
  'while',
  'if',
  'else',
  'return',
  'struct',
  'true',
  'false'
]);

const CPP_TYPES = new Set([
  'vector',
  'string',
  'map',
  'unordered_map',
  'set',
  'multiset',
  'unordered_set',
  'deque',
  'stack',
  'queue',
  'priority_queue',
  'pair',
  'tuple',
  'bitset',
  'greater',
  'std',
  'pii'
]);

const CPP_TOKEN_RE =
  /(\/\/[^\n]*|^\s*#\w+(?:\s+(?:<[^>]+>|"[^"]+"))?|"[^"\\]*(?:\\.[^"\\]*)*"|'[^'\\]*(?:\\.[^'\\]*)*'|\b\d+(?:LL|ULL|U|L)?\b|\b[A-Za-z_]\w*\b)/gm;

function renderHighlightedCpp(code: string): React.ReactNode {
  const lines = code.split('\n');
  return lines.map((line, lineIdx) => {
    const parts: React.ReactNode[] = [];
    let last = 0;
    CPP_TOKEN_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    let k = 0;

    while ((m = CPP_TOKEN_RE.exec(line)) !== null) {
      if (m.index > last) {
        parts.push(line.slice(last, m.index));
      }
      const tok = m[0];
      if (tok.startsWith('//')) {
        parts.push(
          <span key={k++} style={{ color: 'var(--text-secondary)', opacity: 0.62 }} className="italic">
            {tok}
          </span>
        );
      } else if (tok.trimStart().startsWith('#')) {
        parts.push(
          <span key={k++} className="text-rose-400">
            {tok}
          </span>
        );
      } else if (tok.startsWith('"') || tok.startsWith("'")) {
        parts.push(
          <span key={k++} className="text-emerald-400">
            {tok}
          </span>
        );
      } else if (/^\d/.test(tok)) {
        parts.push(
          <span key={k++} className="text-amber-400">
            {tok}
          </span>
        );
      } else if (CPP_KEYWORDS.has(tok)) {
        parts.push(
          <span key={k++} className="text-violet-400 font-medium">
            {tok}
          </span>
        );
      } else if (CPP_TYPES.has(tok)) {
        parts.push(
          <span key={k++} className="text-sky-400">
            {tok}
          </span>
        );
      } else {
        parts.push(tok);
      }
      last = m.index + tok.length;
    }

    if (last < line.length) {
      parts.push(line.slice(last));
    }

    return (
      <div key={lineIdx} className="table-row">
        <span
          style={{ color: 'var(--text-secondary)' }}
          className="table-cell pr-4 text-right select-none opacity-35 text-[11px] w-7"
        >
          {lineIdx + 1}
        </span>
        <span className="table-cell whitespace-pre">{parts.length > 0 ? parts : ' '}</span>
      </div>
    );
  });
}

export const CppStlCheatSheet: React.FC<CppStlCheatSheetProps> = ({
  open,
  onClose,
  onInsertCode
}) => {
  const { pick } = useI18n();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(STL_ITEMS[0].id);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return STL_ITEMS;
    return STL_ITEMS.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.header.toLowerCase().includes(q) ||
        item.summaryVi.toLowerCase().includes(q) ||
        item.summaryEn.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [query]);

  const activeItem = useMemo(() => {
    return filtered.find((i) => i.id === selectedId) || filtered[0] || STL_ITEMS[0];
  }, [filtered, selectedId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      hapticLight();
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const activeGroupMeta =
    GROUP_ORDER.find((g) => g.id === activeItem.group) || GROUP_ORDER[0];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 ios-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: `radial-gradient(420px circle at 82% 0%, color-mix(in srgb, ${activeGroupMeta.accent} 14%, transparent), transparent 68%), radial-gradient(300px circle at 10% 100%, color-mix(in srgb, var(--accent-primary) 10%, transparent), transparent 68%), var(--bg-panel)`,
          color: 'var(--text-primary)',
          boxShadow: '0 34px 92px -20px rgba(0, 0, 0, 0.68)'
        }}
        className="w-full max-w-[860px] h-[min(630px,88vh)] rounded-[28px] flex flex-col sm:flex-row overflow-hidden arena-modal-bloom"
      >
        {/* LEFT RECESSED BORDERLESS SIDEBAR */}
        <aside
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 54%, var(--bg-panel))'
          }}
          className="sm:w-[248px] shrink-0 flex flex-col"
        >
          {/* Sidebar Brand + Search Pill */}
          <div className="p-3.5 pb-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))',
                    color: 'var(--accent-primary)'
                  }}
                  className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                >
                  <BookOpen size={14} />
                </span>
                <span className="text-[13.5px] font-bold tracking-tight truncate">
                  C++ STL Guide
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                className="sm:hidden w-8 h-8 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-90 transition-all shrink-0"
                aria-label={pick('Đóng', 'Close')}
              >
                <X size={15} />
              </button>
            </div>

            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="h-9 px-3 rounded-full flex items-center gap-2"
            >
              <Search
                size={13}
                style={{ color: 'var(--text-secondary)' }}
                className="shrink-0 opacity-65"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={pick('Tìm vector, map, sort...', 'Filter vector, map, sort...')}
                style={{ color: 'var(--text-primary)' }}
                className="flex-1 min-w-0 bg-transparent text-[12px] outline-none placeholder:opacity-50"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  style={{ color: 'var(--text-secondary)' }}
                  className="hover:text-[var(--text-primary)]"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          {/* Mobile Horizontal Pills */}
          <div className="flex sm:hidden items-center gap-1.5 px-3.5 pb-3 overflow-x-auto no-scrollbar">
            {filtered.map((item) => {
              const active = item.id === activeItem.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setSelectedId(item.id);
                  }}
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-primary)',
                          color: '#FFFFFF',
                          boxShadow: '0 6px 16px -6px var(--accent-glow)'
                        }
                      : {
                          backgroundColor: 'var(--bg-panel-alt)',
                          color: 'var(--text-secondary)'
                        }
                  }
                  className="h-7 px-3 rounded-full font-mono text-[11px] font-semibold shrink-0 transition-all"
                >
                  {item.shortName}
                </button>
              );
            })}
          </div>

          {/* Desktop / iPad Borderless Tonal Sidebar List */}
          <nav className="hidden sm:block flex-1 min-h-0 overflow-y-auto no-scrollbar px-2.5 pb-3 space-y-3.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-8 text-[12px] text-center opacity-60">
                {pick('Không tìm thấy mục phù hợp', 'No matching STL topic')}
              </div>
            ) : (
              GROUP_ORDER.map((group) => {
                const items = filtered.filter((i) => i.group === group.id);
                if (items.length === 0) return null;
                return (
                  <div key={group.id} className="space-y-1">
                    <div
                      style={{ color: 'var(--text-secondary)' }}
                      className="px-2.5 pt-1 pb-0.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider opacity-65"
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: group.accent }}
                      />
                      <span className="truncate">{pick(group.labelVi, group.labelEn)}</span>
                    </div>
                    {items.map((item) => {
                      const active = item.id === activeItem.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            hapticLight();
                            setSelectedId(item.id);
                          }}
                          style={
                            active
                              ? {
                                  background: `radial-gradient(120px circle at 8% 50%, color-mix(in srgb, ${group.accent} 22%, transparent), transparent 72%), var(--bg-panel-alt)`,
                                  color: 'var(--text-primary)',
                                  boxShadow: '0 8px 20px -14px rgba(0, 0, 0, 0.55)'
                                }
                              : { color: 'var(--text-secondary)' }
                          }
                          className="w-full px-3 py-2 rounded-[14px] text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all"
                        >
                          <span
                            className={`font-mono text-[12px] truncate ${
                              active ? 'font-bold' : 'font-medium'
                            }`}
                          >
                            {item.shortName}
                          </span>
                          <span
                            style={{
                              color: active ? group.accent : 'var(--text-secondary)'
                            }}
                            className="text-[10px] font-mono opacity-75 shrink-0"
                          >
                            {item.header.split(',')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </nav>

          {/* Subtle Borderless Footer */}
          <div
            style={{ color: 'var(--text-secondary)' }}
            className="hidden sm:flex px-4 py-3 items-center justify-between text-[10.5px] opacity-60"
          >
            <span>C++17 / 20 STL</span>
            <span
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="px-2 py-0.5 rounded-full font-mono text-[9.5px]"
            >
              ESC
            </span>
          </div>
        </aside>

        {/* RIGHT BORDERLESS READING PANE */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col">
          {/* Sculpted Top Header */}
          <div className="px-5 sm:px-6 pt-5 pb-3 flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  className="text-[18px] font-mono font-bold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeItem.name}
                </h3>
                <span
                  style={{
                    backgroundColor: `color-mix(in srgb, ${activeGroupMeta.accent} 16%, var(--bg-panel-alt))`,
                    color: activeGroupMeta.accent
                  }}
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold"
                >
                  #include {activeItem.header}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy(activeItem.id, activeItem.code)}
                style={{
                  backgroundColor:
                    copiedId === activeItem.id
                      ? 'rgba(16, 185, 129, 0.16)'
                      : 'var(--bg-panel-alt)',
                  color: copiedId === activeItem.id ? '#34D399' : 'var(--text-secondary)'
                }}
                className="h-8 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] active:scale-95 transition-all"
              >
                {copiedId === activeItem.id ? <Check size={12.5} /> : <Copy size={12.5} />}
                <span>
                  {copiedId === activeItem.id ? pick('Đã chép', 'Copied') : pick('Chép', 'Copy')}
                </span>
              </button>

              {onInsertCode && (
                <button
                  type="button"
                  onClick={() => {
                    onInsertCode(activeItem.code);
                    hapticLight();
                    onClose();
                  }}
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: '#FFFFFF',
                    boxShadow: '0 8px 22px -8px var(--accent-glow)'
                  }}
                  className="arena-sheen-card h-8 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
                >
                  <ArrowDownToLine size={12.5} />
                  <span>{pick('Chèn code', 'Insert')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                className="hidden sm:flex w-8 h-8 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 items-center justify-center ml-0.5 transition-all"
                aria-label={pick('Đóng', 'Close')}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Reading Body */}
          <div
            key={activeItem.id}
            className="arena-problem-swap flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 sm:px-6 pb-6 pt-1 space-y-4"
          >
            {/* Concise Description */}
            <p
              className="text-[13px] leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {pick(activeItem.summaryVi, activeItem.summaryEn)}
            </p>

            {/* Borderless Big-O Complexity Cards */}
            <div className="space-y-2">
              <div
                style={{ color: 'var(--text-secondary)' }}
                className="text-[10.5px] font-bold uppercase tracking-wider flex items-center gap-1.5 opacity-65"
              >
                <Gauge size={12} style={{ color: activeGroupMeta.accent }} />
                <span>{pick('Độ phức tạp thao tác', 'Time Complexity')}</span>
              </div>
              <div className="space-y-1.5">
                {activeItem.complexities.map((row, idx) => (
                  <div
                    key={idx}
                    style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                    className="px-3.5 py-2.5 rounded-[14px] flex items-center justify-between gap-3 text-[12px]"
                  >
                    <span className="font-mono font-medium" style={{ color: 'var(--text-primary)' }}>
                      {row.op}
                    </span>
                    <span
                      style={{
                        backgroundColor:
                          row.tone === 'fast'
                            ? 'rgba(16, 185, 129, 0.14)'
                            : row.tone === 'slow'
                              ? 'rgba(244, 63, 94, 0.14)'
                              : 'rgba(56, 189, 248, 0.14)',
                        color:
                          row.tone === 'fast'
                            ? '#34D399'
                            : row.tone === 'slow'
                              ? '#FB7185'
                              : '#38BDF8'
                      }}
                      className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold shrink-0"
                    >
                      {row.cost}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Borderless Syntax-Highlighted C++ Code Window */}
            <div className="space-y-2">
              <div
                style={{ color: 'var(--text-secondary)' }}
                className="text-[10.5px] font-bold uppercase tracking-wider opacity-65"
              >
                {pick('Mẫu sử dụng chuẩn', 'Usage Example')}
              </div>
              <div
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 82%, var(--bg-panel-alt))',
                  boxShadow: '0 14px 32px -18px rgba(0, 0, 0, 0.55)'
                }}
                className="rounded-[20px] overflow-hidden select-text"
              >
                <div
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-panel-alt) 78%, transparent)'
                  }}
                  className="px-3.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-white/15" />
                    <span className="w-2 h-2 rounded-full bg-white/15" />
                    <span className="w-2 h-2 rounded-full bg-white/15" />
                    <span
                      className="ml-2 font-mono text-[10.5px] opacity-65"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {activeItem.shortName}.cpp
                    </span>
                  </div>
                  <span
                    className="font-mono text-[10px] uppercase tracking-wider opacity-50"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    C++17
                  </span>
                </div>

                <div className="px-4 py-3.5 overflow-x-auto">
                  <div
                    style={{ color: 'var(--text-primary)' }}
                    className="table w-full font-mono text-[12px] leading-[1.68]"
                  >
                    {renderHighlightedCpp(activeItem.code)}
                  </div>
                </div>
              </div>
            </div>

            {/* Borderless Pro Tip Callout */}
            {(activeItem.noteVi || activeItem.noteEn) && (
              <div
                style={{
                  background: `radial-gradient(200px circle at 0% 50%, color-mix(in srgb, ${activeGroupMeta.accent} 16%, transparent), transparent 72%), var(--bg-panel-alt)`
                }}
                className="rounded-[18px] p-3.5 flex items-start gap-3"
              >
                <span
                  style={{
                    backgroundColor: `color-mix(in srgb, ${activeGroupMeta.accent} 18%, var(--bg-panel))`,
                    color: activeGroupMeta.accent
                  }}
                  className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                >
                  <Lightbulb size={14} />
                </span>
                <div className="text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    {pick('Lưu ý thực chiến: ', 'Pro Tip: ')}
                  </span>
                  {pick(activeItem.noteVi || '', activeItem.noteEn || '')}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default CppStlCheatSheet;
