import { FileNode, SupportedLanguage, WorkspaceFile } from '../types/ide';
import {
  deleteFromIosDocuments,
  mirrorFileToIosDocuments,
  mirrorFolderToIosDocuments,
  renameInIosDocuments
} from '../utils/iosNative';
import { loadCustomSnippets, replaceCustomSnippets } from './snippetsStore';
import { loadSnapshotsStore, replaceSnapshotsStore } from './localSnapshots';

const DEFAULT_DB_NAME = 'LocalCodeIDE_Workspace_DB';
const DB_VERSION = 1;
const STORE_FILES = 'files';
const STORE_FOLDERS = 'folders';
const SEED_FLAG = 'localcode_idb_seeded_v1';
const WORKSPACES_KEY = 'codeide_workspaces_v1';
const ACTIVE_WORKSPACE_KEY = 'codeide_active_workspace_v1';
export const DEFAULT_WORKSPACE_ID = 'default';

export type WorkspaceTemplate = 'empty' | 'cpp' | 'python' | 'web';

export interface WorkspaceProfile {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

const DEFAULT_WORKSPACE_PROFILE: WorkspaceProfile = {
  id: DEFAULT_WORKSPACE_ID,
  name: 'Main Workspace',
  color: '#0A84FF',
  createdAt: 0,
  updatedAt: Date.now()
};

export function listWorkspaces(): WorkspaceProfile[] {
  try {
    const raw = localStorage.getItem(WORKSPACES_KEY);
    if (!raw) return [{ ...DEFAULT_WORKSPACE_PROFILE }];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [{ ...DEFAULT_WORKSPACE_PROFILE }];
    }
    const cleaned: WorkspaceProfile[] = parsed
      .filter((w: any) => w && typeof w.id === 'string' && typeof w.name === 'string')
      .map((w: any) => ({
        id: w.id,
        name: w.name.trim() || 'Workspace',
        color: typeof w.color === 'string' ? w.color : '#0A84FF',
        createdAt: Number(w.createdAt || Date.now()),
        updatedAt: Number(w.updatedAt || Date.now())
      }));
    if (!cleaned.some((w) => w.id === DEFAULT_WORKSPACE_ID)) {
      cleaned.unshift({ ...DEFAULT_WORKSPACE_PROFILE });
    }
    return cleaned;
  } catch {
    return [{ ...DEFAULT_WORKSPACE_PROFILE }];
  }
}

function saveWorkspacesList(list: WorkspaceProfile[]): void {
  try {
    localStorage.setItem(WORKSPACES_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function getActiveWorkspaceId(): string {
  try {
    const saved = localStorage.getItem(ACTIVE_WORKSPACE_KEY);
    if (saved && listWorkspaces().some((w) => w.id === saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  return DEFAULT_WORKSPACE_ID;
}

export function getActiveWorkspace(): WorkspaceProfile {
  const id = getActiveWorkspaceId();
  return listWorkspaces().find((w) => w.id === id) || { ...DEFAULT_WORKSPACE_PROFILE };
}

export function setActiveWorkspaceId(id: string): WorkspaceProfile {
  const list = listWorkspaces();
  const found = list.find((w) => w.id === id) || list[0];
  try {
    localStorage.setItem(ACTIVE_WORKSPACE_KEY, found.id);
  } catch {
    // ignore
  }
  const updated = list.map((w) => (w.id === found.id ? { ...w, updatedAt: Date.now() } : w));
  saveWorkspacesList(updated);
  return found;
}

function getDatabaseNameForWorkspace(workspaceId = getActiveWorkspaceId()): string {
  return workspaceId === DEFAULT_WORKSPACE_ID
    ? DEFAULT_DB_NAME
    : `${DEFAULT_DB_NAME}__${workspaceId}`;
}

interface StoredFileRecord {
  path: string;
  name: string;
  content: string;
  updatedAt: number;
}

interface StoredFolderRecord {
  path: string;
}

export function detectLanguageFromName(fileName: string): SupportedLanguage {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.c')) return 'c';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.cs')) return 'csharp';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.jsx')) return 'javascript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.md')) return 'markdown';
  if (/\.(txt|in|inp|out|csv|dat|log)$/i.test(lower)) return 'plaintext';
  if (/\.(png|jpe?g|gif|webp|svg|ico|bmp|woff2?|ttf|otf)$/i.test(lower)) return 'asset';
  return 'cpp';
}

function openDatabase(workspaceId = getActiveWorkspaceId()): Promise<IDBDatabase> {
  const dbName = getDatabaseNameForWorkspace(workspaceId);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'path' });
      }
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: 'path' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const WORKSPACE_TEMPLATE_FILES: Record<WorkspaceTemplate, Record<string, string>> = {
  empty: {},
  cpp: {
    'main.cpp': `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    cout << "Hello from new C++ Workspace!\\n";
    return 0;
}
`
  },
  python: {
    'main.py': `def main():
    print("Hello from new Python Workspace!")


if __name__ == "__main__":
    main()
`
  },
  web: {
    'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>My Web Project</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="card">
    <h1>Hello, Web Workspace!</h1>
    <p>Edit <code>index.html</code>, <code>style.css</code>, and <code>app.js</code>.</p>
    <button id="btn">Click me</button>
  </main>
  <script src="app.js"></script>
</body>
</html>
`,
    'style.css': `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  font-family: system-ui, sans-serif;
  background: #0f172a;
  color: #f8fafc;
}

.card {
  padding: 2rem;
  border-radius: 1.25rem;
  background: rgba(30, 41, 59, 0.85);
  text-align: center;
}

button {
  margin-top: 1rem;
  padding: 0.6rem 1.25rem;
  border: none;
  border-radius: 999px;
  background: #0a84ff;
  color: #fff;
  font-weight: 600;
  cursor: pointer;
}
`,
    'app.js': `let count = 0;
const btn = document.getElementById('btn');
btn?.addEventListener('click', () => {
  count += 1;
  btn.textContent = \`Clicked \${count}x\`;
});
`
  }
};

export async function createWorkspace(
  name: string,
  template: WorkspaceTemplate = 'cpp',
  color = '#0A84FF'
): Promise<WorkspaceProfile> {
  const cleanName = name.trim() || 'New Workspace';
  const id = `ws_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const profile: WorkspaceProfile = {
    id,
    name: cleanName,
    color,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  const list = listWorkspaces();
  saveWorkspacesList([...list, profile]);

  const templateFiles = WORKSPACE_TEMPLATE_FILES[template] || {};
  const db = await openDatabase(id);
  const entries = Object.entries(templateFiles);
  if (entries.length > 0) {
    const tx = db.transaction([STORE_FILES, STORE_FOLDERS], 'readwrite');
    const fileStore = tx.objectStore(STORE_FILES);
    for (const [relPath, content] of entries) {
      const fileName = relPath.split('/').pop() || relPath;
      fileStore.put({ path: relPath, name: fileName, content, updatedAt: Date.now() });
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  db.close();

  setActiveWorkspaceId(id);
  return profile;
}

export function renameWorkspace(id: string, nextName: string): WorkspaceProfile[] {
  const clean = nextName.trim();
  if (!clean) return listWorkspaces();
  const nextList = listWorkspaces().map((w) =>
    w.id === id ? { ...w, name: clean, updatedAt: Date.now() } : w
  );
  saveWorkspacesList(nextList);
  return nextList;
}

export async function deleteWorkspace(id: string): Promise<WorkspaceProfile[]> {
  if (id === DEFAULT_WORKSPACE_ID) return listWorkspaces();
  const nextList = listWorkspaces().filter((w) => w.id !== id);
  saveWorkspacesList(nextList);

  if (getActiveWorkspaceId() === id) {
    setActiveWorkspaceId(DEFAULT_WORKSPACE_ID);
  }

  const dbName = getDatabaseNameForWorkspace(id);
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(dbName);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });

  return nextList;
}

const DEFAULT_SEED_FOLDERS = ['dsa_sorting', 'oop_demo', 'searching'];

const DEFAULT_SEED_FILES: Record<string, string> = {
  'default.cpp': `// Created on LocalCode IDE (Netlify + IndexedDB + Piston).

#include <bits/stdc++.h>
using namespace std;

int main() {
    int n;
    if (cin >> n) {
        vector<int> a(n);
        for (int &x : a) cin >> x;
        sort(a.begin(), a.end());
        for (int x : a) cout << x << ' ';
        cout << '\n';
    } else {
        cout << "Hello from LocalCode IDE on iPad!\n";
    }
    return 0;
}
`,
  'dsa_sorting/two_sum.cpp': `#include <bits/stdc++.h>
using namespace std;

int main() {
    int n, target;
    if (!(cin >> n >> target)) return 0;
    unordered_map<int, int> seen;
    for (int i = 0; i < n; i++) {
        int x;
        cin >> x;
        if (seen.count(target - x)) {
            cout << seen[target - x] << ' ' << i << '\n';
            return 0;
        }
        seen[x] = i;
    }
    cout << "-1\n";
    return 0;
}
`,
  'oop_demo/Student.h': `#pragma once
#include <string>

class Student {
private:
    std::string id;
    std::string name;
    double gpa;

public:
    Student(std::string id, std::string name, double gpa);
    void display() const;
    double getGpa() const;
};
`,
  'oop_demo/Student.cpp': `#include "Student.h"
#include <iostream>
#include <iomanip>

Student::Student(std::string id, std::string name, double gpa)
    : id(std::move(id)), name(std::move(name)), gpa(gpa) {}

void Student::display() const {
    std::cout << "[" << id << "] " << name
              << " - GPA: " << std::fixed << std::setprecision(2) << gpa << '\n';
}

double Student::getGpa() const {
    return gpa;
}
`,
  'oop_demo/main.cpp': `#include "Student.h"
#include <vector>
#include <algorithm>

int main() {
    std::vector<Student> list = {
        Student("SV01", "Bui Duc Thang", 3.85),
        Student("SV02", "Nguyen Minh Anh", 3.60),
        Student("SV03", "Tran Hoang Nam", 3.92)
    };

    std::sort(list.begin(), list.end(), [](const Student& a, const Student& b) {
        return a.getGpa() > b.getGpa();
    });

    for (const auto& sv : list) {
        sv.display();
    }
    return 0;
}
`,
  'searching/binary_search.py': `from bisect import bisect_left

arr = [2, 5, 8, 12, 16, 23, 38, 56]
target = 23
idx = bisect_left(arr, target)
print(f"Found {target} at index {idx}")
`,
  'README.md': `# LocalCode IDE – Standalone iPad & Netlify Edition

- **Lưu trữ tự động (IndexedDB)**: Toàn bộ thư mục và bài tập của bạn được lưu trực tiếp trên bộ nhớ trình duyệt Safari iPad/Desktop.
- **Biên dịch Cloud (Piston API)**: Hỗ trợ đầy đủ \`#include <bits/stdc++.h>\`, dự án OOP nhiều tệp (\`.h\` + \`.cpp\`) và \`Python 3\`.
- **DSA Testcase**: Mở tab **INPUT** ở khung dưới để dán dữ liệu đầu vào trước khi bấm **Run**.
`
};

export async function ensureIdbSeeded(): Promise<void> {
  // Only seed default sample exercises inside the default workspace (not custom user workspaces)
  if (getActiveWorkspaceId() !== DEFAULT_WORKSPACE_ID) {
    return;
  }
  const db = await openDatabase();
  const existingFiles = await getAllRecords<StoredFileRecord>(db, STORE_FILES);
  if (existingFiles.length > 0 || localStorage.getItem(SEED_FLAG)) {
    return;
  }

  const tx = db.transaction([STORE_FILES, STORE_FOLDERS], 'readwrite');
  const fileStore = tx.objectStore(STORE_FILES);
  const folderStore = tx.objectStore(STORE_FOLDERS);

  for (const folder of DEFAULT_SEED_FOLDERS) {
    folderStore.put({ path: folder });
  }
  for (const [relPath, content] of Object.entries(DEFAULT_SEED_FILES)) {
    const name = relPath.split('/').pop() || relPath;
    fileStore.put({ path: relPath, name, content, updatedAt: Date.now() });
  }

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  localStorage.setItem(SEED_FLAG, '1');
}

function getAllRecords<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

export async function loadIdbWorkspace(): Promise<{ tree: FileNode[]; files: WorkspaceFile[] }> {
  await ensureIdbSeeded();
  const db = await openDatabase();
  const rawFiles = await getAllRecords<StoredFileRecord>(db, STORE_FILES);
  const rawFolders = await getAllRecords<StoredFolderRecord>(db, STORE_FOLDERS);

  const flatFiles: WorkspaceFile[] = rawFiles
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((f) => ({
      name: f.name,
      path: f.path,
      uri: `file:///workspace/${f.path}`,
      content: f.content,
      language: detectLanguageFromName(f.name),
      updatedAt: f.updatedAt || Date.now()
    }));

  const folderSet = new Set<string>(rawFolders.map((f) => f.path));
  for (const f of flatFiles) {
    const parts = f.path.split('/');
    for (let i = 1; i < parts.length; i++) {
      folderSet.add(parts.slice(0, i).join('/'));
    }
  }

  const rootNodes: FileNode[] = [];
  const folderNodeMap = new Map<string, FileNode>();

  const sortedFolders = [...folderSet].sort((a, b) => a.localeCompare(b));
  for (const folderPath of sortedFolders) {
    const parts = folderPath.split('/');
    const name = parts[parts.length - 1];
    const node: FileNode = { name, path: folderPath, type: 'folder', children: [] };
    folderNodeMap.set(folderPath, node);

    if (parts.length === 1) {
      rootNodes.push(node);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      folderNodeMap.get(parentPath)?.children?.push(node);
    }
  }

  for (const file of flatFiles) {
    const parts = file.path.split('/');
    const fileNode: FileNode = {
      name: file.name,
      path: file.path,
      type: 'file',
      file,
      updatedAt: file.updatedAt
    };
    if (parts.length === 1) {
      rootNodes.push(fileNode);
    } else {
      const parentPath = parts.slice(0, -1).join('/');
      folderNodeMap.get(parentPath)?.children?.push(fileNode);
      // Lan truyền thời gian cập nhật mới nhất lên các thư mục cha
      for (let i = 1; i < parts.length; i++) {
        const ancestor = folderNodeMap.get(parts.slice(0, i).join('/'));
        if (ancestor && file.updatedAt && (!ancestor.updatedAt || file.updatedAt > ancestor.updatedAt)) {
          ancestor.updatedAt = file.updatedAt;
        }
      }
    }
  }

  const sortTree = (nodes: FileNode[]) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((n) => n.children && sortTree(n.children));
  };
  sortTree(rootNodes);

  return { tree: rootNodes, files: flatFiles };
}

export async function saveIdbFile(
  relPath: string,
  content: string,
  skipIosMirror = false
): Promise<string> {
  const db = await openDatabase();
  const cleanPath = relPath.replace(/^\/+/, '');
  const name = cleanPath.split('/').pop() || cleanPath;

  const tx = db.transaction([STORE_FILES, STORE_FOLDERS], 'readwrite');
  const fileStore = tx.objectStore(STORE_FILES);
  const folderStore = tx.objectStore(STORE_FOLDERS);

  const parts = cleanPath.split('/');
  for (let i = 1; i < parts.length; i++) {
    folderStore.put({ path: parts.slice(0, i).join('/') });
  }

  fileStore.put({
    path: cleanPath,
    name,
    content,
    updatedAt: Date.now()
  });

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (!skipIosMirror) {
    void mirrorFileToIosDocuments(cleanPath, content);
  }

  return `file:///workspace/${cleanPath}`;
}

export async function createIdbFolder(relPath: string, skipIosMirror = false): Promise<void> {
  const db = await openDatabase();
  const cleanPath = relPath.replace(/^\/+/, '');
  const tx = db.transaction(STORE_FOLDERS, 'readwrite');
  const store = tx.objectStore(STORE_FOLDERS);

  const parts = cleanPath.split('/');
  for (let i = 1; i <= parts.length; i++) {
    store.put({ path: parts.slice(0, i).join('/') });
  }

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  if (!skipIosMirror) {
    void mirrorFolderToIosDocuments(cleanPath);
  }
}

export async function deleteIdbEntry(relPath: string): Promise<void> {
  const db = await openDatabase();
  const allFiles = await getAllRecords<StoredFileRecord>(db, STORE_FILES);
  const allFolders = await getAllRecords<StoredFolderRecord>(db, STORE_FOLDERS);

  const tx = db.transaction([STORE_FILES, STORE_FOLDERS], 'readwrite');
  const fileStore = tx.objectStore(STORE_FILES);
  const folderStore = tx.objectStore(STORE_FOLDERS);

  for (const f of allFiles) {
    if (f.path === relPath || f.path.startsWith(`${relPath}/`)) {
      fileStore.delete(f.path);
    }
  }
  for (const d of allFolders) {
    if (d.path === relPath || d.path.startsWith(`${relPath}/`)) {
      folderStore.delete(d.path);
    }
  }

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  void deleteFromIosDocuments(relPath);
}

export async function renameIdbEntry(oldPath: string, newPath: string): Promise<void> {
  const cleanOld = oldPath.replace(/^\/+|\/+$/g, '');
  const cleanNew = newPath.replace(/^\/+|\/+$/g, '');
  if (!cleanOld || !cleanNew || cleanOld === cleanNew) return;

  const db = await openDatabase();
  const allFiles = await getAllRecords<StoredFileRecord>(db, STORE_FILES);
  const allFolders = await getAllRecords<StoredFolderRecord>(db, STORE_FOLDERS);

  const tx = db.transaction([STORE_FILES, STORE_FOLDERS], 'readwrite');
  const fileStore = tx.objectStore(STORE_FILES);
  const folderStore = tx.objectStore(STORE_FOLDERS);

  const now = Date.now();
  const newParts = cleanNew.split('/');
  for (let i = 1; i < newParts.length; i++) {
    folderStore.put({ path: newParts.slice(0, i).join('/') });
  }

  for (const f of allFiles) {
    if (f.path === cleanOld || f.path.startsWith(`${cleanOld}/`)) {
      const nextPath = f.path === cleanOld ? cleanNew : `${cleanNew}${f.path.slice(cleanOld.length)}`;
      const nextName = nextPath.split('/').pop() || nextPath;
      fileStore.delete(f.path);
      fileStore.put({
        path: nextPath,
        name: nextName,
        content: f.content,
        updatedAt: now
      });
    }
  }

  for (const d of allFolders) {
    if (d.path === cleanOld || d.path.startsWith(`${cleanOld}/`)) {
      const nextFolder = d.path === cleanOld ? cleanNew : `${cleanNew}${d.path.slice(cleanOld.length)}`;
      folderStore.delete(d.path);
      folderStore.put({ path: nextFolder });
    }
  }

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  void renameInIosDocuments(cleanOld, cleanNew);
}

export async function exportIdbWorkspaceJson(): Promise<string> {
  const db = await openDatabase();
  const files = await getAllRecords<StoredFileRecord>(db, STORE_FILES);
  const folders = await getAllRecords<StoredFolderRecord>(db, STORE_FOLDERS);
  const customSnippets = loadCustomSnippets();
  const localSnapshots = loadSnapshotsStore();
  return JSON.stringify(
    {
      version: 2,
      exportedAt: new Date().toISOString(),
      files,
      folders,
      customSnippets,
      localSnapshots
    },
    null,
    2
  );
}

export interface WorkspaceImportSummary {
  fileCount: number;
  snippetCount: number;
  snapshotCount: number;
}

export async function importIdbWorkspaceJson(jsonText: string): Promise<WorkspaceImportSummary> {
  const parsed = JSON.parse(jsonText);
  if (!Array.isArray(parsed.files)) {
    throw new Error('Tệp sao lưu không hợp lệ');
  }
  const db = await openDatabase();
  const tx = db.transaction([STORE_FILES, STORE_FOLDERS], 'readwrite');
  const fileStore = tx.objectStore(STORE_FILES);
  const folderStore = tx.objectStore(STORE_FOLDERS);

  fileStore.clear();
  folderStore.clear();

  for (const d of parsed.folders || []) {
    if (d.path) folderStore.put({ path: d.path });
  }
  let fileCount = 0;
  for (const f of parsed.files) {
    if (f.path) {
      fileStore.put({
        path: f.path,
        name: f.name || f.path.split('/').pop(),
        content: f.content ?? '',
        updatedAt: Date.now()
      });
      fileCount++;
    }
  }

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  let snippetCount = 0;
  if (Array.isArray(parsed.customSnippets)) {
    snippetCount = replaceCustomSnippets(parsed.customSnippets).length;
  }

  let snapshotCount = 0;
  if (parsed.localSnapshots && typeof parsed.localSnapshots === 'object') {
    const restoredMap = replaceSnapshotsStore(parsed.localSnapshots);
    snapshotCount = Object.values(restoredMap).reduce((sum, list) => sum + list.length, 0);
  }

  return { fileCount, snippetCount, snapshotCount };
}

export interface FullWorkspacesBackupBundle {
  version: 3;
  exportedAt: string;
  activeWorkspaceId: string;
  profiles: WorkspaceProfile[];
  workspaces: Record<
    string,
    {
      files: StoredFileRecord[];
      folders: StoredFolderRecord[];
    }
  >;
  customSnippets: ReturnType<typeof loadCustomSnippets>;
  localSnapshots: ReturnType<typeof loadSnapshotsStore>;
  /** Safe UI/editor/DSA/notes/scratchpad preferences (API keys & PAT tokens strictly stripped!) */
  safeLocalPrefs: Record<string, string>;
}

const SECRET_KEY_RE =
  /(?:github_settings|github_pat|github_token|api[._]?key|apikey|token|secret|password|credential|gdrive_session)/i;
const AI_SETTINGS_KEY_RE = /ai[._]settings/i;
const AI_SECRET_FIELD_RE = /(?:api[._]?keys?|providerapikey|token|secret|password)$/i;

function scrubAiSettingsObject(obj: Record<string, unknown>): Record<string, unknown> {
  const cleaned: Record<string, unknown> = { ...obj };
  for (const field of Object.keys(cleaned)) {
    if (AI_SECRET_FIELD_RE.test(field)) {
      delete cleaned[field];
    }
  }
  return cleaned;
}

function collectSafeLocalPrefsForBackup(): Record<string, string> {
  const safe: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (SECRET_KEY_RE.test(k)) continue;
      if (k === 'localcode_workspaces_v1' || k === 'localcode_active_workspace_v1') continue;
      if (k === 'codeide_gdrive_config_v1') continue;
      const isAppKey =
        k.startsWith('codeide_') ||
        k.startsWith('codeide.') ||
        k.startsWith('localcode_') ||
        k.startsWith('localcode.') ||
        k.startsWith('dsa_') ||
        k.startsWith('cwy_');
      if (!isAppKey) continue;
      const val = localStorage.getItem(k);
      if (val === null || val.length > 2_500_000) continue;

      // Extra safety: scrub any AI API keys if an AI settings blob is included
      if (AI_SETTINGS_KEY_RE.test(k)) {
        try {
          const obj = JSON.parse(val);
          if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
            safe[k] = JSON.stringify(scrubAiSettingsObject(obj as Record<string, unknown>));
          }
        } catch {
          // skip unparseable
        }
        continue;
      }

      safe[k] = val;
    }
  } catch {
    // ignore storage errors
  }
  return safe;
}

/** Export ALL workspaces, files, folders, snippets, snapshots, DSA streak, notes & scratchpads (zero secrets) */
export async function exportAllWorkspacesBundle(): Promise<FullWorkspacesBackupBundle> {
  const profiles = listWorkspaces();
  const activeId = getActiveWorkspaceId();
  const workspaces: FullWorkspacesBackupBundle['workspaces'] = {};

  for (const prof of profiles) {
    try {
      const db = await openDatabase(prof.id);
      const files = await getAllRecords<StoredFileRecord>(db, STORE_FILES);
      const folders = await getAllRecords<StoredFolderRecord>(db, STORE_FOLDERS);
      db.close();
      workspaces[prof.id] = { files, folders };
    } catch {
      workspaces[prof.id] = { files: [], folders: [] };
    }
  }

  return {
    version: 3,
    exportedAt: new Date().toISOString(),
    activeWorkspaceId: activeId,
    profiles,
    workspaces,
    customSnippets: loadCustomSnippets(),
    localSnapshots: loadSnapshotsStore(),
    safeLocalPrefs: collectSafeLocalPrefsForBackup()
  };
}

export interface FullBackupRestoreSummary {
  workspaceCount: number;
  fileCount: number;
  snippetCount: number;
  snapshotCount: number;
}

/** Restore a FullWorkspacesBackupBundle (v3) or legacy single-workspace JSON (v2) cleanly */
export async function importAllWorkspacesBundle(
  jsonText: string
): Promise<FullBackupRestoreSummary> {
  const parsed = JSON.parse(jsonText);

  // Support legacy v2 single-workspace backup transparently
  if (parsed && !parsed.workspaces && Array.isArray(parsed.files)) {
    const res = await importIdbWorkspaceJson(jsonText);
    return {
      workspaceCount: 1,
      fileCount: res.fileCount,
      snippetCount: res.snippetCount,
      snapshotCount: res.snapshotCount
    };
  }

  if (!parsed || !Array.isArray(parsed.profiles) || typeof parsed.workspaces !== 'object') {
    throw new Error('Tệp sao lưu Google Drive không đúng định dạng Code With You.');
  }

  const profiles = (parsed.profiles as WorkspaceProfile[]).filter(
    (p) => p && typeof p.id === 'string' && typeof p.name === 'string'
  );
  if (profiles.length === 0) {
    throw new Error('Bản sao lưu không có Workspace nào.');
  }

  saveWorkspacesList(profiles);

  let totalFiles = 0;
  for (const prof of profiles) {
    const entry = parsed.workspaces[prof.id];
    if (!entry) continue;
    const db = await openDatabase(prof.id);
    const tx = db.transaction([STORE_FILES, STORE_FOLDERS], 'readwrite');
    const fileStore = tx.objectStore(STORE_FILES);
    const folderStore = tx.objectStore(STORE_FOLDERS);
    fileStore.clear();
    folderStore.clear();

    for (const d of entry.folders || []) {
      if (d?.path) folderStore.put({ path: d.path });
    }
    for (const f of entry.files || []) {
      if (f?.path) {
        fileStore.put({
          path: f.path,
          name: f.name || f.path.split('/').pop() || f.path,
          content: f.content ?? '',
          updatedAt: f.updatedAt || Date.now()
        });
        totalFiles += 1;
      }
    }

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }

  if (
    typeof parsed.activeWorkspaceId === 'string' &&
    profiles.some((p) => p.id === parsed.activeWorkspaceId)
  ) {
    setActiveWorkspaceId(parsed.activeWorkspaceId);
  } else {
    setActiveWorkspaceId(profiles[0].id);
  }

  let snippetCount = 0;
  if (Array.isArray(parsed.customSnippets)) {
    snippetCount = replaceCustomSnippets(parsed.customSnippets).length;
  }

  let snapshotCount = 0;
  if (parsed.localSnapshots && typeof parsed.localSnapshots === 'object') {
    const restoredMap = replaceSnapshotsStore(parsed.localSnapshots);
    snapshotCount = Object.values(restoredMap).reduce((sum, list) => sum + list.length, 0);
  }

  // Restore safe UI/DSA/notes/scratchpad prefs without overwriting existing API keys or GitHub tokens
  if (parsed.safeLocalPrefs && typeof parsed.safeLocalPrefs === 'object') {
    for (const [k, v] of Object.entries(parsed.safeLocalPrefs as Record<string, unknown>)) {
      if (typeof v !== 'string' || SECRET_KEY_RE.test(k)) continue;
      if (k === 'codeide_gdrive_config_v1') continue;
      try {
        if (AI_SETTINGS_KEY_RE.test(k)) {
          const existingRaw = localStorage.getItem(k);
          const existing = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
          const incomingRaw = JSON.parse(v) as Record<string, unknown>;
          const incoming = scrubAiSettingsObject(incomingRaw);
          const merged: Record<string, unknown> = { ...incoming };
          for (const field of Object.keys(existing)) {
            if (AI_SECRET_FIELD_RE.test(field)) {
              merged[field] = existing[field];
            }
          }
          localStorage.setItem(
            k,
            JSON.stringify({
              ...merged,
              apiKey: existing.apiKey ?? '',
              extraApiKeys: existing.extraApiKeys ?? '',
              providerApiKey: existing.providerApiKey ?? ''
            })
          );
        } else {
          localStorage.setItem(k, v);
        }
      } catch {
        // ignore
      }
    }
  }

  return {
    workspaceCount: profiles.length,
    fileCount: totalFiles,
    snippetCount,
    snapshotCount
  };
}

/** Compress a JSON backup string using native browser CompressionStream('gzip') with transparent .json fallback */
export async function compressBackupJson(jsonText: string): Promise<{
  blob: Blob;
  compressed: boolean;
  ext: '.json.gz' | '.json';
  mimeType: string;
  rawBytes: number;
}> {
  const rawBlob = new Blob([jsonText], { type: 'application/json' });
  const rawBytes = rawBlob.size;
  const CsCtor = (globalThis as unknown as {
    CompressionStream?: new (format: string) => TransformStream<Uint8Array, Uint8Array>;
  }).CompressionStream;
  if (typeof CsCtor === 'function') {
    try {
      const stream = rawBlob.stream().pipeThrough(new CsCtor('gzip'));
      const gzBuf = await new Response(stream).arrayBuffer();
      const gzBlob = new Blob([gzBuf], { type: 'application/gzip' });
      return {
        blob: gzBlob,
        compressed: true,
        ext: '.json.gz',
        mimeType: 'application/gzip',
        rawBytes
      };
    } catch {
      // Fallback to plain JSON
    }
  }
  return {
    blob: rawBlob,
    compressed: false,
    ext: '.json',
    mimeType: 'application/json',
    rawBytes
  };
}

/** Read a backup blob transparently whether it is gzip-compressed (.json.gz / 0x1f 0x8b magic) or plain .json */
export async function decompressBackupBlob(blob: Blob, fileName?: string): Promise<string> {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const isGzipMagic = head.length === 2 && head[0] === 0x1f && head[1] === 0x8b;
  const isGzExt = Boolean(fileName && fileName.toLowerCase().endsWith('.gz'));
  if (isGzipMagic || isGzExt) {
    const DsCtor = (globalThis as unknown as {
      DecompressionStream?: new (format: string) => TransformStream<Uint8Array, Uint8Array>;
    }).DecompressionStream;
    if (typeof DsCtor !== 'function') {
      if (!isGzipMagic) return await blob.text();
      throw new Error('Trình duyệt không hỗ trợ giải nén Gzip (.json.gz).');
    }
    try {
      const stream = blob.stream().pipeThrough(new DsCtor('gzip'));
      return await new Response(stream).text();
    } catch {
      // Drive or proxy may have already decompressed transparent gzip; try plain text if not gzip magic
      if (!isGzipMagic) return await blob.text();
      throw new Error('Không thể giải nén tệp sao lưu .json.gz (tệp có thể bị hỏng).');
    }
  }
  return await blob.text();
}
