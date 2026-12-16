import React, { useEffect, useMemo } from 'react';
import {
  X,
  Trophy,
  CheckCircle2,
  Circle,
  Clock,
  Target,
  Sparkles,
  Unlock,
  RotateCcw,
  ArrowUpRight,
  Award
} from 'lucide-react';
import {
  ContestRank,
  ContestSession,
  computeContestSummary,
  formatContestClock
} from '../../services/contestEngine';
import { hapticLight, hapticMedium } from '../../utils/iosNative';
import { useI18n } from '../../utils/i18n';

interface ContestScorecardModalProps {
  open: boolean;
  session: ContestSession | null;
  onClose: () => void;
  onStartNewContest: () => void;
  onReviewProblem: (problemId: string) => void;
}

const RANK_STYLE: Record<
  ContestRank,
  { grad: string; glow: string; labelVi: string; labelEn: string; text: string }
> = {
  S: {
    grad: 'linear-gradient(135deg, #FBBF24 0%, #F97316 100%)',
    glow: 'rgba(251, 191, 36, 0.42)',
    labelVi: 'Xuất sắc tuyệt đối!',
    labelEn: 'Full Clear — Outstanding!',
    text: '#FBBF24'
  },
  A: {
    grad: 'linear-gradient(135deg, #10B981 0%, #06B6D4 100%)',
    glow: 'rgba(16, 185, 129, 0.38)',
    labelVi: 'Phong độ rất tốt!',
    labelEn: 'Strong Performance!',
    text: '#34D399'
  },
  B: {
    grad: 'linear-gradient(135deg, #38BDF8 0%, #8B5CF6 100%)',
    glow: 'rgba(56, 189, 248, 0.36)',
    labelVi: 'Hoàn thành tốt — tiếp tục luyện nhé!',
    labelEn: 'Solid Progress — Keep Going!',
    text: '#38BDF8'
  },
  C: {
    grad: 'linear-gradient(135deg, #A78BFA 0%, #EC4899 100%)',
    glow: 'rgba(167, 139, 250, 0.32)',
    labelVi: 'Cơ hội tuyệt vời để xem phân tích lời giải!',
    labelEn: 'Great chance to review the editorials!',
    text: '#C084FC'
  }
};

export const ContestScorecardModal: React.FC<ContestScorecardModalProps> = ({
  open,
  session,
  onClose,
  onStartNewContest,
  onReviewProblem
}) => {
  const { pick } = useI18n();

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

  const summary = useMemo(
    () => (session ? computeContestSummary(session, session.finishedAt ?? Date.now()) : null),
    [session]
  );

  if (!open || !session || !summary) return null;

  const rankMeta = RANK_STYLE[summary.rank];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[122] bg-black/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 ios-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: `radial-gradient(540px circle at 50% 0%, ${rankMeta.glow}, transparent 62%), var(--bg-panel)`,
          color: 'var(--text-primary)',
          boxShadow: '0 36px 96px rgba(0, 0, 0, 0.6)'
        }}
        className="arena-modal-bloom w-full max-w-[640px] max-h-[90vh] rounded-[28px] flex flex-col overflow-hidden"
      >
        {/* TOP HEADER */}
        <div className="px-6 pt-5 pb-2 flex items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold">
            <Unlock size={12} />
            <span>
              {pick('Đã nộp bài · AI & Gợi ý đã mở khóa', 'Submitted · AI & Hints Unlocked')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-8 h-8 rounded-full hover:brightness-110 hover:text-[var(--text-primary)] flex items-center justify-center active:scale-95 transition-all"
          >
            <X size={15} />
          </button>
        </div>

        {/* BODY */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-6 pb-6 space-y-5">
          {/* HERO RANK BADGE */}
          <div className="pt-2 flex flex-col items-center text-center space-y-3">
            <div
              style={{
                background: rankMeta.grad,
                boxShadow: `0 18px 44px -10px ${rankMeta.glow}`
              }}
              className="w-20 h-20 rounded-[24px] flex items-center justify-center text-white text-[42px] font-black tracking-tighter select-none"
            >
              {summary.rank}
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-widest opacity-60">
                {pick(`Bảng điểm · ${session.titleVi}`, `Scorecard · ${session.titleEn}`)}
              </div>
              <h2 className="text-[21px] font-bold tracking-tight">
                {pick(rankMeta.labelVi, rankMeta.labelEn)}
              </h2>
            </div>
          </div>

          {/* 4-TILE BENTO METRICS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="rounded-[18px] p-3.5 text-center space-y-1"
            >
              <div className="text-[10.5px] font-semibold opacity-55 flex items-center justify-center gap-1">
                <Trophy size={11} style={{ color: rankMeta.text }} />
                <span>{pick('Điểm số', 'Score')}</span>
              </div>
              <div className="text-[20px] font-black font-mono tabular-nums" style={{ color: rankMeta.text }}>
                {summary.totalScore}
                <span className="text-[12px] font-semibold opacity-50">/{summary.maxScore}</span>
              </div>
            </div>

            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="rounded-[18px] p-3.5 text-center space-y-1"
            >
              <div className="text-[10.5px] font-semibold opacity-55 flex items-center justify-center gap-1">
                <CheckCircle2 size={11} className="text-emerald-400" />
                <span>{pick('Đạt AC', 'Solved')}</span>
              </div>
              <div className="text-[20px] font-black font-mono tabular-nums text-emerald-400">
                {summary.solvedCount}
                <span className="text-[12px] font-semibold opacity-50">/{summary.totalCount}</span>
              </div>
            </div>

            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="rounded-[18px] p-3.5 text-center space-y-1"
            >
              <div className="text-[10.5px] font-semibold opacity-55 flex items-center justify-center gap-1">
                <Clock size={11} className="text-sky-400" />
                <span>{pick('Thời gian', 'Elapsed')}</span>
              </div>
              <div className="text-[20px] font-black font-mono tabular-nums">
                {formatContestClock(summary.elapsedSec)}
              </div>
            </div>

            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="rounded-[18px] p-3.5 text-center space-y-1"
            >
              <div className="text-[10.5px] font-semibold opacity-55 flex items-center justify-center gap-1">
                <Target size={11} className="text-violet-400" />
                <span>{pick('Chính xác', 'Accuracy')}</span>
              </div>
              <div className="text-[20px] font-black font-mono tabular-nums">
                {summary.accuracyPct}%
              </div>
            </div>
          </div>

          {/* PER-PROBLEM BREAKDOWN */}
          <div
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="rounded-[22px] p-3 space-y-1.5"
          >
            <div className="px-2 py-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider opacity-55">
              <span>{pick('Chi tiết từng bài', 'Problem Breakdown')}</span>
              <span className="font-mono">
                {pick(`Penalty: ${summary.penaltyMin}p`, `Penalty: ${summary.penaltyMin}m`)}
              </span>
            </div>

            {session.problems.map((p) => {
              const diffColor =
                p.difficulty === 'easy'
                  ? '#10B981'
                  : p.difficulty === 'medium'
                    ? '#F59E0B'
                    : '#F43F5E';

              return (
                <div
                  key={p.problemId}
                  style={{ backgroundColor: 'var(--bg-panel)' }}
                  className="px-3.5 py-3 rounded-[16px] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      style={{
                        backgroundColor: p.solved ? 'rgba(16, 185, 129, 0.16)' : 'var(--bg-panel-alt)',
                        color: p.solved ? '#34D399' : 'var(--text-secondary)'
                      }}
                      className="w-8 h-8 rounded-xl font-mono text-[13px] font-black flex items-center justify-center shrink-0"
                    >
                      {p.slotLabel}
                    </span>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-bold truncate">{p.title}</span>
                        <span
                          style={{ color: diffColor, backgroundColor: `${diffColor}20` }}
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-bold shrink-0"
                        >
                          {p.difficulty === 'easy'
                            ? pick('Dễ', 'Easy')
                            : p.difficulty === 'medium'
                              ? pick('TB', 'Med')
                              : pick('Khó', 'Hard')}
                        </span>
                      </div>
                      <div className="text-[11px] opacity-65 font-mono flex items-center gap-2 mt-0.5">
                        {p.solved ? (
                          <span className="text-emerald-400 font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 size={11} />
                            <span>
                              AC · {formatContestClock(p.solvedAtSec ?? 0)}
                              {p.bestMaxMs !== null ? ` · ${p.bestMaxMs}ms` : ''}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 opacity-70">
                            <Circle size={10} />
                            <span>{pick('Chưa AC', 'Unsolved')}</span>
                          </span>
                        )}
                        <span>·</span>
                        <span>
                          {p.attempts} {pick('lần chấm', 'runs')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono text-[12px] font-bold tabular-nums ${
                        p.solved ? 'text-emerald-400' : 'opacity-40'
                      }`}
                    >
                      +{p.solved ? p.points : 0}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        onReviewProblem(p.problemId);
                      }}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                      className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                      title={pick('Mở bài này để xem lại / đọc phân tích', 'Review problem & editorial')}
                    >
                      <span>{pick('Xem lại', 'Review')}</span>
                      <ArrowUpRight size={11} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* FOOTER CTA */}
        <footer className="px-6 py-4 flex items-center justify-between gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 text-[11.5px] opacity-65">
            <Award size={13.5} style={{ color: rankMeta.text }} />
            <span>{pick('Kết quả đã lưu vào lịch sử thi thử.', 'Saved to contest history.')}</span>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
              className="h-9 px-4 rounded-full text-[12px] font-semibold hover:brightness-110 active:scale-95 transition-all"
            >
              {pick('Về IDE', 'Back to IDE')}
            </button>
            <button
              type="button"
              onClick={() => {
                hapticMedium();
                onStartNewContest();
              }}
              style={{
                background: 'linear-gradient(135deg, var(--accent-primary) 0%, #F59E0B 100%)',
                color: '#FFFFFF',
                boxShadow: '0 10px 24px -10px var(--accent-glow)'
              }}
              className="arena-sheen-card h-9 px-4 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
            >
              <RotateCcw size={13} />
              <span>{pick('Thi đề mới', 'New Contest')}</span>
              <Sparkles size={12} />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default ContestScorecardModal;
