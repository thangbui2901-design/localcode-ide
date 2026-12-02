import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Copy, Check, ArrowDownToLine, Pencil, X } from 'lucide-react';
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
  { id: 'cpp', label: 'C/C++' },
  { id: 'python', label: 'Python' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'javascript', label: 'JS' }
];

export const SnippetsSettingsSection: React.FC<SnippetsSettingsSectionProps> = ({
  onInsertSnippet,
  onCloseSettings
}) => {
  const { pick } = useI18n();
  const [snippets, setSnippets] = useState<CodeSnippet[]>(() => getAllSnippets());
  const [langFilter, setLangFilter] = useState<'all' | SnippetLanguage>('all');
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
    if (langFilter === 'all') return snippets;
    return snippets.filter((s) => s.language === 'all' || s.language === langFilter);
  }, [snippets, langFilter]);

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
    <div className="space-y-4">
      {/* Filter & Add Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="ios-segment-track p-0.5 rounded-full flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {LANG_FILTERS.map((f) => {
            const active = langFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setLangFilter(f.id)}
                style={active ? undefined : { color: 'var(--text-secondary)' }}
                className={`h-7 px-2.5 rounded-full text-[11px] transition-all shrink-0 ${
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
          style={{
            backgroundColor: composerOpen ? 'var(--bg-panel)' : 'var(--accent-primary)',
            color: composerOpen ? 'var(--text-secondary)' : '#FFFFFF'
          }}
          className="h-8 px-3.5 rounded-full text-[12px] font-semibold flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
        >
          {composerOpen ? <X size={13} /> : <Plus size={13.5} />}
          <span>
            {composerOpen ? pick('Đóng biểu mẫu', 'Cancel') : pick('Tạo Snippet', 'New Snippet')}
          </span>
        </button>
      </div>

      {/* Tip banner */}
      <p className="px-1 text-[11.5px] opacity-75" style={{ color: 'var(--text-secondary)' }}>
        {pick(
          'Gõ từ khóa (VD: fastio, cptemplate, dijkstra, htmlglass) ngay trong Editor rồi nhấn Tab/Enter để tự bung mã mẫu.',
          'Type any prefix (e.g. fastio, cptemplate, dijkstra, htmlglass) in the Editor and press Tab/Enter to expand.'
        )}
      </p>

      {/* Create / Edit Custom Snippet Card */}
      {composerOpen && (
        <form
          onSubmit={handleSave}
          style={{ backgroundColor: 'var(--bg-panel)' }}
          className="rounded-2xl p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {pick('Từ khóa gọi nhanh', 'Trigger prefix')}
              </label>
              <input
                type="text"
                required
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="VD: segtree"
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                className="w-full h-9 px-3 rounded-xl font-mono text-xs outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/45"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {pick('Tên mẫu', 'Title')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={pick('VD: Cây phân đoạn', 'e.g. Segment Tree')}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                className="w-full h-9 px-3 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/45"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {pick('Ngôn ngữ', 'Language')}
              </label>
              <CustomSelect
                value={language}
                onChange={(v) => setLanguage(v as SnippetLanguage)}
                options={[
                  { value: 'cpp', label: 'C / C++' },
                  { value: 'python', label: 'Python' },
                  { value: 'html', label: 'HTML' },
                  { value: 'css', label: 'CSS' },
                  { value: 'javascript', label: 'JavaScript' },
                  { value: 'all', label: pick('Mọi ngôn ngữ', 'All languages') }
                ]}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {pick('Mô tả ngắn (tùy chọn)', 'Short description (optional)')}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={pick('Gợi ý hiển thị khi gõ...', 'Shown in autocomplete...')}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
              className="w-full h-9 px-3 rounded-xl text-xs outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/45"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {pick('Nội dung mã mẫu (hỗ trợ $0 làm điểm dừng con trỏ)', 'Snippet body ($0 marks final cursor)')}
            </label>
            <textarea
              required
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="void solve() {\n    $0\n}"
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
              className="w-full p-3 rounded-xl font-mono text-xs leading-relaxed outline-none resize-y focus:ring-2 focus:ring-[var(--accent-primary)]/45"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="h-8 px-3.5 rounded-full text-xs font-semibold hover:text-[var(--text-primary)]"
            >
              {pick('Hủy', 'Cancel')}
            </button>
            <button
              type="submit"
              style={{ backgroundColor: 'var(--accent-primary)' }}
              className="h-8 px-4 rounded-full text-white text-xs font-semibold hover:brightness-110 active:scale-95 transition-all"
            >
              {editingId ? pick('Cập nhật', 'Update') : pick('Lưu Snippet', 'Save Snippet')}
            </button>
          </div>
        </form>
      )}

      {/* Snippet Cards List */}
      <div className="space-y-2">
        {filtered.map((s) => (
          <div
            key={s.id}
            style={{ backgroundColor: 'var(--bg-panel)' }}
            className="rounded-2xl p-3.5 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <code
                    style={{
                      backgroundColor:
                        'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                      color: 'var(--accent-primary)'
                    }}
                    className="px-2 py-0.5 rounded-md font-mono text-[11.5px] font-semibold"
                  >
                    {s.prefix}
                  </code>
                  <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {s.title}
                  </span>
                  <span
                    style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                    className="px-1.5 py-0.5 rounded-md text-[10px] font-mono uppercase"
                  >
                    {s.language}
                  </span>
                </div>
                {s.description && (
                  <p className="text-[11px] mt-1 opacity-70" style={{ color: 'var(--text-secondary)' }}>
                    {s.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onInsertSnippet && (
                  <button
                    type="button"
                    onClick={() => {
                      onInsertSnippet(expandSnippetPlainText(s.body));
                      onCloseSettings?.();
                    }}
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: '#FFFFFF'
                    }}
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                    title={pick('Chèn vào tệp đang mở', 'Insert into active editor')}
                  >
                    <ArrowDownToLine size={11.5} />
                    <span>{pick('Chèn', 'Insert')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(s)}
                  style={{ backgroundColor: 'var(--bg-panel-alt)', color: copiedId === s.id ? '#10B981' : 'var(--text-secondary)' }}
                  className="w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] transition-colors"
                  title={pick('Sao chép mã mẫu', 'Copy snippet')}
                >
                  {copiedId === s.id ? <Check size={12} /> : <Copy size={12} />}
                </button>
                {!s.builtIn && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEdit(s)}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] transition-colors"
                      title={pick('Sửa', 'Edit')}
                    >
                      <Pencil size={11.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCustomSnippet(s.id)}
                      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-rose-400 hover:bg-rose-500/15 transition-colors"
                      title={pick('Xóa', 'Delete')}
                    >
                      <Trash2 size={11.5} />
                    </button>
                  </>
                )}
              </div>
            </div>

            <pre
              style={{
                backgroundColor: 'var(--bg-panel-alt)',
                color: 'var(--text-primary)'
              }}
              className="p-2.5 rounded-xl font-mono text-[11px] leading-relaxed overflow-x-auto no-scrollbar max-h-28 opacity-85"
            >
              {expandSnippetPlainText(s.body)}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
};
