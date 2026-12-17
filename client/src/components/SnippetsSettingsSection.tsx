import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  Check,
  ArrowDownToLine,
  Pencil,
  X,
  Search,
  ChevronDown
} from 'lucide-react';
import {
  CodeSnippet,
  deleteCustomSnippet,
  expandSnippetPlainText,
  getAllSnippets,
  saveCustomSnippet,
  SnippetLanguage,
  subscribeSnippetsChange
} from '../services/snippetsStore';
import { useI18n } from '../utils/i18n';
import { CustomSelect } from './CustomSelect';

interface SnippetsSettingsSectionProps {
  onInsertSnippet?: (plainText: string) => void;
  onCloseSettings?: () => void;
}

const LANG_FILTERS: Array<{ id: 'all' | SnippetLanguage; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'cpp', label: 'C++' },
  { id: 'java', label: 'Java' },
  { id: 'csharp', label: 'C#' },
  { id: 'sql', label: 'SQL' },
  { id: 'python', label: 'Py' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'javascript', label: 'JS' },
  { id: 'typescript', label: 'TS' }
];

const HAIRLINE = 'color-mix(in srgb, var(--text-primary) 6%, transparent)';

export const SnippetsSettingsSection: React.FC<SnippetsSettingsSectionProps> = ({
  onInsertSnippet,
  onCloseSettings
}) => {
  const { pick } = useI18n();
  const [snippets, setSnippets] = useState<CodeSnippet[]>(() => getAllSnippets());
  const [langFilter, setLangFilter] = useState<'all' | SnippetLanguage>('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [prefix, setPrefix] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<SnippetLanguage>('cpp');
  const [body, setBody] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    return subscribeSnippetsChange(() => {
      setSnippets(getAllSnippets());
    });
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snippets.filter((s) => {
      if (langFilter !== 'all' && s.language !== 'all' && s.language !== langFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.prefix.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [snippets, langFilter, query]);

  const resetForm = () => {
    setEditingId(undefined);
    setPrefix('');
    setTitle('');
    setDescription('');
    setLanguage('cpp');
    setBody('');
    setComposerOpen(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prefix.trim() || !body.trim()) return;
    saveCustomSnippet({
      id: editingId,
      prefix,
      title: title || prefix,
      description,
      language,
      body
    });
    resetForm();
  };

  const handleEdit = (s: CodeSnippet) => {
    setEditingId(s.id);
    setPrefix(s.prefix);
    setTitle(s.title);
    setDescription(s.description);
    setLanguage(s.language);
    setBody(s.body);
    setComposerOpen(true);
  };

  const handleCopy = (s: CodeSnippet) => {
    const plain = expandSnippetPlainText(s.body);
    navigator.clipboard?.writeText(plain).catch(() => {});
    setCopiedId(s.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === s.id ? null : prev)), 1500);
  };

  return (
    <div className="space-y-3.5">
      {/* Compact Search + Filter + New Snippet Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div
          style={{ backgroundColor: 'var(--bg-panel)' }}
          className="flex-1 min-w-[160px] h-8 px-3 rounded-full flex items-center gap-2"
        >
          <Search size={12.5} style={{ color: 'var(--text-secondary)' }} className="shrink-0 opacity-70" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={pick('Tìm từ khóa (vd: fastio, html)...', 'Search prefix or title...')}
            style={{ color: 'var(--text-primary)' }}
            className="flex-1 min-w-0 bg-transparent text-[12px] outline-none select-text"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              style={{ color: 'var(--text-secondary)' }}
              className="hover:text-[var(--text-primary)]"
            >
              <X size={11.5} />
            </button>
          )}
        </div>

        <div className="ios-segment-track p-0.5 rounded-full flex items-center gap-0.5 shrink-0">
          {LANG_FILTERS.map((f) => {
            const active = langFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setLangFilter(f.id)}
                style={active ? undefined : { color: 'var(--text-secondary)' }}
                className={`h-7 px-2 rounded-full text-[10.5px] transition-all shrink-0 ${
                  active ? 'ios-segment-active font-semibold' : 'font-medium hover:text-[var(--text-primary)]'
                }`}
              >
                {f.id === 'all' ? pick('Tất cả', 'All') : f.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            if (composerOpen) {
              resetForm();
            } else {
              setComposerOpen(true);
            }
          }}
          style={
            composerOpen
              ? { backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }
              : {
                  backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel))',
                  color: 'var(--accent-primary)'
                }
          }
          className="h-8 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all shrink-0"
        >
          {composerOpen ? <X size={12.5} /> : <Plus size={13} />}
          <span>{composerOpen ? pick('Đóng', 'Cancel') : pick('Tạo mới', 'New')}</span>
        </button>
      </div>

      {/* Inline Create / Edit Snippet Composer */}
      {composerOpen && (
        <form
          onSubmit={handleSave}
          style={{ backgroundColor: 'var(--bg-panel)' }}
          className="rounded-2xl p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder={pick('Từ khóa (vd: segtree)', 'Prefix (e.g. segtree)')}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
              className="h-8 px-3 rounded-full font-mono text-[11.5px] outline-none select-text"
            />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={pick('Tên mẫu (vd: Segment Tree)', 'Title (e.g. Segment Tree)')}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
              className="h-8 px-3 rounded-full text-[11.5px] outline-none select-text"
            />
            <CustomSelect
              value={language}
              size="xs"
              onChange={(v) => setLanguage(v as SnippetLanguage)}
              options={[
                { value: 'cpp', label: 'C / C++' },
                { value: 'java', label: 'Java' },
                { value: 'csharp', label: 'C# (.NET)' },
                { value: 'sql', label: 'SQL' },
                { value: 'python', label: 'Python' },
                { value: 'html', label: 'HTML' },
                { value: 'css', label: 'CSS' },
                { value: 'javascript', label: 'JavaScript' },
                { value: 'typescript', label: 'TypeScript / React' },
                { value: 'all', label: pick('Mọi ngôn ngữ', 'All languages') }
              ]}
            />
          </div>

          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={pick('Mô tả ngắn (tuỳ chọn)...', 'Short description (optional)...')}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
            className="w-full h-8 px-3 rounded-full text-[11.5px] outline-none select-text"
          />

          <textarea
            required
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={pick('Nội dung mã mẫu (dùng $0 đánh dấu con trỏ)...', 'Snippet body ($0 marks cursor)...')}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
            className="w-full p-3 rounded-xl font-mono text-[11.5px] leading-relaxed outline-none resize-y select-text"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="h-7 px-3 rounded-full text-[11.5px] font-semibold hover:text-[var(--text-primary)]"
            >
              {pick('Hủy', 'Cancel')}
            </button>
            <button
              type="submit"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
              className="h-7 px-3.5 rounded-full text-[11.5px] font-semibold hover:brightness-110 active:scale-95 transition-all"
            >
              {editingId ? pick('Cập nhật', 'Update') : pick('Lưu', 'Save')}
            </button>
          </div>
        </form>
      )}

      {/* Calm Unified Apple Grouped Snippet List */}
      <section className="space-y-1.5">
        <div className="px-1 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
          <span className="font-semibold">
            {pick('Thư viện mã mẫu', 'Snippet Library')} ({filtered.length})
          </span>
          <span className="opacity-70 hidden sm:inline">
            {pick('Gõ từ khóa + Tab trong Editor', 'Type prefix + Tab in Editor')}
          </span>
        </div>

        <div
          style={{ backgroundColor: 'var(--bg-panel)' }}
          className="rounded-2xl overflow-hidden"
        >
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs opacity-65" style={{ color: 'var(--text-secondary)' }}>
              {pick('Không tìm thấy snippet phù hợp.', 'No matching snippets found.')}
            </div>
          ) : (
            filtered.map((s, index) => {
              const isExpanded = expandedId === s.id;
              return (
                <div
                  key={s.id}
                  style={index > 0 ? { borderTop: `1px solid ${HAIRLINE}` } : undefined}
                >
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : s.id)}
                      className="min-w-0 flex-1 flex items-center gap-2 text-left group"
                    >
                      <code
                        style={{
                          backgroundColor: 'var(--bg-panel-alt)',
                          color: 'var(--accent-primary)'
                        }}
                        className="px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold shrink-0"
                      >
                        {s.prefix}
                      </code>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="text-[12.5px] font-medium truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {s.title}
                          </span>
                          <span
                            className="text-[9.5px] font-mono uppercase opacity-50 shrink-0"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {s.language}
                          </span>
                        </div>
                        {s.description && (
                          <div
                            className="text-[10.5px] truncate opacity-65"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {s.description}
                          </div>
                        )}
                      </div>
                      <ChevronDown
                        size={13}
                        style={{ color: 'var(--text-secondary)' }}
                        className={`shrink-0 opacity-50 group-hover:opacity-90 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {onInsertSnippet && (
                        <button
                          type="button"
                          onClick={() => {
                            onInsertSnippet(expandSnippetPlainText(s.body));
                            onCloseSettings?.();
                          }}
                          style={{
                            backgroundColor:
                              'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))',
                            color: 'var(--accent-primary)'
                          }}
                          className="h-6 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all"
                          title={pick('Chèn vào tệp đang mở', 'Insert into active editor')}
                        >
                          <ArrowDownToLine size={10.5} />
                          <span>{pick('Chèn', 'Insert')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(s)}
                        style={{
                          backgroundColor: 'var(--bg-panel-alt)',
                          color: copiedId === s.id ? '#10B981' : 'var(--text-secondary)'
                        }}
                        className="w-6 h-6 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] transition-colors"
                        title={pick('Sao chép', 'Copy')}
                      >
                        {copiedId === s.id ? <Check size={11} /> : <Copy size={11} />}
                      </button>
                      {!s.builtIn && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleEdit(s)}
                            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                            className="w-6 h-6 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] transition-colors"
                            title={pick('Sửa', 'Edit')}
                          >
                            <Pencil size={10.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCustomSnippet(s.id)}
                            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                            className="w-6 h-6 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-500/15 transition-colors"
                            title={pick('Xóa', 'Delete')}
                          >
                            <Trash2 size={10.5} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-3.5 pb-3">
                      <pre
                        style={{
                          backgroundColor: 'var(--bg-panel-alt)',
                          color: 'var(--text-primary)'
                        }}
                        className="p-2.5 rounded-xl font-mono text-[11px] leading-relaxed overflow-x-auto no-scrollbar max-h-40 select-text"
                      >
                        {expandSnippetPlainText(s.body)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
