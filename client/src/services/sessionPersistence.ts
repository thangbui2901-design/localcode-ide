/**
 * Per-workspace IDE Session Persistence (open tabs, active file, split layout, cursor positions).
 * Ensures seamless restoration if iPadOS WKWebView reloads the WebContent process or on relaunch.
 */

export interface CursorPosition {
  line: number;
  column: number;
}

export interface WorkspaceSessionState {
  openTabPaths: string[];
  primaryPath: string | null;
  secondaryPath: string | null;
  activePane: 'primary' | 'secondary';
  splitOpen: boolean;
  splitRatio: number;
  splitLayoutOverride: 'auto' | 'horizontal' | 'vertical';
  showHomeScreen: boolean;
  cursors: Record<string, CursorPosition>;
  savedAt: number;
}

const SESSION_KEY_PREFIX = 'codeide_session_v1::';

export function loadWorkspaceSession(workspaceId: string): WorkspaceSessionState | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY_PREFIX + (workspaceId || 'default'));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WorkspaceSessionState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      openTabPaths: Array.isArray(parsed.openTabPaths)
        ? parsed.openTabPaths.filter((p): p is string => typeof p === 'string')
        : [],
      primaryPath: typeof parsed.primaryPath === 'string' ? parsed.primaryPath : null,
      secondaryPath: typeof parsed.secondaryPath === 'string' ? parsed.secondaryPath : null,
      activePane: parsed.activePane === 'secondary' ? 'secondary' : 'primary',
      splitOpen: Boolean(parsed.splitOpen),
      splitRatio:
        typeof parsed.splitRatio === 'number' && parsed.splitRatio >= 20 && parsed.splitRatio <= 80
          ? parsed.splitRatio
          : 50,
      splitLayoutOverride:
        parsed.splitLayoutOverride === 'horizontal' || parsed.splitLayoutOverride === 'vertical'
          ? parsed.splitLayoutOverride
          : 'auto',
      showHomeScreen: typeof parsed.showHomeScreen === 'boolean' ? parsed.showHomeScreen : true,
      cursors:
        parsed.cursors && typeof parsed.cursors === 'object' ? parsed.cursors : {},
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now()
    };
  } catch {
    return null;
  }
}

export function saveWorkspaceSession(
  workspaceId: string,
  state: Omit<WorkspaceSessionState, 'savedAt'>
): void {
  try {
    // Keep at most 40 cursor entries so storage stays tiny
    const cursorEntries = Object.entries(state.cursors || {}).slice(-40);
    const trimmedCursors: Record<string, CursorPosition> = {};
    for (const [k, v] of cursorEntries) {
      if (v && typeof v.line === 'number' && typeof v.column === 'number') {
        trimmedCursors[k] = { line: Math.max(1, v.line), column: Math.max(1, v.column) };
      }
    }
    const payload: WorkspaceSessionState = {
      ...state,
      cursors: trimmedCursors,
      savedAt: Date.now()
    };
    localStorage.setItem(SESSION_KEY_PREFIX + (workspaceId || 'default'), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}
