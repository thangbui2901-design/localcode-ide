import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  GitBranch,
  GitCommitHorizontal,
  GitCompare,
  GitPullRequest,
  GitMerge,
  ArrowRight,
  RefreshCw,
  ArrowDownToLine,
  ArrowUpFromLine,
  KeyRound,
  Eye,
  EyeOff,
  ExternalLink,
  Plus,
  Check,
  X,
  Lock,
  Globe,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  History,
  FileDiff,
  LogOut,
  Folder,
  Trash2,
  Copy,
  ShieldAlert
} from 'lucide-react';
import { FileNode, WorkspaceFile } from '../../types/ide';
import { AiSettings } from '../../services/geminiAi';
import {
  GitHubApiError,
  GitHubBranch,
  GitHubCommitSummary,
  GitHubFileChange,
  GitHubFolderBinding,
  GitHubMergeMethod,
  GitHubPagesInfo,
  GitHubPullRequest,
  GitHubRemoteSnapshot,
  GitHubRepo,
  GitHubSettings,
  computeWorkspaceDiff,
  createGitHubBranch,
  createGitHubPullRequest,
  createGitHubRepo,
  deleteGitHubBranch,
  enableGitHubPages,
  fetchRemoteTreeFiles,
  generateCommitMessageFromDiff,
  generatePrSummaryFromCommits,
  getGitHubPagesStatus,
  listGitHubBranches,
  listGitHubCommits,
  listGitHubPullRequests,
  listGitHubRepos,
  loadRemoteBaseline,
  mergeGitHubPullRequest,
  pushWorkspaceToGitHub,
  remotePathToLocalPath,
  saveRemoteBaseline,
  verifyGitHubToken
} from '../../services/githubSync';
import {
  authenticateNativeBiometric,
  isBiometricSecretsLockEnabled,
  isNativeIpadBridgeAvailable
} from '../../utils/nativeIpadBridge';
import { useI18n } from '../../utils/i18n';
import { islandLiveActions } from '../../utils/islandLiveStore';
import { hapticError, hapticLight, hapticSelection, hapticSuccess } from '../../utils/iosNative';
import { CustomSelect } from '../CustomSelect';
import { FileTypeIcon } from '../FileTypeIcon';
import { GitHubLogo } from '../GitHubLogo';
import { GitThreeWayPlan, buildGitThreeWayPlan } from '../../utils/threeWayMerge';
import type { GitConflictApplyPayload } from './GitConflictResolverModal';

const GitConflictResolverModal = React.lazy(() => import('./GitConflictResolverModal'));

/** 2-way elastic spring reveal drawer matching PiP / Timer / QuickTheme morph physics */
const GitSpringDrawer: React.FC<{
  open: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ open, className = '', children }) => {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);
  const [height, setHeight] = useState<number>(0);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const unmountRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      if (unmountRef.current) {
        window.clearTimeout(unmountRef.current);
        unmountRef.current = null;
      }
      setMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (innerRef.current && innerRef.current.scrollHeight > 0) {
          setHeight(innerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => setExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (mounted) {
      if (innerRef.current && innerRef.current.scrollHeight > 0) {
        setHeight(innerRef.current.scrollHeight);
      }
      const raf = window.requestAnimationFrame(() => setExpanded(false));
      unmountRef.current = window.setTimeout(() => {
        unmountRef.current = null;
        setMounted(false);
      }, 320);
      return () => {
        window.cancelAnimationFrame(raf);
        if (unmountRef.current) {
          window.clearTimeout(unmountRef.current);
          unmountRef.current = null;
        }
      };
    }
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      if (el.scrollHeight > 0) setHeight(el.scrollHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div
      style={{
        height: expanded ? `${height}px` : '0px',
        opacity: expanded ? 1 : 0,
        marginTop: expanded ? undefined : '0px',
        marginBottom: expanded ? undefined : '0px',
        overflow: 'hidden',
        transition: expanded
          ? 'height 0.4s cubic-bezier(0.32, 1.14, 0.38, 1), opacity 0.22s ease, margin 0.32s cubic-bezier(0.22, 1, 0.36, 1)'
          : 'height 0.28s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.16s ease, margin 0.26s cubic-bezier(0.32, 0.72, 0, 1)'
      }}
      className={`shrink-0 ${className}`}
    >
      <div
        ref={innerRef}
        style={{
          transform: expanded
            ? 'scale(1) translate3d(0, 0, 0)'
            : 'scale(0.92) translate3d(0, -10px, 0)',
          filter: expanded ? 'blur(0px)' : 'blur(5px)',
          transformOrigin: 'top center',
          transition: expanded
            ? 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.03s, filter 0.24s ease 0.03s'
            : 'transform 0.22s cubic-bezier(0.32, 0.72, 0, 1), filter 0.16s ease'
        }}
      >
        {children}
      </div>
    </div>
  );
};

interface GitHubPanelProps {
  files: WorkspaceFile[];
  tree: FileNode[];
  settings: GitHubSettings;
  aiSettings?: AiSettings;
  onUpdateSettings: (patch: Partial<GitHubSettings>) => void;
  onPullApply: (
    pulledFiles: Array<{ localPath: string; content: string }>,
    options: { deletedLocalPaths: string[]; scopeFolder: string; repoLabel: string }
  ) => Promise<void> | void;
  onPreviewGitDiff: (change: GitHubFileChange) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
  onClose: () => void;
  isSheet?: boolean;
}

interface SecretScanFinding {
  remotePath: string;
  kind: string;
  preview: string;
}

const SECRET_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Google / Gemini API Key', regex: /AIza[0-9A-Za-z_-]{35}/ },
  {
    label: 'GitHub Token',
    regex: /\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|gho_[A-Za-z0-9]{30,})\b/
  },
  { label: 'OpenRouter API Key', regex: /\bsk-or-v1-[A-Za-z0-9]{20,}\b/ },
  { label: 'Anthropic API Key', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { label: 'OpenAI / DeepSeek Key', regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}\b/ },
  { label: 'Groq API Key', regex: /\bgsk_[A-Za-z0-9]{20,}\b/ },
  { label: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'Private Key Block', regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ }
];

const SENSITIVE_FILE_RE = /(?:^|\/)(?:\.env(?:\.[^/]+)?|id_rsa|id_ed25519|.*\.(?:pem|key|p12|keystore))$/i;

function maskSecretSnippet(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 12) return `${clean.slice(0, 4)}••••`;
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

function scanStagedFilesForSecrets(stagedList: GitHubFileChange[]): SecretScanFinding[] {
  const findings: SecretScanFinding[] = [];
  for (const item of stagedList) {
    if (item.status === 'deleted') continue;
    const baseName = item.remotePath.split('/').pop() || item.remotePath;
    if (SENSITIVE_FILE_RE.test(item.remotePath) && !/\.env\.example$/i.test(baseName)) {
      findings.push({
        remotePath: item.remotePath,
        kind: 'Sensitive File',
        preview: baseName
      });
    }
    const content = item.localContent || '';
    if (!content || content.startsWith('data:')) continue;
    for (const pat of SECRET_PATTERNS) {
      const m = content.match(pat.regex);
      if (m) {
        findings.push({
          remotePath: item.remotePath,
          kind: pat.label,
          preview: maskSecretSnippet(m[0])
        });
        break;
      }
    }
  }
  return findings;
}

function formatRelDate(iso: string, isEn: boolean): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return isEn ? 'Just now' : 'Vừa xong';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isEn ? `${mins}m ago` : `${mins} phút trước`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isEn ? `${hrs}h ago` : `${hrs} giờ trước`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return isEn ? `${days}d ago` : `${days} ngày trước`;
  return new Date(ts).toLocaleDateString(isEn ? 'en-US' : 'vi-VN', {
    month: 'short',
    day: 'numeric'
  });
}

export const GitHubPanel: React.FC<GitHubPanelProps> = ({
  files,
  tree,
  settings,
  aiSettings,
  onUpdateSettings,
  onPullApply,
  onPreviewGitDiff,
  onNotify,
  onClose,
  isSheet = false
}) => {
  const { lang, isEn, pick } = useI18n();

  const [tokenEditorOpen, setTokenEditorOpen] = useState<boolean>(() => !settings.token.trim());
  const [draftToken, setDraftToken] = useState(settings.token);
  const [showTokenText, setShowTokenText] = useState(false);
  const [verifyingToken, setVerifyingToken] = useState(false);

  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [branches, setBranches] = useState<GitHubBranch[]>([]);
  const [commits, setCommits] = useState<GitHubCommitSummary[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);

  const [baseline, setBaseline] = useState<GitHubRemoteSnapshot | null>(() =>
    loadRemoteBaseline(settings.owner, settings.repo, settings.branch)
  );
  const [syncingState, setSyncingState] = useState<'idle' | 'fetching' | 'pulling' | 'pushing'>('idle');
  const [progressLabel, setProgressLabel] = useState('');
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    isConflict?: boolean;
    conflictPrUrl?: string;
  } | null>(null);
  const [secretGuard, setSecretGuard] = useState<{
    findings: SecretScanFinding[];
    forcePush: boolean;
  } | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<'changes' | 'prs' | 'history'>('changes');
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [commitMessage, setCommitMessage] = useState('');
  const [generatingMsg, setGeneratingMsg] = useState(false);
  const [lastPushUrl, setLastPushUrl] = useState<{ sha: string; url: string } | null>(null);

  // Pull Requests (Team Workflow)
  const [pullRequests, setPullRequests] = useState<GitHubPullRequest[]>([]);
  const [openPrCount, setOpenPrCount] = useState(0);
  const [prFilter, setPrFilter] = useState<'open' | 'closed'>('open');
  const [loadingPrs, setLoadingPrs] = useState(false);
  const [newPrOpen, setNewPrOpen] = useState(false);
  const [prHead, setPrHead] = useState('');
  const [prBase, setPrBase] = useState('');
  const [prTitle, setPrTitle] = useState('');
  const [prBody, setPrBody] = useState('');
  const [prDraft, setPrDraft] = useState(false);
  const [creatingPr, setCreatingPr] = useState(false);
  const [generatingPr, setGeneratingPr] = useState(false);
  const [confirmMergePrNumber, setConfirmMergePrNumber] = useState<number | null>(null);
  const [mergingPrNumber, setMergingPrNumber] = useState<number | null>(null);
  const [mergeMethod, setMergeMethod] = useState<GitHubMergeMethod>('squash');
  const [recentlyMergedBranch, setRecentlyMergedBranch] = useState<{
    branch: string;
    prNumber: number;
    baseRef: string;
  } | null>(null);
  const [deletingBranch, setDeletingBranch] = useState(false);

  // GitHub Pages 1-click deploy state
  const [pagesInfo, setPagesInfo] = useState<GitHubPagesInfo | null>(null);
  const [deployingPages, setDeployingPages] = useState(false);
  const [copiedPagesUrl, setCopiedPagesUrl] = useState(false);

  // Inline mini-creators for Repo & Branch
  const [newRepoOpen, setNewRepoOpen] = useState(false);
  const [newRepoName, setNewRepoName] = useState('');
  const [newRepoPrivate, setNewRepoPrivate] = useState(true);
  const [creatingRepo, setCreatingRepo] = useState(false);

  const [newBranchOpen, setNewBranchOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [creatingBranch, setCreatingBranch] = useState(false);

  // Pull confirmation dialog (when local workspace has uncommitted edits)
  const [confirmPullMode, setConfirmPullMode] = useState<'none' | 'prompt'>('none');

  // 3-Way Merge Conflict Resolver modal state
  const [conflictSession, setConflictSession] = useState<{
    plan: GitThreeWayPlan;
    latestRemote: GitHubRemoteSnapshot;
  } | null>(null);

  const hasToken = settings.token.trim().length > 0;
  const hasRepo = Boolean(settings.owner && settings.repo);
  const autoFetchedKeyRef = useRef<string>('');

  useEffect(() => {
    setDraftToken(settings.token);
  }, [settings.token]);

  // Top-level folders in workspace for optional scope mapping
  const topLevelFolders = useMemo(
    () => tree.filter((n) => n.type === 'folder').map((n) => n.name),
    [tree]
  );

  // Refresh cached baseline when switching repo/branch
  useEffect(() => {
    const cached = loadRemoteBaseline(settings.owner, settings.repo, settings.branch);
    setBaseline(cached);
    setErrorBanner(null);
    setLastPushUrl(null);
    setConfirmPullMode('none');
  }, [settings.owner, settings.repo, settings.branch]);

  // Reset post-merge branch cleanup banner & fetch GitHub Pages status when switching repositories
  useEffect(() => {
    setRecentlyMergedBranch(null);
    setPagesInfo(null);
    if (!hasToken || !hasRepo) return;
    let cancelled = false;
    void getGitHubPagesStatus(settings.token, settings.owner, settings.repo, lang)
      .then((info) => {
        if (!cancelled) setPagesInfo(info);
      })
      .catch(() => {
        if (!cancelled) setPagesInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [hasToken, hasRepo, settings.token, settings.owner, settings.repo, lang]);

  const buildFolderBindingsPatch = useCallback(
    (scope: string, owner: string, repo: string, branch: string): Record<string, GitHubFolderBinding> => ({
      ...(settings.folderBindings || {}),
      ...(owner && repo ? { [scope]: { owner, repo, branch: branch || 'main' } } : {})
    }),
    [settings.folderBindings]
  );

  // Load repositories whenever token becomes valid
  const loadRepos = useCallback(
    async (tok = settings.token) => {
      if (!tok.trim()) return;
      setLoadingRepos(true);
      setErrorBanner(null);
      try {
        const list = await listGitHubRepos(tok, lang);
        setRepos(list);
      } catch (err) {
        setErrorBanner({
          message: err instanceof Error ? err.message : String(err)
        });
      } finally {
        setLoadingRepos(false);
      }
    },
    [settings.token, lang]
  );

  useEffect(() => {
    if (hasToken) {
      void loadRepos(settings.token);
    } else {
      setRepos([]);
      setBranches([]);
      setCommits([]);
    }
  }, [hasToken, settings.token, loadRepos]);

  // Load branches + commits whenever repo changes
  const loadBranchesAndCommits = useCallback(async () => {
    if (!hasToken || !hasRepo) {
      setBranches([]);
      setCommits([]);
      return;
    }
    try {
      const brList = await listGitHubBranches(settings.token, settings.owner, settings.repo, lang);
      setBranches(brList);

      // Brand-new / empty repository on GitHub (0 branches, 0 commits)
      if (brList.length === 0) {
        setCommits([]);
        setBaseline((prev) =>
          prev ?? { commitSha: null, files: {}, fetchedAt: Date.now(), isEmpty: true }
        );
        return;
      }

      const activeBranch = brList.some((b) => b.name === settings.branch)
        ? settings.branch
        : brList[0].name;

      if (activeBranch !== settings.branch) {
        onUpdateSettings({ branch: activeBranch });
      }

      const cmList = await listGitHubCommits(
        settings.token,
        settings.owner,
        settings.repo,
        activeBranch,
        10,
        lang
      );
      setCommits(cmList);
    } catch (err) {
      setErrorBanner({
        message: err instanceof Error ? err.message : String(err)
      });
    }
  }, [hasToken, hasRepo, settings.token, settings.owner, settings.repo, settings.branch, lang, onUpdateSettings]);

  useEffect(() => {
    void loadBranchesAndCommits();
  }, [loadBranchesAndCommits]);

  // Load Pull Requests for current repository
  const loadPullRequests = useCallback(
    async (filterState: 'open' | 'closed' = prFilter) => {
      if (!hasToken || !hasRepo) {
        setPullRequests([]);
        setOpenPrCount(0);
        return;
      }
      setLoadingPrs(true);
      try {
        const list = await listGitHubPullRequests(
          settings.token,
          settings.owner,
          settings.repo,
          filterState,
          lang
        );
        setPullRequests(list);
        if (filterState === 'open') {
          setOpenPrCount(list.length);
        }
      } catch (err) {
        setErrorBanner({
          message: err instanceof Error ? err.message : String(err)
        });
      } finally {
        setLoadingPrs(false);
      }
    },
    [hasToken, hasRepo, settings.token, settings.owner, settings.repo, prFilter, lang]
  );

  useEffect(() => {
    setNewPrOpen(false);
    setConfirmMergePrNumber(null);
    void loadPullRequests(prFilter);
  }, [loadPullRequests, prFilter]);

  // Compute live diff between local workspace & cached remote baseline
  const changes = useMemo<GitHubFileChange[]>(() => {
    if (!baseline) return [];
    return computeWorkspaceDiff(files, baseline.files, settings.scopeFolder);
  }, [files, baseline, settings.scopeFolder]);

  // Keep selectedPaths synced with available changes (auto-select added & modified, keep deleted explicit or auto)
  useEffect(() => {
    setSelectedPaths((prev) => {
      const validSet = new Set(changes.map((c) => c.remotePath));
      const next = new Set<string>();
      for (const c of changes) {
        if (prev.size === 0 || prev.has(c.remotePath) || c.status !== 'deleted') {
          if (validSet.has(c.remotePath)) next.add(c.remotePath);
        }
      }
      // If user explicitly unchecked everything while changes existed, preserve unless changes list changed
      return next;
    });
  }, [changes.map((c) => `${c.status}:${c.remotePath}`).join('|')]);

  const handleConnectToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftToken.trim();
    if (!cleaned) return;
    setVerifyingToken(true);
    setErrorBanner(null);
    try {
      const user = await verifyGitHubToken(cleaned, lang);
      onUpdateSettings({
        token: cleaned,
        userLogin: user.login,
        userAvatar: user.avatarUrl
      });
      setTokenEditorOpen(false);
      hapticSuccess();
      onNotify(
        pick(`Đã kết nối GitHub @${user.login}`, `Connected to GitHub @${user.login}`),
        'success'
      );
      await loadRepos(cleaned);
    } catch (err) {
      hapticError();
      setErrorBanner({
        message: err instanceof Error ? err.message : String(err)
      });
    } finally {
      setVerifyingToken(false);
    }
  };

  const handleDisconnect = () => {
    hapticLight();
    onUpdateSettings({
      token: '',
      owner: '',
      repo: '',
      branch: 'main',
      userLogin: undefined,
      userAvatar: undefined
    });
    setDraftToken('');
    setBaseline(null);
    setRepos([]);
    setBranches([]);
    setCommits([]);
    setPullRequests([]);
    setOpenPrCount(0);
    setNewPrOpen(false);
    autoFetchedKeyRef.current = '';
    setTokenEditorOpen(true);
    onNotify(pick('Đã ngắt kết nối GitHub', 'Disconnected GitHub account'), 'info');
  };

  const handleFetchRemote = useCallback(async (): Promise<GitHubRemoteSnapshot | null> => {
    if (!hasToken || !hasRepo) return null;
    setSyncingState('fetching');
    setErrorBanner(null);
    setProgressLabel(pick('Đang tải danh sách tệp từ GitHub...', 'Fetching remote tree...'));
    try {
      const snap = await fetchRemoteTreeFiles(
        settings.token,
        settings.owner,
        settings.repo,
        settings.branch,
        (done, total) => {
          if (total > 0) {
            setProgressLabel(
              pick(`Đang đọc tệp (${done}/${total})...`, `Reading remote files (${done}/${total})...`)
            );
          }
        },
        lang
      );
      setBaseline(snap);
      onUpdateSettings({ lastSyncedAt: Date.now() });
      await loadBranchesAndCommits();
      hapticLight();
      return snap;
    } catch (err) {
      hapticError();
      setErrorBanner({
        message: err instanceof Error ? err.message : String(err)
      });
      return null;
    } finally {
      setSyncingState('idle');
      setProgressLabel('');
    }
  }, [hasToken, hasRepo, settings.token, settings.owner, settings.repo, settings.branch, lang, onUpdateSettings, loadBranchesAndCommits, pick]);

  // Auto-fetch baseline once when opening/switching to a repo+branch that has no cached baseline yet
  // so the file diff & Commit & Push composer appear immediately without an extra manual click.
  useEffect(() => {
    if (!hasToken || !hasRepo || baseline || syncingState !== 'idle') return;
    const key = `${settings.owner}/${settings.repo}@${settings.branch}`;
    if (autoFetchedKeyRef.current === key) return;
    autoFetchedKeyRef.current = key;
    void handleFetchRemote();
  }, [hasToken, hasRepo, baseline, syncingState, settings.owner, settings.repo, settings.branch, handleFetchRemote]);

  const executePull = async (removeMissingLocal: boolean) => {
    setConfirmPullMode('none');
    setSyncingState('pulling');
    setErrorBanner(null);
    const initLabel = pick(`Đang kéo code từ ${settings.branch}...`, `Pulling from ${settings.branch}...`);
    setProgressLabel(initLabel);
    islandLiveActions.startSync({
      provider: 'github',
      label: initLabel,
      metaTag: settings.branch
    });
    try {
      const snap = await fetchRemoteTreeFiles(
        settings.token,
        settings.owner,
        settings.repo,
        settings.branch,
        (done, total) => {
          if (total > 0) {
            const stepLbl = pick(`Đang tải về (${done}/${total})...`, `Downloading (${done}/${total})...`);
            setProgressLabel(stepLbl);
            islandLiveActions.updateSync({
              label: stepLbl,
              percent: Math.round((done / total) * 100)
            });
          }
        },
        lang
      );
      setBaseline(snap);
      const pulledEntries = Object.entries(snap.files).map(([remotePath, content]) => ({
        localPath: remotePathToLocalPath(remotePath, settings.scopeFolder),
        content
      }));

      const deletedLocalPaths: string[] = [];
      if (removeMissingLocal) {
        const remoteLocalSet = new Set(pulledEntries.map((p) => p.localPath));
        const cleanScope = settings.scopeFolder.trim().replace(/^\/+|\/+$/g, '');
        for (const f of files) {
          const inScope = !cleanScope || f.path.startsWith(`${cleanScope}/`);
          if (inScope && !remoteLocalSet.has(f.path)) {
            deletedLocalPaths.push(f.path);
          }
        }
      }

      await onPullApply(pulledEntries, {
        deletedLocalPaths,
        scopeFolder: settings.scopeFolder,
        repoLabel: `${settings.owner}/${settings.repo}`
      });
      onUpdateSettings({ lastSyncedAt: Date.now() });
      await loadBranchesAndCommits();
      hapticSuccess();
      islandLiveActions.finishSync({
        provider: 'github',
        label: pick(`Đã đồng bộ ${settings.repo}`, `Synced ${settings.repo}`),
        metaTag: settings.branch
      });
    } catch (err) {
      hapticError();
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner({ message: msg });
      islandLiveActions.failSync('github', msg);
    } finally {
      setSyncingState('idle');
      setProgressLabel('');
    }
  };

  const handleRequestPull = () => {
    if (!hasToken || !hasRepo) return;
    if (changes.length > 0) {
      setConfirmPullMode('prompt');
      return;
    }
    void executePull(false);
  };

  /** Fetch latest remote without overwriting baseline, compute 3-Way Merge plan, and open resolver if needed */
  const handleStartThreeWayMerge = async () => {
    if (!hasToken || !hasRepo || syncingState !== 'idle') return;
    setConfirmPullMode('none');
    setSyncingState('pulling');
    setErrorBanner(null);
    const mergeStartLbl = pick(
      'Đang so sánh 3 chiều (Base · Máy · GitHub)...',
      'Computing 3-way merge (Base · Local · GitHub)...'
    );
    setProgressLabel(mergeStartLbl);
    islandLiveActions.startSync({
      provider: 'github',
      label: pick('Đang so sánh bản GitHub...', 'Comparing with GitHub...'),
      metaTag: settings.branch
    });
    try {
      const latestRemote = await fetchRemoteTreeFiles(
        settings.token,
        settings.owner,
        settings.repo,
        settings.branch,
        (done, total) => {
          if (total > 0) {
            const lbl = pick(`Đang tải bản GitHub (${done}/${total})...`, `Fetching GitHub files (${done}/${total})...`);
            setProgressLabel(lbl);
            islandLiveActions.updateSync({ label: lbl, percent: Math.round((done / total) * 100) });
          }
        },
        lang,
        false
      );

      const baseFiles = baseline?.files ?? {};
      const plan = buildGitThreeWayPlan(files, baseFiles, latestRemote.files, settings.scopeFolder);

      if (plan.conflictedFiles.length === 0 && plan.autoMergedFiles.length === 0) {
        // Zero overlapping edits — fast-forward clean remote updates & advance baseline!
        if (plan.cleanRemoteUpdates.length > 0 || plan.cleanRemoteDeletes.length > 0) {
          await onPullApply(
            plan.cleanRemoteUpdates.map((u) => ({ localPath: u.localPath, content: u.content })),
            {
              deletedLocalPaths: plan.cleanRemoteDeletes,
              scopeFolder: settings.scopeFolder,
              repoLabel: `${settings.owner}/${settings.repo}`
            }
          );
        }
        saveRemoteBaseline(settings.owner, settings.repo, settings.branch, latestRemote);
        setBaseline(latestRemote);
        onUpdateSettings({ lastSyncedAt: Date.now() });
        await loadBranchesAndCommits();
        hapticSuccess();
        islandLiveActions.finishSync({
          provider: 'github',
          label: pick(`Đã đồng bộ ${settings.repo}`, `Synced ${settings.repo}`),
          metaTag: settings.branch
        });
        onNotify(
          pick(
            'Không có xung đột! Đã đồng bộ mốc GitHub mới nhất — bạn có thể Commit & Push ngay.',
            'No conflicts! Synced latest GitHub baseline — ready to Commit & Push.'
          ),
          'success'
        );
        return;
      }

      islandLiveActions.clearSyncIfSyncing('github');
      setConflictSession({ plan, latestRemote });
      hapticSelection();
    } catch (err) {
      hapticError();
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner({ message: msg });
      islandLiveActions.failSync('github', msg);
    } finally {
      setSyncingState('idle');
      setProgressLabel('');
    }
  };

  const handleApplyThreeWayResolution = async (payload: GitConflictApplyPayload) => {
    if (!conflictSession) return;
    const { latestRemote } = conflictSession;

    if (payload.mergedFiles.length > 0 || payload.deletedLocalPaths.length > 0) {
      await onPullApply(payload.mergedFiles, {
        deletedLocalPaths: payload.deletedLocalPaths,
        scopeFolder: settings.scopeFolder,
        repoLabel: `${settings.owner}/${settings.repo}`
      });
    }

    saveRemoteBaseline(settings.owner, settings.repo, settings.branch, latestRemote);
    setBaseline(latestRemote);
    setConflictSession(null);
    setErrorBanner(null);
    onUpdateSettings({ lastSyncedAt: Date.now() });
    await loadBranchesAndCommits();
    hapticSuccess();
    onNotify(
      pick(
        `Đã gộp xong${
          payload.resolvedConflictFilesCount > 0
            ? ` ${payload.resolvedConflictFilesCount} tệp xung đột`
            : ''
        }${
          payload.autoMergedCount > 0 ? ` + ${payload.autoMergedCount} tệp tự gộp` : ''
        }. Bấm Commit & Push để đẩy lên GitHub!`,
        `Merged${
          payload.resolvedConflictFilesCount > 0
            ? ` ${payload.resolvedConflictFilesCount} conflicted`
            : ''
        }${
          payload.autoMergedCount > 0 ? ` + ${payload.autoMergedCount} auto-merged` : ''
        } file(s). Ready to Commit & Push!`
      ),
      'success'
    );
  };

  const handlePush = async (forcePush = false, bypassSecretGuard = false) => {
    if (!hasToken || !hasRepo || syncingState !== 'idle') return;
    const stagedList = changes.filter((c) => selectedPaths.has(c.remotePath));
    if (stagedList.length === 0) {
      onNotify(pick('Chưa chọn tệp nào để đẩy lên GitHub', 'Select at least one file to push'), 'info');
      return;
    }

    if (!bypassSecretGuard) {
      const detected = scanStagedFilesForSecrets(stagedList);
      if (detected.length > 0) {
        setSecretGuard({ findings: detected, forcePush });
        hapticError();
        onNotify(
          pick(
            `Phát hiện ${detected.length} rủi ro lộ API Key / tệp bí mật trước khi Push!`,
            `Blocked Push: ${detected.length} potential secret(s) detected!`
          ),
          'error'
        );
        return;
      }
    }

    setSecretGuard(null);
    const finalMsg =
      commitMessage.trim() ||
      (await generateCommitMessageFromDiff(stagedList, undefined, lang));

    setSyncingState('pushing');
    setErrorBanner(null);
    setLastPushUrl(null);
    islandLiveActions.startSync({
      provider: 'github',
      label: pick(
        `Đang push ${stagedList.length} tệp lên ${settings.branch}...`,
        `Pushing ${stagedList.length} file${stagedList.length > 1 ? 's' : ''} to ${settings.branch}...`
      ),
      metaTag: settings.branch
    });
    try {
      const res = await pushWorkspaceToGitHub({
        token: settings.token,
        owner: settings.owner,
        repo: settings.repo,
        branch: settings.branch,
        scopeFolder: settings.scopeFolder,
        message: finalMsg,
        changes,
        selectedRemotePaths: selectedPaths,
        expectedParentSha: baseline?.commitSha ?? null,
        remoteFiles: baseline?.files ?? {},
        forcePush,
        lang,
        onStatus: (label) => {
          setProgressLabel(label);
          const fracMatch = label.match(/(\d+)\s*\/\s*(\d+)/);
          const pct =
            fracMatch && Number(fracMatch[2]) > 0
              ? Math.min(96, Math.round((Number(fracMatch[1]) / Number(fracMatch[2])) * 100))
              : null;
          islandLiveActions.updateSync({ label, percent: pct });
        }
      });

      setBaseline({
        commitSha: res.commitSha,
        files: res.nextRemoteFiles,
        fetchedAt: Date.now()
      });
      setCommitMessage('');
      setLastPushUrl({ sha: res.shortSha, url: res.htmlUrl });
      onUpdateSettings({ lastSyncedAt: Date.now() });
      await loadBranchesAndCommits();
      hapticSuccess();
      islandLiveActions.finishSync({
        provider: 'github',
        label: pick(
          `Đã push ${res.pushedCount} tệp lên ${settings.branch}`,
          `Pushed ${res.pushedCount} file${res.pushedCount > 1 ? 's' : ''} to ${settings.branch}`
        ),
        metaTag: res.shortSha,
        actionUrl: res.htmlUrl
      });
      onNotify(
        pick(
          `Đã Push ${res.pushedCount} tệp lên ${settings.repo}@${settings.branch} (${res.shortSha})`,
          `Pushed ${res.pushedCount} file${res.pushedCount > 1 ? 's' : ''} to ${settings.repo}@${settings.branch} (${res.shortSha})`
        ),
        'success'
      );
    } catch (err) {
      hapticError();
      const isConflict = err instanceof GitHubApiError && err.code === 'REMOTE_AHEAD';
      const msg = err instanceof Error ? err.message : String(err);
      setErrorBanner({
        message: msg,
        isConflict
      });
      islandLiveActions.failSync('github', msg);
    } finally {
      setSyncingState('idle');
      setProgressLabel('');
    }
  };

  const handleSuggestCommitMsg = async () => {
    const stagedList = changes.filter((c) => selectedPaths.has(c.remotePath));
    if (stagedList.length === 0 || generatingMsg) return;
    setGeneratingMsg(true);
    try {
      const suggestion = await generateCommitMessageFromDiff(stagedList, aiSettings, lang);
      if (suggestion) {
        setCommitMessage(suggestion);
        hapticLight();
      }
    } finally {
      setGeneratingMsg(false);
    }
  };

  const handleCreateRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRepoName.trim() || creatingRepo) return;
    setCreatingRepo(true);
    setErrorBanner(null);
    try {
      const created = await createGitHubRepo(settings.token, newRepoName, newRepoPrivate, '', lang);
      setRepos((prev) => [created, ...prev]);
      onUpdateSettings({
        owner: created.owner,
        repo: created.name,
        branch: created.defaultBranch || 'main',
        folderBindings: buildFolderBindingsPatch(
          settings.scopeFolder,
          created.owner,
          created.name,
          created.defaultBranch || 'main'
        )
      });
      setNewRepoName('');
      setNewRepoOpen(false);
      hapticSuccess();
      onNotify(
        pick(`Đã tạo repository ${created.fullName}`, `Created repository ${created.fullName}`),
        'success'
      );
      // Fetch initial README from auto_init repo
      setTimeout(() => {
        void handleFetchRemote();
      }, 650);
    } catch (err) {
      hapticError();
      setErrorBanner({ message: err instanceof Error ? err.message : String(err) });
    } finally {
      setCreatingRepo(false);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranchName.trim() || creatingBranch || !hasRepo) return;
    const baseSha =
      branches.find((b) => b.name === settings.branch)?.commitSha || baseline?.commitSha;
    if (!baseSha) {
      setErrorBanner({
        message: pick(
          'Cần có ít nhất 1 commit trước khi tạo nhánh mới.',
          'At least one commit is required before creating a new branch.'
        )
      });
      return;
    }
    setCreatingBranch(true);
    setErrorBanner(null);
    try {
      const cleanName = newBranchName.trim().replace(/\s+/g, '-');
      await createGitHubBranch(settings.token, settings.owner, settings.repo, cleanName, baseSha, lang);
      // Inherit current branch baseline immediately so Commit & Push stays visible without refetching
      if (baseline) {
        saveRemoteBaseline(settings.owner, settings.repo, cleanName, {
          ...baseline,
          commitSha: baseSha,
          fetchedAt: Date.now()
        });
      }
      onUpdateSettings({
        branch: cleanName,
        folderBindings: buildFolderBindingsPatch(
          settings.scopeFolder,
          settings.owner,
          settings.repo,
          cleanName
        )
      });
      setNewBranchName('');
      setNewBranchOpen(false);
      hapticSuccess();
      onNotify(
        pick(`Đã tạo & chuyển sang nhánh ${cleanName}`, `Created & switched to branch ${cleanName}`),
        'success'
      );
      await loadBranchesAndCommits();
    } catch (err) {
      hapticError();
      setErrorBanner({ message: err instanceof Error ? err.message : String(err) });
    } finally {
      setCreatingBranch(false);
    }
  };

  const togglePathSelection = (remotePath: string) => {
    hapticSelection();
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(remotePath)) next.delete(remotePath);
      else next.add(remotePath);
      return next;
    });
  };

  const allSelected = changes.length > 0 && selectedPaths.size === changes.length;
  const toggleSelectAll = () => {
    hapticSelection();
    if (allSelected) {
      setSelectedPaths(new Set());
    } else {
      setSelectedPaths(new Set(changes.map((c) => c.remotePath)));
    }
  };

  const stagedCount = changes.filter((c) => selectedPaths.has(c.remotePath)).length;
  const busy = syncingState !== 'idle';
  const currentRepoObj = repos.find((r) => r.owner === settings.owner && r.name === settings.repo);
  const defaultBranchName = currentRepoObj?.defaultBranch || branches[0]?.name || 'main';
  const isOnFeatureBranch = Boolean(hasRepo && settings.branch && settings.branch !== defaultBranchName);

  const openNewPrComposer = () => {
    hapticSelection();
    const base = defaultBranchName;
    const altBranch = branches.find((b) => b.name !== base)?.name;
    const head = settings.branch && settings.branch !== base ? settings.branch : altBranch || settings.branch || base;
    setPrHead(head);
    setPrBase(base);
    setActiveSubTab('prs');
    setNewPrOpen(true);
    setErrorBanner(null);
  };

  const handleSuggestPrSummary = async () => {
    if (!hasRepo || !prHead || generatingPr) return;
    setGeneratingPr(true);
    try {
      const headCommits =
        prHead === settings.branch
          ? commits
          : await listGitHubCommits(settings.token, settings.owner, settings.repo, prHead, 10, lang);
      const summary = await generatePrSummaryFromCommits(
        prHead,
        prBase || defaultBranchName,
        headCommits,
        aiSettings,
        lang
      );
      if (summary.title) setPrTitle(summary.title);
      if (summary.body) setPrBody(summary.body);
      hapticLight();
    } finally {
      setGeneratingPr(false);
    }
  };

  const handleCreatePr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasRepo || creatingPr) return;
    const head = prHead || settings.branch;
    const base = prBase || defaultBranchName;
    if (!head || !base || head === base) {
      setErrorBanner({
        message: pick(
          'Hãy chọn 2 nhánh khác nhau (tạo nhánh tính năng mới bằng nút + ở trên trước khi mở PR).',
          'Pick two different branches (create a feature branch with + above before opening a PR).'
        )
      });
      return;
    }

    setCreatingPr(true);
    setErrorBanner(null);
    try {
      const finalTitle =
        prTitle.trim() ||
        pick(`Gộp ${head} vào ${base}`, `Merge ${head} into ${base}`);
      const created = await createGitHubPullRequest(
        settings.token,
        settings.owner,
        settings.repo,
        {
          title: finalTitle,
          body: prBody,
          head,
          base,
          draft: prDraft
        },
        lang
      );
      setPrTitle('');
      setPrBody('');
      setPrDraft(false);
      setNewPrOpen(false);
      setPrFilter('open');
      hapticSuccess();
      onNotify(
        pick(`Đã tạo PR #${created.number}: ${created.title}`, `Created PR #${created.number}: ${created.title}`),
        'success'
      );
      await loadPullRequests('open');
    } catch (err) {
      hapticError();
      setErrorBanner({ message: err instanceof Error ? err.message : String(err) });
    } finally {
      setCreatingPr(false);
    }
  };

  const handleMergePr = async (pr: GitHubPullRequest) => {
    if (!hasRepo || mergingPrNumber !== null) return;
    setMergingPrNumber(pr.number);
    setErrorBanner(null);
    try {
      await mergeGitHubPullRequest(
        settings.token,
        settings.owner,
        settings.repo,
        pr.number,
        mergeMethod,
        lang
      );
      setConfirmMergePrNumber(null);
      if (pr.headRef && pr.headRef !== defaultBranchName) {
        setRecentlyMergedBranch({
          branch: pr.headRef,
          prNumber: pr.number,
          baseRef: pr.baseRef || defaultBranchName
        });
      }
      hapticSuccess();
      onNotify(
        pick(
          `Đã gộp PR #${pr.number} vào ${pr.baseRef}`,
          `Merged PR #${pr.number} into ${pr.baseRef}`
        ),
        'success'
      );
      await Promise.all([loadPullRequests(prFilter), loadBranchesAndCommits()]);
    } catch (err) {
      hapticError();
      const isMergeConflict = err instanceof GitHubApiError && err.code === 'MERGE_CONFLICT';
      setErrorBanner({
        message: err instanceof Error ? err.message : String(err),
        conflictPrUrl: isMergeConflict ? pr.htmlUrl : undefined
      });
    } finally {
      setMergingPrNumber(null);
    }
  };

  const handleDeleteMergedBranch = async () => {
    if (!hasRepo || !recentlyMergedBranch || deletingBranch) return;
    const { branch: targetBranch, baseRef } = recentlyMergedBranch;
    setDeletingBranch(true);
    setErrorBanner(null);
    try {
      await deleteGitHubBranch(settings.token, settings.owner, settings.repo, targetBranch, lang);
      setRecentlyMergedBranch(null);
      if (settings.branch === targetBranch) {
        const nextBranch = baseRef || defaultBranchName;
        onUpdateSettings({
          branch: nextBranch,
          folderBindings: buildFolderBindingsPatch(
            settings.scopeFolder,
            settings.owner,
            settings.repo,
            nextBranch
          )
        });
      }
      hapticSuccess();
      onNotify(
        pick(`Đã xóa nhánh ${targetBranch} trên GitHub`, `Deleted branch ${targetBranch} on GitHub`),
        'success'
      );
      await loadBranchesAndCommits();
    } catch (err) {
      hapticError();
      setErrorBanner({ message: err instanceof Error ? err.message : String(err) });
    } finally {
      setDeletingBranch(false);
    }
  };

  return (
    <div
      style={{
        background:
          'radial-gradient(360px circle at 88% 2%, color-mix(in srgb, var(--accent-primary) 12%, transparent), transparent 68%), var(--bg-panel)',
        color: 'var(--text-primary)'
      }}
      className={`h-full flex flex-col overflow-hidden relative select-none ${
        isSheet ? 'rounded-t-[28px]' : ''
      }`}
    >
      {/* ==================== BORDERLESS SCULPTED HEADER ==================== */}
      <div className="px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            style={{
              background:
                'radial-gradient(28px circle at 30% 25%, color-mix(in srgb, var(--accent-primary) 22%, transparent), transparent 75%), var(--bg-panel-alt)',
              color: 'var(--text-primary)'
            }}
            className="w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0"
          >
            <GitHubLogo size={16} />
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[13.5px] font-bold tracking-tight truncate">GitHub</span>
            {hasToken && settings.userLogin && (
              <span
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  color: 'var(--text-secondary)'
                }}
                className="h-6 px-2 rounded-full text-[10px] font-semibold truncate max-w-[118px] flex items-center gap-1.5"
              >
                {settings.userAvatar && (
                  <img
                    src={settings.userAvatar}
                    alt={settings.userLogin}
                    className="w-3.5 h-3.5 rounded-full object-cover shrink-0"
                  />
                )}
                <span className="truncate">@{settings.userLogin}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {hasRepo && (
            <a
              href={`https://github.com/${settings.owner}/${settings.repo}/tree/${encodeURIComponent(settings.branch)}`}
              target="_blank"
              rel="noreferrer"
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
              title={pick('Mở repository trên GitHub.com', 'Open repository on GitHub.com')}
            >
              <ExternalLink size={12.5} />
            </a>
          )}

          <button
            type="button"
            onClick={() => {
              hapticLight();
              setTokenEditorOpen((v) => !v);
            }}
            style={{
              backgroundColor: tokenEditorOpen
                ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))'
                : 'var(--bg-panel-alt)',
              color: tokenEditorOpen ? 'var(--accent-primary)' : 'var(--text-secondary)'
            }}
            className="relative w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
            title={
              hasToken
                ? pick('Quản lý GitHub Token (đã kết nối)', 'Manage GitHub Token (connected)')
                : pick('Nhập GitHub Token', 'Enter GitHub Token')
            }
          >
            <KeyRound size={12.5} />
            <span
              className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                hasToken ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
            title={pick('Đóng bảng GitHub', 'Close GitHub panel')}
          >
            <X size={13.5} />
          </button>
        </div>
      </div>

      {/* ==================== INLINE TOKEN DRAWER (2-WAY SPRING MORPH) ==================== */}
      <GitSpringDrawer open={tokenEditorOpen}>
        <form
          onSubmit={handleConnectToken}
          style={{
            background:
              'radial-gradient(200px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), var(--bg-panel-alt)',
            border: '1px solid color-mix(in srgb, var(--text-primary) 9%, transparent)',
            boxShadow: '0 16px 36px -18px rgba(0, 0, 0, 0.55)'
          }}
          className="liquid-glass-surface mx-3 mb-2.5 p-3.5 rounded-[20px] space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold flex items-center gap-1.5">
              <KeyRound size={12.5} style={{ color: 'var(--accent-primary)' }} />
              <span>GitHub Personal Access Token</span>
            </span>
            <a
              href="https://github.com/settings/personal-access-tokens/new"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent-primary)' }}
              className="text-[11px] font-semibold hover:underline flex items-center gap-1"
            >
              <span>{pick('Tạo Token', 'Create Token')}</span>
              <ExternalLink size={10} />
            </a>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              style={{ backgroundColor: 'var(--bg-panel)' }}
              className="flex-1 h-9 px-3 rounded-full flex items-center gap-1.5"
            >
              <input
                type={showTokenText ? 'text' : 'password'}
                value={draftToken}
                onChange={(e) => setDraftToken(e.target.value)}
                placeholder="github_pat_... / ghp_..."
                style={{ color: 'var(--text-primary)' }}
                className="flex-1 min-w-0 bg-transparent font-mono text-xs outline-none select-text"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!showTokenText && isNativeIpadBridgeAvailable() && isBiometricSecretsLockEnabled()) {
                    const auth = await authenticateNativeBiometric(
                      'Xác thực để xem GitHub Token'
                    );
                    if (!auth.authenticated) return;
                  }
                  setShowTokenText((v) => !v);
                }}
                style={{ color: 'var(--text-secondary)' }}
                className="p-1 hover:text-[var(--text-primary)]"
              >
                {showTokenText ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>

            <button
              type="submit"
              disabled={verifyingToken || !draftToken.trim()}
              style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
              className="h-9 px-3.5 rounded-full text-xs font-bold shrink-0 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-1"
            >
              {verifyingToken ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12.5} />}
              <span>{pick('Kết nối', 'Connect')}</span>
            </button>
          </div>

          <div className="flex items-start justify-between gap-2">
            <p className="text-[10.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {pick(
                'Lưu cục bộ trên máy. Cấp quyền Repository → Contents (Read & Write) để Pull & Push.',
                'Stored locally on device. Grant Repository → Contents (Read & Write) for Pull & Push.'
              )}
            </p>
            {hasToken && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="text-[10.5px] font-semibold text-rose-400 hover:text-rose-300 shrink-0 inline-flex items-center gap-1"
              >
                <LogOut size={11} />
                <span>{pick('Đăng xuất', 'Disconnect')}</span>
              </button>
            )}
          </div>
        </form>
      </GitSpringDrawer>

      {/* ==================== PRE-PUSH SECRET SCANNER GUARD ==================== */}
      <GitSpringDrawer open={Boolean(secretGuard)}>
        {secretGuard && (
          <div
            style={{
              background:
                'radial-gradient(240px circle at 10% 0%, rgba(245, 158, 11, 0.2), transparent 72%), color-mix(in srgb, var(--bg-panel-alt) 95%, transparent)',
              boxShadow: '0 18px 40px -18px rgba(0, 0, 0, 0.55)'
            }}
            className="mx-3 mb-2.5 p-3.5 rounded-[20px] space-y-2.5 shrink-0"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-400">
                <ShieldAlert size={15} className="shrink-0" />
                <span className="text-[12px] font-bold">
                  {pick('Cảnh báo lộ API Key / Tệp bí mật', 'Potential Secret Detected Before Push')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSecretGuard(null)}
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 rounded-full hover:bg-[var(--bg-panel)] flex items-center justify-center shrink-0"
              >
                <X size={12} />
              </button>
            </div>

            <div className="space-y-1 max-h-28 overflow-y-auto no-scrollbar">
              {secretGuard.findings.map((f, idx) => (
                <div
                  key={`${f.remotePath}-${idx}`}
                  style={{ backgroundColor: 'var(--bg-panel)' }}
                  className="px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {f.remotePath}
                    </div>
                    <div className="text-[10px] text-amber-400/90">{f.kind}</div>
                  </div>
                  <code className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 font-mono text-[10px] shrink-0">
                    {f.preview}
                  </code>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
              <button
                type="button"
                onClick={() => {
                  const flagged = new Set(secretGuard.findings.map((f) => f.remotePath));
                  setSelectedPaths((prev) => {
                    const next = new Set(prev);
                    flagged.forEach((p) => next.delete(p));
                    return next;
                  });
                  setSecretGuard(null);
                  hapticLight();
                  onNotify(
                    pick('Đã bỏ chọn các tệp chứa key khỏi lần Push này', 'Unstaged flagged files from this push'),
                    'info'
                  );
                }}
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: '#FFFFFF'
                }}
                className="h-7 px-3 rounded-full text-[11px] font-bold hover:brightness-110 active:scale-95 transition-all"
              >
                {pick('Bỏ chọn tệp chứa key', 'Unstage Flagged Files')}
              </button>
              <button
                type="button"
                onClick={() => void handlePush(secretGuard.forcePush, true)}
                className="h-7 px-3 rounded-full bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 text-[11px] font-semibold active:scale-95 transition-all"
              >
                {pick('Vẫn Push', 'Push Anyway')}
              </button>
            </div>
          </div>
        )}
      </GitSpringDrawer>

      {/* ==================== ERROR / CONFLICT BANNER ==================== */}
      {errorBanner && (
        <div
          style={{ backgroundColor: 'rgba(244, 63, 94, 0.12)' }}
          className="mx-3 mb-2 px-3 py-2 rounded-2xl text-[11px] text-rose-400 space-y-2 shrink-0"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={13.5} className="shrink-0 mt-0.5" />
            <span className="flex-1 leading-snug">{errorBanner.message}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="opacity-70 hover:opacity-100 shrink-0"
            >
              <X size={12} />
            </button>
          </div>

          {errorBanner.isConflict && (
            <div className="flex items-center gap-1.5 pl-5 flex-wrap">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStartThreeWayMerge()}
                style={{
                  background: 'linear-gradient(135deg, #38BDF8 0%, #8B5CF6 100%)',
                  color: '#FFFFFF'
                }}
                className="arena-sheen-card h-7 px-3 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
              >
                <GitMerge size={11} />
                <span>{pick('Giải quyết Conflict (3-Way)', 'Resolve Conflicts (3-Way)')}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void executePull(false)}
                className="h-7 px-3 rounded-full bg-emerald-500/20 text-emerald-300 text-[10.5px] font-semibold hover:bg-emerald-500/30 transition-all"
              >
                {pick('Pull về trước', 'Pull Latest First')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePush(true)}
                className="h-7 px-3 rounded-full bg-rose-500/20 text-rose-300 text-[10.5px] font-semibold hover:bg-rose-500/30 transition-all"
              >
                {pick('Push ghi đè (Force)', 'Force Push')}
              </button>
            </div>
          )}

          {errorBanner.conflictPrUrl && (
            <div className="flex items-center gap-1.5 pl-5">
              <a
                href={errorBanner.conflictPrUrl}
                target="_blank"
                rel="noreferrer"
                className="h-7 px-3 rounded-full bg-rose-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 transition-all"
              >
                <span>{pick('Xử lý conflict trên GitHub', 'Resolve on GitHub')}</span>
                <ExternalLink size={10} />
              </a>
            </div>
          )}
        </div>
      )}

      {/* ==================== MAIN CONTENT ==================== */}
      {!hasToken ? (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-6 py-8 gap-3.5 arena-stage-enter">
          <div
            style={{
              background:
                'radial-gradient(64px circle at 30% 20%, color-mix(in srgb, var(--accent-primary) 26%, transparent), transparent 72%), var(--bg-panel-alt)',
              color: 'var(--accent-primary)',
              boxShadow: '0 14px 32px -14px rgba(0, 0, 0, 0.5)'
            }}
            className="w-14 h-14 rounded-[20px] flex items-center justify-center"
          >
            <GitHubLogo size={26} />
          </div>
          <div className="space-y-1 max-w-[260px]">
            <h3 className="text-[15px] font-bold tracking-tight">
              {pick('Đồng bộ & Push lên GitHub', 'Sync & Push to GitHub')}
            </h3>
            <p className="text-[11.5px] leading-relaxed opacity-80" style={{ color: 'var(--text-secondary)' }}>
              {pick(
                'Push nhiều tệp trong 1 commit, kéo code giữa PC ↔ iPad và xem Diff xanh/đỏ trực tiếp không cần server.',
                'Push multi-file commits, sync code across PC ↔ iPad, and review diffs directly with zero backend.'
              )}
            </p>
          </div>
          {!tokenEditorOpen && (
            <button
              type="button"
              onClick={() => setTokenEditorOpen(true)}
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: '#FFFFFF',
                boxShadow: '0 10px 24px -10px var(--accent-glow)'
              }}
              className="arena-sheen-card h-9 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
            >
              <KeyRound size={13} />
              <span>{pick('Nhập GitHub Token', 'Connect GitHub Token')}</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* REPO · BRANCH · SCOPE BORDERLESS BENTO STUDIO CARD */}
          <div
            style={{
              background:
                'radial-gradient(240px circle at 0% 0%, color-mix(in srgb, var(--accent-primary) 11%, transparent), transparent 72%), var(--bg-panel-alt)',
              boxShadow: '0 12px 30px -18px rgba(0, 0, 0, 0.45)'
            }}
            className="mx-3 mb-2.5 p-3 rounded-[22px] space-y-2.5 shrink-0"
          >
            {/* Row 1: Repo Selector + New Repo + Reload */}
            <div className="flex items-center gap-1.5">
              <div className="flex-1 min-w-0">
                <CustomSelect
                  align="left"
                  value={hasRepo ? `${settings.owner}/${settings.repo}` : ''}
                  onChange={(fullName) => {
                    const found = repos.find((r) => r.fullName === fullName);
                    if (found) {
                      const nextBranch = found.defaultBranch || 'main';
                      onUpdateSettings({
                        owner: found.owner,
                        repo: found.name,
                        branch: nextBranch,
                        folderBindings: buildFolderBindingsPatch(
                          settings.scopeFolder,
                          found.owner,
                          found.name,
                          nextBranch
                        )
                      });
                    }
                  }}
                  size="sm"
                  options={[
                    ...(!hasRepo
                      ? [
                          {
                            value: '',
                            label: loadingRepos
                              ? pick('Đang tải danh sách repo...', 'Loading repositories...')
                              : pick('Chọn repository GitHub...', 'Select GitHub repository...')
                          }
                        ]
                      : []),
                    ...repos.map((r) => ({
                      value: r.fullName,
                      label: `${r.private ? '🔒 ' : ''}${r.fullName}`
                    }))
                  ]}
                  className="w-full"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setNewRepoOpen((v) => !v);
                }}
                style={{
                  backgroundColor: newRepoOpen ? 'var(--accent-primary)' : 'var(--bg-panel)',
                  color: newRepoOpen ? '#FFFFFF' : 'var(--text-secondary)'
                }}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-95 transition-all shrink-0"
                title={pick('Tạo repository mới trên GitHub', 'Create new GitHub repository')}
              >
                <Plus
                  size={13.5}
                  style={{
                    transform: newRepoOpen ? 'rotate(45deg)' : 'rotate(0deg)',
                    transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1)'
                  }}
                />
              </button>

              <button
                type="button"
                onClick={() => void loadRepos()}
                disabled={loadingRepos}
                style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-95 transition-all shrink-0"
                title={pick('Tải lại danh sách repo', 'Reload repositories')}
              >
                <RefreshCw size={12} className={loadingRepos ? 'animate-spin' : ''} />
              </button>
            </div>

            {/* Inline New Repo Form — 2-Way Elastic Spring Popup */}
            <GitSpringDrawer open={newRepoOpen}>
              <form
                onSubmit={handleCreateRepo}
                style={{
                  background:
                    'radial-gradient(180px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 12%, transparent), transparent 72%), var(--bg-panel)',
                  border: '1px solid color-mix(in srgb, var(--text-primary) 8%, transparent)'
                }}
                className="liquid-glass-surface p-2.5 rounded-[16px] space-y-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={newRepoName}
                  onChange={(e) => setNewRepoName(e.target.value)}
                  placeholder={pick('Tên repo mới (vd: dsa-practice)...', 'New repo name (e.g. dsa-practice)...')}
                  style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                  className="w-full h-8 px-3 rounded-full text-xs outline-none select-text"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="ios-segment-track p-0.5 rounded-full inline-flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setNewRepoPrivate(true)}
                      style={newRepoPrivate ? undefined : { color: 'var(--text-secondary)' }}
                      className={`h-6 px-2.5 rounded-full text-[10.5px] flex items-center gap-1 ${
                        newRepoPrivate ? 'ios-segment-active font-semibold' : 'font-medium'
                      }`}
                    >
                      <Lock size={10} />
                      <span>Private</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewRepoPrivate(false)}
                      style={!newRepoPrivate ? undefined : { color: 'var(--text-secondary)' }}
                      className={`h-6 px-2.5 rounded-full text-[10.5px] flex items-center gap-1 ${
                        !newRepoPrivate ? 'ios-segment-active font-semibold' : 'font-medium'
                      }`}
                    >
                      <Globe size={10} />
                      <span>Public</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={creatingRepo || !newRepoName.trim()}
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                    className="h-7 px-3 rounded-full text-[11px] font-semibold hover:brightness-110 disabled:opacity-45"
                  >
                    {creatingRepo ? pick('Đang tạo...', 'Creating...') : pick('Tạo Repo', 'Create')}
                  </button>
                </div>
              </form>
            </GitSpringDrawer>

            {/* Row 2: Branch + Workspace Scope Filter */}
            {hasRepo && (
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex items-center gap-1 min-w-0">
                  <div className="flex-1 min-w-0">
                    <CustomSelect
                      align="left"
                      value={settings.branch}
                      onChange={(br) =>
                        onUpdateSettings({
                          branch: br,
                          folderBindings: buildFolderBindingsPatch(
                            settings.scopeFolder,
                            settings.owner,
                            settings.repo,
                            br
                          )
                        })
                      }
                      size="xs"
                      options={
                        branches.length > 0
                          ? branches.map((b) => ({ value: b.name, label: `⎇ ${b.name}` }))
                          : [{ value: settings.branch || 'main', label: `⎇ ${settings.branch || 'main'}` }]
                      }
                      className="w-full"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setNewBranchOpen((v) => !v);
                    }}
                    style={{
                      backgroundColor: newBranchOpen ? 'var(--accent-primary)' : 'var(--bg-panel)',
                      color: newBranchOpen ? '#FFFFFF' : 'var(--text-secondary)'
                    }}
                    className="w-6 h-6 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] shrink-0 transition-colors"
                    title={pick('Tạo nhánh (Branch) mới', 'Create new branch')}
                  >
                    <Plus
                      size={11.5}
                      style={{
                        transform: newBranchOpen ? 'rotate(45deg)' : 'rotate(0deg)',
                        transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1)'
                      }}
                    />
                  </button>
                </div>

                <CustomSelect
                  value={settings.scopeFolder}
                  onChange={(folder) => {
                    // Save current folder binding first, then restore remembered repo/branch for target folder if any
                    const updatedBindings = buildFolderBindingsPatch(
                      settings.scopeFolder,
                      settings.owner,
                      settings.repo,
                      settings.branch
                    );
                    const remembered = updatedBindings[folder];
                    if (
                      remembered &&
                      (remembered.owner !== settings.owner ||
                        remembered.repo !== settings.repo ||
                        remembered.branch !== settings.branch)
                    ) {
                      onUpdateSettings({
                        scopeFolder: folder,
                        owner: remembered.owner,
                        repo: remembered.repo,
                        branch: remembered.branch,
                        folderBindings: updatedBindings
                      });
                      onNotify(
                        pick(
                          `Tự chuyển sang repo đã gắn: ${remembered.repo}@${remembered.branch}`,
                          `Restored saved repo: ${remembered.repo}@${remembered.branch}`
                        ),
                        'info'
                      );
                    } else {
                      onUpdateSettings({
                        scopeFolder: folder,
                        folderBindings: updatedBindings
                      });
                    }
                  }}
                  size="xs"
                  options={[
                    {
                      value: '',
                      label: settings.folderBindings?.['']
                        ? pick(
                            `📁 Toàn bộ Workspace · ${settings.folderBindings[''].repo}`,
                            `📁 Entire Workspace · ${settings.folderBindings[''].repo}`
                          )
                        : pick('📁 Toàn bộ Workspace', '📁 Entire Workspace')
                    },
                    ...topLevelFolders.map((folder) => {
                      const bound = settings.folderBindings?.[folder];
                      return {
                        value: folder,
                        label: bound ? `📂 ${folder}/ · ${bound.repo}` : `📂 ${folder}/`
                      };
                    })
                  ]}
                  className="w-full"
                />
              </div>
            )}

            {/* Inline New Branch Form — 2-Way Elastic Spring Popup */}
            <GitSpringDrawer open={newBranchOpen && hasRepo}>
              <form
                onSubmit={handleCreateBranch}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-panel) 85%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--text-primary) 8%, transparent)'
                }}
                className="p-1.5 rounded-full flex items-center gap-1.5"
              >
                <input
                  type="text"
                  autoFocus
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder={pick('Tên nhánh mới (vd: dev, feat-dp)...', 'New branch name (e.g. dev)...')}
                  style={{ color: 'var(--text-primary)' }}
                  className="flex-1 h-6 px-2.5 bg-transparent text-[11px] outline-none select-text"
                />
                <button
                  type="submit"
                  disabled={creatingBranch || !newBranchName.trim()}
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                  className="h-6 px-3 rounded-full text-[10.5px] font-semibold disabled:opacity-45 shrink-0"
                >
                  {creatingBranch ? '...' : pick('Tạo', 'Create')}
                </button>
              </form>
            </GitSpringDrawer>

            {/* Row 3: Unified Borderless Action Bar (Fetch · Pull · Pages) */}
            {hasRepo && (
              <div className="pt-0.5 flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleFetchRemote()}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: 'var(--text-primary)'
                    }}
                    className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 transition-all disabled:opacity-50 shrink-0"
                    title={pick('So sánh tệp trên máy với bản mới nhất trên GitHub', 'Fetch remote tree & refresh diff')}
                  >
                    <RefreshCw size={11} className={syncingState === 'fetching' ? 'animate-spin' : ''} />
                    <span>{pick('Fetch', 'Fetch')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleRequestPull}
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel))',
                      color: 'var(--accent-primary)'
                    }}
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 shrink-0"
                    title={pick('Kéo toàn bộ tệp từ nhánh này về Workspace (tự lưu Snapshot trước khi ghi đè)', 'Pull branch files into Workspace (auto-saves Local Snapshots first)')}
                  >
                    <ArrowDownToLine size={11} />
                    <span>{syncingState === 'pulling' ? pick('Đang kéo...', 'Pulling...') : 'Pull'}</span>
                  </button>
                </div>

                {/* Inline GitHub Pages Status / 1-Click Deploy */}
                {pagesInfo?.enabled && pagesInfo.htmlUrl ? (
                  <div className="flex items-center gap-1 min-w-0">
                    <a
                      href={pagesInfo.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        color: 'var(--text-primary)'
                      }}
                      className="h-7 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1.5 max-w-[140px] hover:brightness-105 transition-all"
                      title={pagesInfo.htmlUrl}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          pagesInfo.status === 'built' ? 'bg-emerald-500' : 'bg-amber-400 animate-pulse'
                        }`}
                      />
                      <span className="truncate">Pages</span>
                      <ExternalLink size={10} className="shrink-0 opacity-60" />
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(pagesInfo.htmlUrl);
                        setCopiedPagesUrl(true);
                        hapticLight();
                        window.setTimeout(() => setCopiedPagesUrl(false), 1400);
                      }}
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        color: copiedPagesUrl ? '#10B981' : 'var(--text-secondary)'
                      }}
                      className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] flex items-center justify-center transition-colors shrink-0"
                      title={pick('Sao chép link GitHub Pages', 'Copy GitHub Pages URL')}
                    >
                      {copiedPagesUrl ? <Check size={11} /> : <Copy size={11} />}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={deployingPages || busy}
                    onClick={async () => {
                      setDeployingPages(true);
                      setErrorBanner(null);
                      try {
                        const info = await enableGitHubPages(
                          settings.token,
                          settings.owner,
                          settings.repo,
                          settings.branch || defaultBranchName,
                          lang
                        );
                        setPagesInfo(info);
                        hapticSuccess();
                        onNotify(
                          pick(
                            `Đã bật GitHub Pages! Web sẽ lên mạng tại ${info.htmlUrl} sau ~1 phút.`,
                            `GitHub Pages enabled! Live at ${info.htmlUrl} in ~1 min.`
                          ),
                          'success'
                        );
                      } catch (err) {
                        hapticError();
                        setErrorBanner({
                          message: err instanceof Error ? err.message : String(err)
                        });
                      } finally {
                        setDeployingPages(false);
                      }
                    }}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: 'var(--text-secondary)'
                    }}
                    className="h-7 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] active:scale-95 transition-all disabled:opacity-45 shrink-0"
                    title={pick('Đăng web tĩnh lên GitHub Pages 1 chạm', '1-click deploy static site to GitHub Pages')}
                  >
                    {deployingPages ? (
                      <RefreshCw size={10.5} className="animate-spin" />
                    ) : (
                      <Globe size={11} />
                    )}
                    <span>
                      {deployingPages
                        ? pick('Đang bật...', 'Deploying...')
                        : pick('Pages', 'Pages')}
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Pull Confirmation Prompt when Local Has Uncommitted Edits — 2-Way Elastic Spring Popup */}
            <GitSpringDrawer open={confirmPullMode === 'prompt'}>
              <div
                style={{
                  background:
                    'radial-gradient(200px circle at 12% 0%, color-mix(in srgb, var(--accent-primary) 13%, transparent), transparent 72%), var(--bg-panel)',
                  border: '1px solid color-mix(in srgb, var(--text-primary) 8%, transparent)'
                }}
                className="liquid-glass-surface p-2.5 rounded-[16px] space-y-2 text-[11px]"
              >
                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {pick(
                    `Bạn đang có ${changes.length} thay đổi cục bộ. Kéo từ GitHub sẽ tự lưu mốc Snapshot an toàn trước khi cập nhật:`,
                    `You have ${changes.length} local change(s). Pulling will auto-save Local Snapshots before updating:`
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleStartThreeWayMerge()}
                    style={{
                      background: 'linear-gradient(135deg, #38BDF8 0%, #8B5CF6 100%)',
                      color: '#FFFFFF'
                    }}
                    className="arena-sheen-card h-7 px-3 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <GitMerge size={11} />
                    <span>{pick('Gộp thông minh (3-Way)', 'Smart 3-Way Merge')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void executePull(false)}
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                    className="h-7 px-3 rounded-full text-[10.5px] font-semibold hover:brightness-110"
                  >
                    {pick('Pull (Giữ tệp mới)', 'Pull (Keep local-only)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => void executePull(true)}
                    className="h-7 px-3 rounded-full bg-rose-500/15 text-rose-400 text-[10.5px] font-semibold hover:bg-rose-500/25"
                  >
                    {pick('Đồng bộ khớp 100%', 'Mirror Exact')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPullMode('none')}
                    style={{ color: 'var(--text-secondary)' }}
                    className="h-7 px-2 text-[10.5px] hover:text-[var(--text-primary)]"
                  >
                    {pick('Hủy', 'Cancel')}
                  </button>
                </div>
              </div>
            </GitSpringDrawer>

            {/* Live Progress Status */}
            {progressLabel && (
              <div
                className="px-1 pt-0.5 text-[10.5px] font-medium flex items-center gap-1.5"
                style={{ color: 'var(--accent-primary)' }}
              >
                <RefreshCw size={10.5} className="animate-spin shrink-0" />
                <span className="truncate">{progressLabel}</span>
              </div>
            )}

            {/* Success Push Chip */}
            {lastPushUrl && !busy && (
              <div
                style={{ backgroundColor: 'rgba(16, 185, 129, 0.12)' }}
                className="px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[11px] text-emerald-400"
              >
                <span className="flex items-center gap-1.5 font-semibold truncate">
                  <CheckCircle2 size={12.5} className="shrink-0" />
                  <span>
                    {pick('Push thành công', 'Pushed')} ({lastPushUrl.sha})
                  </span>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {isOnFeatureBranch && (
                    <button
                      type="button"
                      onClick={openNewPrComposer}
                      className="h-6 px-2.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <GitPullRequest size={10} />
                      <span>{pick('Tạo PR', 'Create PR')}</span>
                    </button>
                  )}
                  <a
                    href={lastPushUrl.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold hover:underline shrink-0"
                  >
                    <span>GitHub</span>
                    <ExternalLink size={10} />
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* SUB-TABS: CHANGES · PULL REQUESTS · HISTORY */}
          {hasRepo && (
            <div className="px-3 pb-2.5 shrink-0">
              <div className="ios-segment-track p-0.5 rounded-full grid grid-cols-3 gap-0.5">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('changes')}
                  style={activeSubTab === 'changes' ? undefined : { color: 'var(--text-secondary)' }}
                  className={`h-7 px-2 rounded-full text-[11px] flex items-center justify-center gap-1.5 transition-all ${
                    activeSubTab === 'changes'
                      ? 'ios-segment-active font-semibold'
                      : 'font-medium hover:text-[var(--text-primary)]'
                  }`}
                >
                  <FileDiff size={11.5} className="shrink-0" />
                  <span className="truncate">{pick('Thay đổi', 'Changes')}</span>
                  {baseline && changes.length > 0 && (
                    <span
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                        color: 'var(--accent-primary)'
                      }}
                      className="px-1.5 rounded-full text-[9.5px] font-semibold tabular-nums"
                    >
                      {changes.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('prs')}
                  style={activeSubTab === 'prs' ? undefined : { color: 'var(--text-secondary)' }}
                  className={`h-7 px-2 rounded-full text-[11px] flex items-center justify-center gap-1.5 transition-all ${
                    activeSubTab === 'prs'
                      ? 'ios-segment-active font-semibold'
                      : 'font-medium hover:text-[var(--text-primary)]'
                  }`}
                >
                  <GitPullRequest size={11.5} className="shrink-0" />
                  <span className="truncate">PRs</span>
                  {openPrCount > 0 && (
                    <span
                      style={{
                        backgroundColor: 'rgba(16, 185, 129, 0.16)',
                        color: '#10B981'
                      }}
                      className="px-1.5 rounded-full text-[9.5px] font-semibold tabular-nums"
                    >
                      {openPrCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('history')}
                  style={activeSubTab === 'history' ? undefined : { color: 'var(--text-secondary)' }}
                  className={`h-7 px-2 rounded-full text-[11px] flex items-center justify-center gap-1.5 transition-all ${
                    activeSubTab === 'history'
                      ? 'ios-segment-active font-semibold'
                      : 'font-medium hover:text-[var(--text-primary)]'
                  }`}
                >
                  <History size={11.5} className="shrink-0" />
                  <span className="truncate">{pick('Lịch sử', 'Commits')}</span>
                </button>
              </div>
            </div>
          )}

          {/* SCROLLABLE LIST BODY WITH SOFT TOP FEATHER MASK */}
          <div
            style={{
              WebkitMaskImage:
                'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.72) 8px, black 16px, black 100%)',
              maskImage:
                'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.72) 8px, black 16px, black 100%)'
            }}
            className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pt-1.5 pb-2 space-y-2"
          >
            {!hasRepo ? (
              <div className="py-10 px-4 text-center space-y-2 opacity-75">
                <Folder size={22} className="mx-auto" style={{ color: 'var(--text-secondary)' }} />
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {pick(
                    'Chọn một repository ở trên hoặc bấm dấu + để tạo repo mới.',
                    'Select a repository above or tap + to create a new one.'
                  )}
                </p>
              </div>
            ) : activeSubTab === 'changes' ? (
              !baseline ? (
                <div
                  style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                  className="p-4 rounded-2xl text-center space-y-2.5"
                >
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {pick(
                      `Chưa tải mốc so sánh cho ${settings.repo}@${settings.branch}. Bấm Fetch để kiểm tra tệp thay đổi trước khi Push.`,
                      `No remote baseline fetched yet for ${settings.repo}@${settings.branch}. Click Fetch to compare changes before pushing.`
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleFetchRemote()}
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: '#FFFFFF'
                    }}
                    className="h-8 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <RefreshCw size={12} className={busy ? 'animate-spin' : ''} />
                    <span>{pick('Tải & So sánh ngay', 'Fetch & Compare Now')}</span>
                  </button>
                </div>
              ) : changes.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-1.5">
                  <CheckCircle2 size={24} className="mx-auto text-emerald-400 opacity-85" />
                  <div className="text-[12.5px] font-semibold">
                    {pick('Mọi tệp đã đồng bộ!', 'Working tree clean!')}
                  </div>
                  <p className="text-[11px] opacity-70" style={{ color: 'var(--text-secondary)' }}>
                    {pick(
                      `Workspace khớp hoàn toàn với ${settings.repo}@${settings.branch}.`,
                      `Workspace matches ${settings.repo}@${settings.branch}.`
                    )}
                  </p>
                </div>
              ) : (
                <div
                  style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                  className="rounded-[20px] p-2 space-y-1.5"
                >
                  {/* Borderless Grouped Header: Select All + Diff Stats */}
                  <div className="px-2 py-1 flex items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      style={{ color: 'var(--text-secondary)' }}
                      className="font-semibold hover:text-[var(--text-primary)] flex items-center gap-2 transition-colors"
                    >
                      <span
                        style={{
                          backgroundColor: allSelected
                            ? 'var(--accent-primary)'
                            : 'color-mix(in srgb, var(--bg-canvas) 60%, var(--bg-panel))',
                          color: '#FFFFFF'
                        }}
                        className="w-4 h-4 rounded-[5px] flex items-center justify-center transition-colors shrink-0"
                      >
                        {allSelected && <Check size={10} strokeWidth={3} />}
                      </span>
                      <span>
                        {pick(
                          `Đã chọn ${stagedCount}/${changes.length}`,
                          `Staged ${stagedCount}/${changes.length}`
                        )}
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold tabular-nums">
                      {changes.filter((c) => c.status === 'added').length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                          +{changes.filter((c) => c.status === 'added').length}
                        </span>
                      )}
                      {changes.filter((c) => c.status === 'modified').length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400">
                          ~{changes.filter((c) => c.status === 'modified').length}
                        </span>
                      )}
                      {changes.filter((c) => c.status === 'deleted').length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-400">
                          -{changes.filter((c) => c.status === 'deleted').length}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Borderless Tonal File Rows */}
                  <div className="space-y-1">
                    {changes.map((item) => {
                      const checked = selectedPaths.has(item.remotePath);
                      const statusMeta =
                        item.status === 'added'
                          ? { fg: '#34D399', bg: 'rgba(16, 185, 129, 0.14)', letter: 'A' }
                          : item.status === 'deleted'
                            ? { fg: '#FB7185', bg: 'rgba(244, 63, 94, 0.14)', letter: 'D' }
                            : { fg: '#FBBF24', bg: 'rgba(245, 158, 11, 0.14)', letter: 'M' };
                      const slashIdx = item.remotePath.lastIndexOf('/');
                      const dirPrefix = slashIdx >= 0 ? item.remotePath.slice(0, slashIdx + 1) : '';
                      const baseName = slashIdx >= 0 ? item.remotePath.slice(slashIdx + 1) : item.remotePath;

                      return (
                        <div
                          key={item.remotePath}
                          style={{
                            backgroundColor: checked
                              ? 'color-mix(in srgb, var(--bg-panel) 82%, transparent)'
                              : 'transparent'
                          }}
                          className={`group px-2.5 py-2 rounded-[13px] flex items-center justify-between gap-2 hover:bg-[var(--bg-panel)] transition-all ${
                            checked ? '' : 'opacity-60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => togglePathSelection(item.remotePath)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left"
                          >
                            <span
                              style={{
                                backgroundColor: checked
                                  ? 'var(--accent-primary)'
                                  : 'color-mix(in srgb, var(--bg-canvas) 60%, var(--bg-panel))',
                                color: '#FFFFFF'
                              }}
                              className="w-4 h-4 rounded-[5px] flex items-center justify-center shrink-0 transition-colors"
                            >
                              {checked && <Check size={10} strokeWidth={3} />}
                            </span>
                            <FileTypeIcon fileName={baseName} size={14} />
                            <span
                              className={`text-[12px] truncate ${
                                item.status === 'deleted' ? 'line-through opacity-65' : ''
                              }`}
                            >
                              {dirPrefix && (
                                <span style={{ color: 'var(--text-secondary)' }} className="opacity-65">
                                  {dirPrefix}
                                </span>
                              )}
                              <span className="font-semibold">{baseName}</span>
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onPreviewGitDiff(item)}
                              style={{ color: 'var(--text-secondary)' }}
                              className="w-6 h-6 rounded-full opacity-60 group-hover:opacity-100 hover:bg-[var(--bg-panel-alt)] hover:text-[var(--accent-primary)] flex items-center justify-center transition-all"
                              title={pick('Xem Diff xanh/đỏ', 'Preview Diff')}
                            >
                              <GitCompare size={12} />
                            </button>
                            <span
                              style={{ backgroundColor: statusMeta.bg, color: statusMeta.fg }}
                              className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold"
                            >
                              {statusMeta.letter}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )
            ) : activeSubTab === 'prs' ? (
              /* PULL REQUESTS TAB (TEAM WORKFLOW) */
              <div className="space-y-2">
                {/* PR Toolbar: Open/Closed Filter + Refresh + New PR */}
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    <div className="ios-segment-track p-0.5 rounded-full inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setPrFilter('open')}
                        style={prFilter === 'open' ? undefined : { color: 'var(--text-secondary)' }}
                        className={`h-6 px-2.5 rounded-full text-[10.5px] transition-all ${
                          prFilter === 'open'
                            ? 'ios-segment-active font-semibold'
                            : 'font-medium hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {pick('Đang mở', 'Open')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrFilter('closed')}
                        style={prFilter === 'closed' ? undefined : { color: 'var(--text-secondary)' }}
                        className={`h-6 px-2.5 rounded-full text-[10.5px] transition-all ${
                          prFilter === 'closed'
                            ? 'ios-segment-active font-semibold'
                            : 'font-medium hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {pick('Đã đóng', 'Closed')}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={loadingPrs}
                      onClick={() => void loadPullRequests(prFilter)}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="w-6 h-6 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-95 transition-all"
                      title={pick('Tải lại danh sách PR', 'Refresh Pull Requests')}
                    >
                      <RefreshCw size={11} className={loadingPrs ? 'animate-spin' : ''} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (newPrOpen) {
                        setNewPrOpen(false);
                      } else {
                        openNewPrComposer();
                      }
                    }}
                    style={{
                      backgroundColor: newPrOpen
                        ? 'var(--bg-panel-alt)'
                        : 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))',
                      color: newPrOpen ? 'var(--text-primary)' : 'var(--accent-primary)'
                    }}
                    className="h-7 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0"
                  >
                    {newPrOpen ? <X size={11.5} /> : <Plus size={11.5} />}
                    <span>{newPrOpen ? pick('Đóng', 'Close') : pick('Tạo PR', 'New PR')}</span>
                  </button>
                </div>

                {/* Post-Merge Branch Cleanup Chip (like GitHub.com "Delete branch") */}
                {recentlyMergedBranch && (
                  <div
                    style={{ backgroundColor: 'rgba(139, 92, 246, 0.13)' }}
                    className="p-2.5 rounded-2xl flex items-center justify-between gap-2 text-[11px] tab-content-enter"
                  >
                    <div className="min-w-0 flex items-center gap-1.5 text-violet-400">
                      <GitMerge size={13} className="shrink-0" />
                      <span className="truncate font-semibold">
                        {pick(
                          `PR #${recentlyMergedBranch.prNumber} đã gộp! Dọn nhánh cũ?`,
                          `PR #${recentlyMergedBranch.prNumber} merged! Clean up branch?`
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={deletingBranch}
                        onClick={() => void handleDeleteMergedBranch()}
                        className="h-6 px-2.5 rounded-full bg-rose-500/20 text-rose-400 text-[10px] font-bold inline-flex items-center gap-1 hover:bg-rose-500/30 active:scale-95 transition-all disabled:opacity-50"
                      >
                        {deletingBranch ? (
                          <RefreshCw size={10} className="animate-spin" />
                        ) : (
                          <Trash2 size={10} />
                        )}
                        <span className="max-w-[92px] truncate">
                          {pick(`Xóa ${recentlyMergedBranch.branch}`, `Delete ${recentlyMergedBranch.branch}`)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRecentlyMergedBranch(null)}
                        className="w-5 h-5 rounded-full text-violet-300/70 hover:text-violet-200 flex items-center justify-center"
                        title={pick('Bỏ qua', 'Dismiss')}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline New Pull Request Form */}
                {newPrOpen && (
                  <form
                    onSubmit={handleCreatePr}
                    style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                    className="p-3 rounded-2xl space-y-2.5 tab-content-enter"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-bold flex items-center gap-1.5">
                        <GitPullRequest size={12.5} style={{ color: 'var(--accent-primary)' }} />
                        <span>{pick('Tạo Pull Request mới', 'New Pull Request')}</span>
                      </span>
                      <button
                        type="button"
                        disabled={generatingPr || !prHead}
                        onClick={() => void handleSuggestPrSummary()}
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel))',
                          color: 'var(--accent-primary)'
                        }}
                        className="h-6 px-2.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all disabled:opacity-40"
                        title={pick('Tự tạo tiêu đề & mô tả PR từ commit', 'Auto-fill PR title & description from commits')}
                      >
                        <Sparkles size={10.5} className={generatingPr ? 'animate-spin' : ''} />
                        <span>AI</span>
                      </button>
                    </div>

                    {/* Branch Flow: Head -> Base */}
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 min-w-0">
                        <CustomSelect
                          value={prHead || settings.branch}
                          onChange={(br) => setPrHead(br)}
                          size="xs"
                          options={
                            branches.length > 0
                              ? branches.map((b) => ({ value: b.name, label: `⎇ ${b.name}` }))
                              : [{ value: settings.branch || 'main', label: `⎇ ${settings.branch || 'main'}` }]
                          }
                          className="w-full"
                        />
                      </div>
                      <ArrowRight size={13} className="shrink-0 opacity-60" style={{ color: 'var(--text-secondary)' }} />
                      <div className="flex-1 min-w-0">
                        <CustomSelect
                          value={prBase || defaultBranchName}
                          onChange={(br) => setPrBase(br)}
                          size="xs"
                          options={
                            branches.length > 0
                              ? branches.map((b) => ({ value: b.name, label: `⎇ ${b.name}` }))
                              : [{ value: defaultBranchName, label: `⎇ ${defaultBranchName}` }]
                          }
                          className="w-full"
                        />
                      </div>
                    </div>

                    {(prHead || settings.branch) === (prBase || defaultBranchName) && (
                      <div
                        style={{ backgroundColor: 'rgba(245, 158, 11, 0.12)' }}
                        className="px-2.5 py-1.5 rounded-xl text-[10.5px] text-amber-400 leading-snug"
                      >
                        {pick(
                          'Nhánh nguồn và nhánh đích đang giống nhau. Hãy bấm nút + cạnh ô Branch ở trên để tạo nhánh tính năng riêng trước nhé.',
                          'Source and target branches are the same. Tap + next to the Branch selector above to create a feature branch first.'
                        )}
                      </div>
                    )}

                    <input
                      type="text"
                      value={prTitle}
                      onChange={(e) => setPrTitle(e.target.value)}
                      placeholder={pick('Tiêu đề PR (vd: feat: hoàn thiện màn hình đăng nhập)...', 'PR title (e.g. feat: complete login screen)...')}
                      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                      className="w-full h-8 px-3 rounded-full text-[11.5px] outline-none select-text"
                    />

                    <textarea
                      rows={3}
                      value={prBody}
                      onChange={(e) => setPrBody(e.target.value)}
                      placeholder={pick('Mô tả chi tiết thay đổi cho nhóm review (tuỳ chọn)...', 'Describe changes for your teammates (optional)...')}
                      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                      className="w-full px-3 py-2 rounded-2xl text-[11.5px] leading-snug outline-none resize-none select-text placeholder:opacity-55"
                    />

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          setPrDraft((v) => !v);
                        }}
                        style={{
                          backgroundColor: prDraft
                            ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))'
                            : 'var(--bg-panel)',
                          color: prDraft ? 'var(--accent-primary)' : 'var(--text-secondary)'
                        }}
                        className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <span
                          style={{
                            backgroundColor: prDraft ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                            color: '#FFFFFF'
                          }}
                          className="w-3.5 h-3.5 rounded flex items-center justify-center"
                        >
                          {prDraft && <Check size={9} strokeWidth={3} />}
                        </span>
                        <span>{pick('Bản nháp (Draft)', 'Draft PR')}</span>
                      </button>

                      <button
                        type="submit"
                        disabled={
                          creatingPr ||
                          (prHead || settings.branch) === (prBase || defaultBranchName)
                        }
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: '#FFFFFF',
                          boxShadow: '0 6px 16px -6px var(--accent-glow)'
                        }}
                        className="h-7 px-3.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
                      >
                        {creatingPr ? (
                          <RefreshCw size={11} className="animate-spin" />
                        ) : (
                          <GitPullRequest size={11} />
                        )}
                        <span>{creatingPr ? pick('Đang tạo...', 'Creating...') : pick('Mở Pull Request', 'Create PR')}</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* PR Cards List */}
                {loadingPrs && pullRequests.length === 0 ? (
                  <div className="py-10 text-center text-xs opacity-65 flex items-center justify-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>{pick('Đang tải Pull Requests...', 'Loading Pull Requests...')}</span>
                  </div>
                ) : pullRequests.length === 0 ? (
                  <div
                    style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                    className="p-4 rounded-2xl text-center space-y-2"
                  >
                    <GitPullRequest size={20} className="mx-auto opacity-60" style={{ color: 'var(--text-secondary)' }} />
                    <div className="text-xs font-semibold">
                      {prFilter === 'open'
                        ? pick('Chưa có Pull Request nào đang mở', 'No open Pull Requests')
                        : pick('Chưa có Pull Request nào đã đóng', 'No closed Pull Requests')}
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {pick(
                        'Khi làm nhóm, hãy tạo nhánh riêng → Push code → bấm "Tạo PR" để gộp an toàn vào nhánh chính.',
                        'For team projects, push to a feature branch and tap "New PR" to review & merge safely into main.'
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {pullRequests.map((pr) => {
                      const isMerged = Boolean(pr.mergedAt);
                      const isConfirming = confirmMergePrNumber === pr.number;
                      const isMerging = mergingPrNumber === pr.number;

                      return (
                        <div
                          key={pr.number}
                          style={{
                            backgroundColor: 'var(--bg-panel-alt)',
                            boxShadow: '0 10px 26px -18px rgba(0, 0, 0, 0.45)'
                          }}
                          className="p-3.5 rounded-[20px] space-y-2.5"
                        >
                          {/* PR Title + Number + External Link */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-1.5 min-w-0">
                              {isMerged ? (
                                <GitMerge size={13.5} className="text-violet-400 shrink-0 mt-0.5" />
                              ) : pr.state === 'open' ? (
                                <GitPullRequest
                                  size={13.5}
                                  className={`${pr.draft ? 'opacity-60' : 'text-emerald-400'} shrink-0 mt-0.5`}
                                />
                              ) : (
                                <GitPullRequest size={13.5} className="text-rose-400 shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0">
                                <div className="text-[12px] font-semibold leading-snug break-words">
                                  <span className="font-mono opacity-60 mr-1">#{pr.number}</span>
                                  <span>{pr.title}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {pr.draft && (
                                <span
                                  style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                  className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold"
                                >
                                  Draft
                                </span>
                              )}
                              {isMerged && (
                                <span
                                  style={{ backgroundColor: 'rgba(139, 92, 246, 0.16)', color: '#A78BFA' }}
                                  className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold"
                                >
                                  Merged
                                </span>
                              )}
                              <a
                                href={pr.htmlUrl}
                                target="_blank"
                                rel="noreferrer"
                                style={{ color: 'var(--text-secondary)' }}
                                className="w-6 h-6 rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                                title={pick('Mở PR trên GitHub.com', 'Open PR on GitHub.com')}
                              >
                                <ExternalLink size={11.5} />
                              </a>
                            </div>
                          </div>

                          {/* Branch Flow + Author Meta */}
                          <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px]">
                            <span
                              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                              className="px-2 py-0.5 rounded-full font-mono text-[10px] inline-flex items-center gap-1 max-w-full truncate"
                            >
                              <span className="truncate max-w-[92px]">{pr.headRef}</span>
                              <ArrowRight size={9.5} className="shrink-0 opacity-60" />
                              <span className="truncate max-w-[78px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {pr.baseRef}
                              </span>
                            </span>

                            <span
                              className="flex items-center gap-1 opacity-75 shrink-0"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {pr.authorAvatar && (
                                <img
                                  src={pr.authorAvatar}
                                  alt={pr.authorLogin}
                                  className="w-3.5 h-3.5 rounded-full object-cover"
                                />
                              )}
                              <span>@{pr.authorLogin}</span>
                              <span>·</span>
                              <span>{formatRelDate(pr.updatedAt, isEn)}</span>
                            </span>
                          </div>

                          {/* Open PR Action Strip */}
                          {pr.state === 'open' && !isConfirming && (
                            <div className="flex items-center gap-1.5 pt-0.5">
                              {!pr.draft ? (
                                <button
                                  type="button"
                                  disabled={mergingPrNumber !== null}
                                  onClick={() => {
                                    hapticSelection();
                                    setConfirmMergePrNumber(pr.number);
                                  }}
                                  style={{
                                    backgroundColor: 'rgba(16, 185, 129, 0.16)',
                                    color: '#10B981'
                                  }}
                                  className="h-7 px-3 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                                >
                                  <GitMerge size={11} />
                                  <span>{pick('Gộp (Merge)', 'Merge PR')}</span>
                                </button>
                              ) : (
                                <a
                                  href={pr.htmlUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                  className="h-7 px-3 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                                >
                                  <span>{pick('Sẵn sàng trên GitHub', 'Ready on GitHub')}</span>
                                  <ExternalLink size={10} />
                                </a>
                              )}

                              {pr.headRef && pr.headRef !== settings.branch && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticLight();
                                    onUpdateSettings({ branch: pr.headRef });
                                    setActiveSubTab('changes');
                                    onNotify(
                                      pick(
                                        `Đã chuyển sang nhánh ${pr.headRef}. Bấm Pull để tải code nhánh này.`,
                                        `Switched to ${pr.headRef}. Click Pull to load this branch.`
                                      ),
                                      'info'
                                    );
                                  }}
                                  style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                  className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold hover:text-[var(--text-primary)] inline-flex items-center gap-1 transition-colors"
                                >
                                  <GitBranch size={10.5} />
                                  <span>{pick('Chuyển nhánh', 'Checkout')}</span>
                                </button>
                              )}
                            </div>
                          )}

                          {/* Inline Merge Confirmation & Strategy Picker */}
                          {pr.state === 'open' && isConfirming && (
                            <div
                              style={{ backgroundColor: 'var(--bg-panel)' }}
                              className="p-2 rounded-xl space-y-2 tab-content-enter"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                                  {pick('Kiểu gộp:', 'Merge method:')}
                                </span>
                                <div className="ios-segment-track p-0.5 rounded-full inline-flex items-center gap-0.5">
                                  {(['squash', 'merge', 'rebase'] as GitHubMergeMethod[]).map((method) => (
                                    <button
                                      key={method}
                                      type="button"
                                      onClick={() => setMergeMethod(method)}
                                      style={mergeMethod === method ? undefined : { color: 'var(--text-secondary)' }}
                                      className={`h-5 px-2 rounded-full text-[10px] capitalize ${
                                        mergeMethod === method ? 'ios-segment-active font-semibold' : 'font-medium'
                                      }`}
                                    >
                                      {method}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isMerging}
                                  onClick={() => void handleMergePr(pr)}
                                  className="flex-1 h-7 px-3 rounded-full bg-emerald-500 text-white text-[10.5px] font-bold inline-flex items-center justify-center gap-1 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
                                >
                                  {isMerging ? (
                                    <RefreshCw size={11} className="animate-spin" />
                                  ) : (
                                    <GitMerge size={11} />
                                  )}
                                  <span>
                                    {isMerging
                                      ? pick('Đang gộp...', 'Merging...')
                                      : pick(`Xác nhận gộp vào ${pr.baseRef}`, `Confirm Merge → ${pr.baseRef}`)}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isMerging}
                                  onClick={() => setConfirmMergePrNumber(null)}
                                  style={{ color: 'var(--text-secondary)' }}
                                  className="h-7 px-2.5 rounded-full text-[10.5px] hover:text-[var(--text-primary)]"
                                >
                                  {pick('Hủy', 'Cancel')}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* HISTORY TAB */
              commits.length === 0 ? (
                <div className="py-10 text-center text-xs opacity-65" style={{ color: 'var(--text-secondary)' }}>
                  {pick('Chưa có commit nào trên nhánh này.', 'No commits yet on this branch.')}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {commits.map((cm) => (
                    <a
                      key={cm.sha}
                      href={cm.htmlUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                      className="block px-3.5 py-2.5 rounded-[16px] hover:brightness-110 active:scale-[0.99] transition-all space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[12px] font-semibold leading-snug line-clamp-2">
                          {cm.message}
                        </span>
                        <span
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 60%, var(--bg-panel))',
                            color: 'var(--accent-primary)'
                          }}
                          className="px-2 py-0.5 rounded-full font-mono text-[10px] font-bold shrink-0"
                        >
                          {cm.shortSha}
                        </span>
                      </div>
                      <div
                        className="flex items-center justify-between text-[10.5px] opacity-70"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span className="flex items-center gap-1 truncate">
                          <GitCommitHorizontal size={11} />
                          <span className="truncate">{cm.authorName}</span>
                        </span>
                        <span className="shrink-0">{formatRelDate(cm.authorDate, isEn)}</span>
                      </div>
                    </a>
                  ))}
                </div>
              )
            )}
          </div>

          {/* ==================== BORDERLESS COMMIT & PUSH COMPOSER ==================== */}
          {hasRepo && activeSubTab === 'changes' && baseline && (
            <div className="px-3 pb-3 pt-1.5 shrink-0">
              <div
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  boxShadow: '0 14px 34px -16px rgba(0, 0, 0, 0.5)'
                }}
                className="rounded-[22px] p-3 space-y-2.5"
              >
                <textarea
                  rows={2}
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handlePush(false);
                    }
                  }}
                  placeholder={pick(
                    'Nhập Commit message (vd: feat: thêm thuật toán BFS)...',
                    'Commit message (e.g. feat: add BFS algorithm)...'
                  )}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))',
                    color: 'var(--text-primary)'
                  }}
                  className="w-full px-3 py-2 rounded-[14px] text-[12px] leading-relaxed outline-none resize-none select-text placeholder:opacity-50"
                />

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={stagedCount === 0 || generatingMsg}
                      onClick={() => void handleSuggestCommitMsg()}
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel))',
                        color: 'var(--accent-primary)'
                      }}
                      className="h-8 px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all disabled:opacity-40"
                      title={pick('Tự động gợi ý Commit message từ thay đổi', 'Auto-suggest commit message from diff')}
                    >
                      <Sparkles size={11.5} className={generatingMsg ? 'animate-spin' : ''} />
                      <span>AI</span>
                    </button>
                    <span
                      className="text-[10px] font-mono opacity-45 hidden sm:inline"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      ⌘↵
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={busy || stagedCount === 0}
                    onClick={() => void handlePush(false)}
                    style={{
                      backgroundColor: stagedCount > 0 ? 'var(--accent-primary)' : 'var(--bg-panel)',
                      color: stagedCount > 0 ? '#FFFFFF' : 'var(--text-secondary)',
                      boxShadow: stagedCount > 0 ? '0 8px 20px -8px var(--accent-glow)' : undefined
                    }}
                    className="arena-sheen-card h-8 px-4 rounded-full text-[11.5px] font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45 overflow-hidden"
                  >
                    {syncingState === 'pushing' ? (
                      <RefreshCw size={11.5} className="animate-spin" />
                    ) : (
                      <ArrowUpFromLine size={11.5} />
                    )}
                    <span>
                      {syncingState === 'pushing'
                        ? pick('Đang Push...', 'Pushing...')
                        : pick(`Commit & Push (${stagedCount})`, `Commit & Push (${stagedCount})`)}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {conflictSession &&
        typeof document !== 'undefined' &&
        createPortal(
          <Suspense fallback={null}>
            <GitConflictResolverModal
              open={Boolean(conflictSession)}
              repoLabel={`${settings.owner}/${settings.repo}`}
              branch={settings.branch}
              plan={conflictSession.plan}
              onApply={handleApplyThreeWayResolution}
              onClose={() => setConflictSession(null)}
            />
          </Suspense>,
          document.body
        )}
    </div>
  );
};
