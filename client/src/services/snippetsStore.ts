export type SnippetLanguage = 'cpp' | 'python' | 'html' | 'css' | 'javascript' | 'all';

export interface CodeSnippet {
  id: string;
  prefix: string;
  title: string;
  description: string;
  language: SnippetLanguage;
  body: string;
  builtIn?: boolean;
}

const CUSTOM_STORAGE_KEY = 'codeide_custom_snippets_v1';

export const BUILTIN_SNIPPETS: CodeSnippet[] = [
  {
    id: 'builtin-cpp-fastio',
    prefix: 'fastio',
    title: 'C++ Fast I/O',
    description: 'Tăng tốc cin/cout chuẩn thi đấu (CP)',
    language: 'cpp',
    builtIn: true,
    body: [
      'ios::sync_with_stdio(false);',
      'cin.tie(nullptr);',
      '$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-cp',
    prefix: 'cptemplate',
    title: 'C++ Competitive Template',
    description: 'Khung bài thi đấu với bits/stdc++.h + multi-test',
    language: 'cpp',
    builtIn: true,
    body: [
      '#include <bits/stdc++.h>',
      'using namespace std;',
      '',
      'void solve() {',
      '    $0',
      '}',
      '',
      'int main() {',
      '    ios::sync_with_stdio(false);',
      '    cin.tie(nullptr);',
      '    int t = 1;',
      '    // cin >> t;',
      '    while (t--) solve();',
      '    return 0;',
      '}'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-bfs',
    prefix: 'bfs',
    title: 'C++ BFS Shortest Path',
    description: 'Tìm đường đi ngắn nhất trên đồ thị không trọng số',
    language: 'cpp',
    builtIn: true,
    body: [
      'vector<int> dist(n + 1, -1);',
      'queue<int> q;',
      'dist[${1:start}] = 0;',
      'q.push(${1:start});',
      'while (!q.empty()) {',
      '    int u = q.front();',
      '    q.pop();',
      '    for (int v : adj[u]) {',
      '        if (dist[v] == -1) {',
      '            dist[v] = dist[u] + 1;',
      '            q.push(v);',
      '        }',
      '    }',
      '}$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-dijkstra',
    prefix: 'dijkstra',
    title: 'C++ Dijkstra Priority Queue',
    description: 'Đường đi ngắn nhất trọng số không âm O((V+E) log V)',
    language: 'cpp',
    builtIn: true,
    body: [
      'const long long INF = 4e18;',
      'vector<long long> dist(n + 1, INF);',
      'priority_queue<pair<long long, int>, vector<pair<long long, int>>, greater<>> pq;',
      'dist[${1:start}] = 0;',
      'pq.push({0, ${1:start}});',
      'while (!pq.empty()) {',
      '    auto [d, u] = pq.top();',
      '    pq.pop();',
      '    if (d != dist[u]) continue;',
      '    for (auto [v, w] : adj[u]) {',
      '        if (dist[u] + w < dist[v]) {',
      '            dist[v] = dist[u] + w;',
      '            pq.push({dist[v], v});',
      '        }',
      '    }',
      '}$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-dsu',
    prefix: 'dsu',
    title: 'C++ Disjoint Set Union (DSU)',
    description: 'Union-Find với nén đường đi & gộp theo kích thước',
    language: 'cpp',
    builtIn: true,
    body: [
      'struct DSU {',
      '    vector<int> p, sz;',
      '    DSU(int n) : p(n + 1), sz(n + 1, 1) { iota(p.begin(), p.end(), 0); }',
      '    int find(int x) { return p[x] == x ? x : p[x] = find(p[x]); }',
      '    bool unite(int a, int b) {',
      '        a = find(a); b = find(b);',
      '        if (a == b) return false;',
      '        if (sz[a] < sz[b]) swap(a, b);',
      '        p[b] = a; sz[a] += sz[b];',
      '        return true;',
      '    }',
      '};$0'
    ].join('\n')
  },
  {
    id: 'builtin-py-fast',
    prefix: 'pyfast',
    title: 'Python Fast I/O',
    description: 'Đọc input nhanh bằng sys.stdin.buffer',
    language: 'python',
    builtIn: true,
    body: [
      'import sys',
      'input = sys.stdin.readline',
      '',
      'def solve():',
      '    ${1:n = int(input())}',
      '    $0',
      '',
      'if __name__ == "__main__":',
      '    solve()'
    ].join('\n')
  },
  {
    id: 'builtin-py-bfs',
    prefix: 'pybfs',
    title: 'Python BFS (deque)',
    description: 'Duyệt BFS bằng collections.deque',
    language: 'python',
    builtIn: true,
    body: [
      'from collections import deque',
      '',
      'dist = [-1] * (n + 1)',
      'q = deque([${1:start}])',
      'dist[${1:start}] = 0',
      'while q:',
      '    u = q.popleft()',
      '    for v in adj[u]:',
      '        if dist[v] == -1:',
      '            dist[v] = dist[u] + 1',
      '            q.append(v)$0'
    ].join('\n')
  },
  {
    id: 'builtin-html-card',
    prefix: 'htmlglass',
    title: 'HTML5 Liquid Glass Card',
    description: 'Khung thẻ kính mờ hiện đại kèm CSS gọn',
    language: 'html',
    builtIn: true,
    body: [
      '<section class="glass-card">',
      '  <h2>${1:Tiêu đề}</h2>',
      '  <p>${2:Nội dung thẻ kính mờ...}</p>',
      '</section>$0'
    ].join('\n')
  },
  {
    id: 'builtin-css-glass',
    prefix: 'cssglass',
    title: 'CSS Apple Liquid Glass',
    description: 'Hiệu ứng kính mờ backdrop-filter + đổ bóng mềm',
    language: 'css',
    builtIn: true,
    body: [
      '.glass-card {',
      '  background: rgba(255, 255, 255, 0.08);',
      '  backdrop-filter: blur(24px) saturate(180%);',
      '  -webkit-backdrop-filter: blur(24px) saturate(180%);',
      '  border-radius: 20px;',
      '  padding: 20px;',
      '  box-shadow: 0 20px 44px -16px rgba(0, 0, 0, 0.35);',
      '}$0'
    ].join('\n')
  },
  {
    id: 'builtin-js-fetch',
    prefix: 'jsfetch',
    title: 'JS Async Fetch JSON',
    description: 'Hàm bất đồng bộ gọi API + xử lý lỗi sạch',
    language: 'javascript',
    builtIn: true,
    body: [
      'async function fetchJson(url) {',
      '  const res = await fetch(url);',
      '  if (!res.ok) throw new Error(`HTTP \\${res.status}`);',
      '  return res.json();',
      '}$0'
    ].join('\n')
  }
];

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeSnippetsChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emitChange() {
  listeners.forEach((fn) => fn());
}

export function loadCustomSnippets(): CodeSnippet[] {
  try {
    const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (s) => s && typeof s.prefix === 'string' && typeof s.body === 'string'
      );
    }
  } catch {
    // Ignore parse error
  }
  return [];
}

export function getAllSnippets(): CodeSnippet[] {
  return [...loadCustomSnippets(), ...BUILTIN_SNIPPETS];
}

export function saveCustomSnippet(
  snippet: Omit<CodeSnippet, 'id' | 'builtIn'> & { id?: string }
): CodeSnippet[] {
  const existing = loadCustomSnippets();
  const cleanPrefix = snippet.prefix.trim().replace(/\s+/g, '');
  if (!cleanPrefix || !snippet.body.trim()) return existing;

  const entry: CodeSnippet = {
    id: snippet.id || `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    prefix: cleanPrefix,
    title: snippet.title.trim() || cleanPrefix,
    description: snippet.description.trim(),
    language: snippet.language,
    body: snippet.body,
    builtIn: false
  };

  const idx = existing.findIndex((s) => s.id === entry.id);
  const next = idx >= 0 ? existing.map((s) => (s.id === entry.id ? entry : s)) : [entry, ...existing];
  try {
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  emitChange();
  return next;
}

export function deleteCustomSnippet(id: string): CodeSnippet[] {
  const next = loadCustomSnippets().filter((s) => s.id !== id);
  try {
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  emitChange();
  return next;
}

export function replaceCustomSnippets(incoming: unknown[]): CodeSnippet[] {
  const validLangs = new Set<SnippetLanguage>(['cpp', 'python', 'html', 'css', 'javascript', 'all']);
  const sanitized: CodeSnippet[] = [];
  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<CodeSnippet>;
    const cleanPrefix = typeof item.prefix === 'string' ? item.prefix.trim().replace(/\s+/g, '') : '';
    const body = typeof item.body === 'string' ? item.body : '';
    if (!cleanPrefix || !body.trim()) continue;
    sanitized.push({
      id: typeof item.id === 'string' && item.id ? item.id : `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      prefix: cleanPrefix,
      title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : cleanPrefix,
      description: typeof item.description === 'string' ? item.description.trim() : '',
      language: validLangs.has(item.language as SnippetLanguage) ? (item.language as SnippetLanguage) : 'all',
      body,
      builtIn: false
    });
  }
  try {
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore quota errors
  }
  emitChange();
  return sanitized;
}

/** Chuyển body có tabstop ($0, ${1:abc}) thành văn bản sạch khi chèn thủ công 1 chạm */
export function expandSnippetPlainText(body: string): string {
  return body
    .replace(/\$\{\d+:([^}]*)\}/g, '$1')
    .replace(/\$\d+/g, '')
    .replace(/\\\$/g, '$');
}
