export type SnippetLanguage =
  | 'cpp'
  | 'python'
  | 'java'
  | 'csharp'
  | 'sql'
  | 'html'
  | 'css'
  | 'javascript'
  | 'typescript'
  | 'all';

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
    id: 'builtin-cpp-dbg',
    prefix: 'dbg',
    title: 'C++ Debug Header (dbg)',
    description: 'Nhúng #include "debug.h" in đẹp vector/map/set khi bật -DLOCAL',
    language: 'cpp',
    builtIn: true,
    body: [
      '#include "debug.h"',
      'dbg(${1:a});$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-segtree',
    prefix: 'segtree',
    title: 'C++ Segment Tree (Point Update / Range Query)',
    description: 'Cây phân đoạn tổng/min/max O(log N) gọn nhẹ',
    language: 'cpp',
    builtIn: true,
    body: [
      'struct SegTree {',
      '    int n;',
      '    vector<long long> st;',
      '    SegTree(int n) : n(n), st(4 * n + 4, 0) {}',
      '    void update(int id, int l, int r, int pos, long long val) {',
      '        if (l == r) { st[id] = val; return; }',
      '        int mid = (l + r) >> 1;',
      '        if (pos <= mid) update(id << 1, l, mid, pos, val);',
      '        else update(id << 1 | 1, mid + 1, r, pos, val);',
      '        st[id] = st[id << 1] + st[id << 1 | 1];',
      '    }',
      '    long long query(int id, int l, int r, int u, int v) {',
      '        if (v < l || r < u) return 0;',
      '        if (u <= l && r <= v) return st[id];',
      '        int mid = (l + r) >> 1;',
      '        return query(id << 1, l, mid, u, v) + query(id << 1 | 1, mid + 1, r, u, v);',
      '    }',
      '    void update(int pos, long long val) { update(1, 1, n, pos, val); }',
      '    long long query(int u, int v) { return query(1, 1, n, u, v); }',
      '};$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-seglazy',
    prefix: 'seglazy',
    title: 'C++ Segment Tree + Lazy Propagation',
    description: 'Cập nhật đoạn [l, r] += val và truy vấn tổng đoạn O(log N)',
    language: 'cpp',
    builtIn: true,
    body: [
      'struct LazySegTree {',
      '    int n;',
      '    vector<long long> st, lz;',
      '    LazySegTree(int n) : n(n), st(4 * n + 4, 0), lz(4 * n + 4, 0) {}',
      '    void push(int id, int l, int r) {',
      '        if (!lz[id]) return;',
      '        int mid = (l + r) >> 1;',
      '        st[id << 1] += lz[id] * (mid - l + 1);',
      '        lz[id << 1] += lz[id];',
      '        st[id << 1 | 1] += lz[id] * (r - mid);',
      '        lz[id << 1 | 1] += lz[id];',
      '        lz[id] = 0;',
      '    }',
      '    void add(int id, int l, int r, int u, int v, long long val) {',
      '        if (v < l || r < u) return;',
      '        if (u <= l && r <= v) { st[id] += val * (r - l + 1); lz[id] += val; return; }',
      '        push(id, l, r);',
      '        int mid = (l + r) >> 1;',
      '        add(id << 1, l, mid, u, v, val);',
      '        add(id << 1 | 1, mid + 1, r, u, v, val);',
      '        st[id] = st[id << 1] + st[id << 1 | 1];',
      '    }',
      '    long long query(int id, int l, int r, int u, int v) {',
      '        if (v < l || r < u) return 0;',
      '        if (u <= l && r <= v) return st[id];',
      '        push(id, l, r);',
      '        int mid = (l + r) >> 1;',
      '        return query(id << 1, l, mid, u, v) + query(id << 1 | 1, mid + 1, r, u, v);',
      '    }',
      '};$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-bit',
    prefix: 'bit',
    title: 'C++ Fenwick Tree (BIT)',
    description: 'Binary Indexed Tree 1-indexed siêu gọn O(log N)',
    language: 'cpp',
    builtIn: true,
    body: [
      'struct BIT {',
      '    int n;',
      '    vector<long long> bit;',
      '    BIT(int n) : n(n), bit(n + 1, 0) {}',
      '    void add(int i, long long delta) {',
      '        for (; i <= n; i += i & -i) bit[i] += delta;',
      '    }',
      '    long long sum(int i) const {',
      '        long long s = 0;',
      '        for (; i > 0; i -= i & -i) s += bit[i];',
      '        return s;',
      '    }',
      '    long long rangeSum(int l, int r) const { return sum(r) - sum(l - 1); }',
      '};$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-bsearch',
    prefix: 'bsearch',
    title: 'C++ Binary Search on Answer',
    description: 'Tìm kiếm nhị phân trên đáp án tránh tràn số (lo + (hi - lo) / 2)',
    language: 'cpp',
    builtIn: true,
    body: [
      'auto ok = [&](long long mid) -> bool {',
      '    ${1:// kiểm tra điều kiện với mid}',
      '    return true;',
      '};',
      'long long lo = ${2:0}, hi = ${3:1e9}, ans = -1;',
      'while (lo <= hi) {',
      '    long long mid = lo + (hi - lo) / 2;',
      '    if (ok(mid)) {',
      '        ans = mid;',
      '        hi = mid - 1;',
      '    } else {',
      '        lo = mid + 1;',
      '    }',
      '}$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-sieve',
    prefix: 'sieve',
    title: 'C++ Sàng Nguyên Tố + SPF',
    description: 'Sàng Eratosthenes kết hợp ước nguyên tố nhỏ nhất O(N log log N)',
    language: 'cpp',
    builtIn: true,
    body: [
      'const int MAXN = ${1:1000000};',
      'vector<int> spf(MAXN + 1);',
      'vector<int> primes;',
      'for (int i = 2; i <= MAXN; ++i) {',
      '    if (!spf[i]) {',
      '        spf[i] = i;',
      '        primes.push_back(i);',
      '    }',
      '    for (int p : primes) {',
      '        if (p > spf[i] || 1LL * i * p > MAXN) break;',
      '        spf[i * p] = p;',
      '    }',
      '}$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-modpow',
    prefix: 'modpow',
    title: 'C++ ModPow & Tổ Hợp nCr',
    description: 'Lũy thừa nhị phân + Nghịch đảo modulo + nCr modulo 10^9+7',
    language: 'cpp',
    builtIn: true,
    body: [
      'const long long MOD = 1000000007LL;',
      'long long modpow(long long a, long long b) {',
      '    long long res = 1;',
      '    a %= MOD;',
      '    while (b > 0) {',
      '        if (b & 1) res = (res * a) % MOD;',
      '        a = (a * a) % MOD;',
      '        b >>= 1;',
      '    }',
      '    return res;',
      '}',
      'struct Comb {',
      '    vector<long long> fact, invFact;',
      '    Comb(int n) : fact(n + 1, 1), invFact(n + 1, 1) {',
      '        for (int i = 1; i <= n; ++i) fact[i] = fact[i - 1] * i % MOD;',
      '        invFact[n] = modpow(fact[n], MOD - 2);',
      '        for (int i = n; i >= 1; --i) invFact[i - 1] = invFact[i] * i % MOD;',
      '    }',
      '    long long nCr(int n, int r) const {',
      '        if (r < 0 || r > n) return 0;',
      '        return fact[n] * invFact[r] % MOD * invFact[n - r] % MOD;',
      '    }',
      '};$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-topo',
    prefix: 'topo',
    title: 'C++ Topological Sort (Kahn BFS)',
    description: 'Sắp xếp topo & kiểm tra chu trình trên đồ thị có hướng O(V + E)',
    language: 'cpp',
    builtIn: true,
    body: [
      'vector<int> indeg(n + 1, 0);',
      'for (int u = 1; u <= n; ++u)',
      '    for (int v : adj[u]) indeg[v]++;',
      'queue<int> q;',
      'for (int i = 1; i <= n; ++i) if (indeg[i] == 0) q.push(i);',
      'vector<int> order;',
      'while (!q.empty()) {',
      '    int u = q.front(); q.pop();',
      '    order.push_back(u);',
      '    for (int v : adj[u]) {',
      '        if (--indeg[v] == 0) q.push(v);',
      '    }',
      '}',
      '// Nếu (int)order.size() < n thì đồ thị có chu trình$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-pref2d',
    prefix: 'pref2d',
    title: 'C++ 2D Prefix Sum',
    description: 'Tính tổng hình chữ nhật con (r1,c1)..(r2,c2) trong O(1)',
    language: 'cpp',
    builtIn: true,
    body: [
      'vector<vector<long long>> pre(n + 1, vector<long long>(m + 1, 0));',
      'for (int i = 1; i <= n; ++i)',
      '    for (int j = 1; j <= m; ++j)',
      '        pre[i][j] = a[i][j] + pre[i - 1][j] + pre[i][j - 1] - pre[i - 1][j - 1];',
      'auto rectSum = [&](int r1, int c1, int r2, int c2) {',
      '    return pre[r2][c2] - pre[r1 - 1][c2] - pre[r2][c1 - 1] + pre[r1 - 1][c1 - 1];',
      '};$0'
    ].join('\n')
  },
  {
    id: 'builtin-cpp-cmp',
    prefix: 'cmp',
    title: 'C++ Custom Comparator (sort & priority_queue)',
    description: 'Mẫu so sánh tùy biến tránh lỗi strict weak ordering',
    language: 'cpp',
    builtIn: true,
    body: [
      'sort(v.begin(), v.end(), [](const ${1:pair<int,int>}& a, const ${1:pair<int,int>}& b) {',
      '    if (a.first != b.first) return a.first < b.first;',
      '    return a.second > b.second;',
      '});$0'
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
  },
  {
    id: 'builtin-java-main',
    prefix: 'psvm',
    title: 'Java Main + Scanner',
    description: 'Khung chương trình Java chuẩn với Scanner đọc stdin',
    language: 'java',
    builtIn: true,
    body: [
      'import java.util.*;',
      '',
      'public class ${1:Main} {',
      '    public static void main(String[] args) {',
      '        Scanner sc = new Scanner(System.in);',
      '        $0',
      '        sc.close();',
      '    }',
      '}'
    ].join('\n')
  },
  {
    id: 'builtin-java-class',
    prefix: 'jclass',
    title: 'Java OOP Class',
    description: 'Lớp Java đầy đủ thuộc tính, Constructor & toString()',
    language: 'java',
    builtIn: true,
    body: [
      'public class ${1:Student} {',
      '    private String id;',
      '    private String name;',
      '    private double gpa;',
      '',
      '    public ${1:Student}(String id, String name, double gpa) {',
      '        this.id = id;',
      '        this.name = name;',
      '        this.gpa = gpa;',
      '    }',
      '',
      '    public String getId() { return id; }',
      '    public String getName() { return name; }',
      '    public double getGpa() { return gpa; }',
      '',
      '    @Override',
      '    public String toString() {',
      '        return String.format("[%s] %s - GPA: %.2f", id, name, gpa);',
      '    }',
      '}$0'
    ].join('\n')
  },
  {
    id: 'builtin-cs-main',
    prefix: 'csmain',
    title: 'C# .NET Console + LINQ',
    description: 'Khung C# .NET với System.Linq & List',
    language: 'csharp',
    builtIn: true,
    body: [
      'using System;',
      'using System.Collections.Generic;',
      'using System.Linq;',
      '',
      'class Program',
      '{',
      '    static void Main()',
      '    {',
      '        $0',
      '    }',
      '}'
    ].join('\n')
  },
  {
    id: 'builtin-cs-linq',
    prefix: 'cslinq',
    title: 'C# LINQ Filter & Sort',
    description: 'Lọc & sắp xếp danh sách bằng LINQ (Where / OrderByDescending)',
    language: 'csharp',
    builtIn: true,
    body: [
      'var result = ${1:items}',
      '    .Where(x => ${2:x.Gpa >= 3.2})',
      '    .OrderByDescending(x => ${3:x.Gpa})',
      '    .ToList();$0'
    ].join('\n')
  },
  {
    id: 'builtin-sql-table',
    prefix: 'sqlcreate',
    title: 'SQL Create Table + Seed',
    description: 'Tạo bảng có khóa chính/khóa ngoại & chèn dữ liệu mẫu',
    language: 'sql',
    builtIn: true,
    body: [
      'CREATE TABLE ${1:Students} (',
      '    id INTEGER PRIMARY KEY,',
      '    name TEXT NOT NULL,',
      '    major TEXT NOT NULL,',
      '    gpa REAL CHECK (gpa >= 0 AND gpa <= 4.0)',
      ');',
      '',
      'INSERT INTO ${1:Students} (id, name, major, gpa) VALUES',
      "    (1, 'Bui Duc Thang', 'CNPM', 3.85),",
      "    (2, 'Nguyen Minh Anh', 'CNPM', 3.60);",
      '',
      'SELECT * FROM ${1:Students} ORDER BY gpa DESC;$0'
    ].join('\n')
  },
  {
    id: 'builtin-sql-join',
    prefix: 'sqljoin',
    title: 'SQL INNER JOIN + GROUP BY',
    description: 'Truy vấn nối bảng và thống kê nhóm',
    language: 'sql',
    builtIn: true,
    body: [
      'SELECT ${1:a.name}, COUNT(${2:b.id}) AS total',
      'FROM ${3:TableA} a',
      'INNER JOIN ${4:TableB} b ON a.id = b.${5:a_id}',
      'GROUP BY ${1:a.name}',
      'ORDER BY total DESC;$0'
    ].join('\n')
  },
  {
    id: 'builtin-react-rfc',
    prefix: 'rfc',
    title: 'React TypeScript Component',
    description: 'Function component React với useState chuẩn TypeScript',
    language: 'typescript',
    builtIn: true,
    body: [
      "import React, { useState } from 'react';",
      '',
      'interface ${1:App}Props {',
      '  title?: string;',
      '}',
      '',
      'export function ${1:App}({ title = "Hello React" }: ${1:App}Props) {',
      '  const [count, setCount] = useState<number>(0);',
      '  return (',
      '    <div>',
      '      <h1>{title}</h1>',
      '      <button onClick={() => setCount((c) => c + 1)}>Count: {count}</button>',
      '    </div>',
      '  );',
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
  const validLangs = new Set<SnippetLanguage>([
    'cpp',
    'python',
    'java',
    'csharp',
    'sql',
    'html',
    'css',
    'javascript',
    'typescript',
    'all'
  ]);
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
