import React, { useState } from 'react';
import {
  Trophy,
  CheckCircle2,
  Clock,
  Lock,
  Flag,
  Check
} from 'lucide-react';
import { ContestSession, formatContestClock } from '../../services/contestEngine';
import { hapticLight, hapticMedium, hapticSelection } from '../../utils/iosNative';
import { useI18n } from '../../utils/i18n';

interface ContestHudBarProps {
  session: ContestSession;
  remainingSec: number;
  activeFilePath?: string | null;
  onSelectProblem: (index: number) => void;
  onFinishContest: () => void;
  compact?: boolean;
}

export const ContestHudBar: React.FC<ContestHudBarProps> = ({
  session,
  remainingSec,
  activeFilePath,
  onSelectProblem,
  onFinishContest,
  compact = false
}) => {
  const { pick } = useI18n();
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const solvedCount = session.problems.filter((p) => p.solved).length;
  const isDanger = remainingSec <= 180;
  const isWarn = !isDanger && remainingSec <= 600;

  return (
    <div
      style={{
        background: isDanger
          ? 'linear-gradient(90deg, rgba(244, 63, 94, 0.16) 0%, rgba(245, 158, 11, 0.08) 55%, var(--bg-panel-alt) 100%)'
          : 'linear-gradient(90deg, color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt)) 0%, rgba(245, 158, 11, 0.08) 55%, var(--bg-panel-alt) 100%)',
        color: 'var(--text-primary)'
      }}
      className={`px-3 ${
        compact ? 'py-1.5 gap-1.5' : 'py-2 gap-2.5'
      } flex items-center justify-between flex-wrap shrink-0`}
    >
      {/* LEFT: CONTEST BADGE + CLICKABLE PROBLEM SLOTS */}
      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
        <span
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.16)',
            color: '#FBBF24'
          }}
          className="h-6 px-2.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1.5 shrink-0"
        >
          <Trophy size={11} />
          <span className="hidden sm:inline">{pick('THI THỬ', 'CONTEST')}</span>
          <span className="font-mono tabular-nums opacity-85">
            {solvedCount}/{session.problems.length}
          </span>
        </span>

        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {session.problems.map((p, idx) => {
            const isActive =
              activeFilePath === p.fileName ||
              (!activeFilePath && session.activeIndex === idx);
            return (
              <button
                key={p.problemId}
                type="button"
                onClick={() => {
                  hapticSelection();
                  setConfirmSubmit(false);
                  onSelectProblem(idx);
                }}
                style={{
                  backgroundColor: isActive
                    ? 'var(--bg-panel)'
                    : p.solved
                      ? 'rgba(16, 185, 129, 0.14)'
                      : 'color-mix(in srgb, var(--bg-panel) 55%, transparent)',
                  color: p.solved
                    ? '#34D399'
                    : isActive
                      ? 'var(--text-primary)'
                      : 'var(--text-secondary)',
                  boxShadow: isActive ? '0 4px 12px -6px rgba(0,0,0,0.45)' : 'none'
                }}
                className={`h-6 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0 ${
                  isActive ? 'ring-1 ring-[var(--accent-primary)]/40' : ''
                }`}
                title={`${p.slotLabel}. ${p.title} (${p.points}đ)`}
              >
                <span className="font-mono font-black">{p.slotLabel}</span>
                {p.solved ? (
                  <CheckCircle2 size={11.5} className="text-emerald-400" />
                ) : (
                  <span className="hidden md:inline truncate max-w-[110px] font-medium opacity-85">
                    {p.title}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* RIGHT: EXAM LOCK + LIVE CLOCK + SUBMIT */}
      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
        {session.examLockEnabled && (
          <span
            style={{
              backgroundColor: 'rgba(244, 63, 94, 0.14)',
              color: '#FB7185'
            }}
            className="hidden sm:inline-flex h-6 px-2.5 rounded-full text-[10.5px] font-semibold items-center gap-1"
            title={pick('AI & Gợi ý tạm khóa cho tới khi nộp bài', 'AI & Hints locked until submission')}
          >
            <Lock size={10} />
            <span>{pick('Khóa AI', 'AI Locked')}</span>
          </span>
        )}

        <div
          style={{
            backgroundColor: isDanger
              ? 'rgba(244, 63, 94, 0.2)'
              : isWarn
                ? 'rgba(245, 158, 11, 0.18)'
                : 'var(--bg-panel)',
            color: isDanger ? '#FB7185' : isWarn ? '#FBBF24' : 'var(--text-primary)'
          }}
          className={`h-6 px-2.5 rounded-full font-mono text-[11.5px] font-bold tabular-nums inline-flex items-center gap-1.5 ${
            isDanger ? 'animate-pulse' : ''
          }`}
        >
          <Clock size={11} />
          <span>{formatContestClock(remainingSec)}</span>
        </div>

        {confirmSubmit ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                hapticMedium();
                setConfirmSubmit(false);
                onFinishContest();
              }}
              className="h-6 px-2.5 rounded-full bg-rose-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
            >
              <Check size={11} />
              <span>{pick('Xác nhận nộp', 'Confirm')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setConfirmSubmit(false);
              }}
              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
              className="h-6 px-2 rounded-full text-[10.5px] font-semibold hover:text-[var(--text-primary)]"
            >
              {pick('Hủy', 'No')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setConfirmSubmit(true);
            }}
            style={{
              backgroundColor: 'rgba(244, 63, 94, 0.16)',
              color: '#FB7185'
            }}
            className="h-6 px-2.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 hover:bg-rose-500 hover:text-white active:scale-95 transition-all"
          >
            <Flag size={10.5} />
            <span>{pick('Nộp bài', 'Submit')}</span>
          </button>
        )}
      </div>
    </div>
  );
};
