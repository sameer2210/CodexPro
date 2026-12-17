import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Play,
  RotateCcw,
  Send,
  Trophy,
} from "lucide-react";

const formatDuration = (ms) => {
  if (ms <= 0) return "00:00:00";
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
};

const ContestTopBar = ({
  contestName,
  problems = [],
  selectedProblemId,
  onSelectProblem,
  onPrevProblem,
  onNextProblem,
  hasPrev,
  hasNext,
  onBack,
  onResetCode,
  onRun,
  onSubmit,
  runLoading,
  submitLoading,
  disabled,
  remainingMs,
  contestStatus,
  isRegistered,
  onOpenLeaderboard,
}) => {
  const isEnded = contestStatus === "completed" || contestStatus === "cancelled" || remainingMs <= 0;
  const isPaused = contestStatus === "paused";
  const isLowTime = !isEnded && !isPaused && remainingMs > 0 && remainingMs <= 5 * 60 * 1000;

  return (
    <header className="h-12 px-3 bg-[#1A1A1A] border-b border-white/10 flex items-center justify-between gap-2 flex-shrink-0">
      {/* Left: Back + Problem Selector + Prev/Next */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Arena"
          className="p-1.5 rounded-md text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-[#262626] border border-white/10">
          <List className="w-3.5 h-3.5 text-white/60 flex-shrink-0" />
          <select
            aria-label="Select contest problem"
            value={selectedProblemId || ""}
            onChange={(e) => {
              const found = problems.find((p) => String(p._id) === e.target.value);
              if (found) onSelectProblem(found);
            }}
            className="bg-transparent text-xs font-medium text-white focus:outline-none max-w-[160px] sm:max-w-[220px] truncate"
          >
            {problems.map((p, idx) => (
              <option key={p._id} value={p._id} className="bg-[#262626]">
                {idx + 1}. {p.title}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onPrevProblem}
          disabled={!hasPrev}
          aria-label="Previous problem"
          className="p-1.5 rounded-md bg-[#262626] text-white/70 hover:text-white disabled:opacity-35 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onNextProblem}
          disabled={!hasNext}
          aria-label="Next problem"
          className="p-1.5 rounded-md bg-[#262626] text-white/70 hover:text-white disabled:opacity-35 cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Center: Reset / Run / Submit */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onResetCode}
          disabled={disabled}
          title="Reset to starter code"
          aria-label="Reset code"
          className="px-2.5 py-1.5 rounded-md bg-[#262626] hover:bg-[#323232] text-xs text-white/80 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        <button
          type="button"
          onClick={onRun}
          disabled={runLoading || disabled}
          className="px-3 py-1.5 rounded-md bg-[#262626] hover:bg-[#323232] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 text-[#00B8A3]" />
          <span>{runLoading ? "Running..." : "Run"}</span>
        </button>

        <button
          type="button"
          onClick={onSubmit}
          disabled={submitLoading || disabled}
          className="px-3.5 py-1.5 rounded-md bg-[#2CBB5D] hover:bg-[#34d068] text-xs font-bold text-black flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{submitLoading ? "Submitting..." : "Submit"}</span>
        </button>
      </div>

      {/* Right: Contest Name, Timer & Leaderboard */}
      <div className="flex items-center gap-2">
        <span className="hidden xl:inline text-xs text-white/55 truncate max-w-[140px]">
          {contestName}
        </span>
        <span className="hidden xl:inline text-xs text-white/40">
          · {isRegistered ? "Registered" : "View Only"}
        </span>

        <div
          data-testid="contest-timer"
          className={`px-2.5 py-1 rounded-md font-mono text-xs font-bold flex items-center gap-1.5 border ${
            isEnded
              ? "border-[#FF375F]/40 bg-[#FF375F]/15 text-[#FF375F]"
              : isPaused
                ? "border-amber-500/40 bg-amber-500/15 text-[#FFC01E]"
                : isLowTime
                  ? "border-amber-500/40 bg-amber-500/15 text-[#FFC01E] animate-pulse"
                  : "border-[#00B8A3]/40 bg-[#00B8A3]/10 text-[#00B8A3]"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>
            {contestStatus === "cancelled"
              ? "CANCELLED"
              : isPaused
                ? "PAUSED"
                : isEnded
                  ? "ENDED"
                  : formatDuration(remainingMs)}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenLeaderboard}
          aria-label="Open Leaderboard"
          className="p-1.5 rounded-md bg-[#262626] border border-white/10 text-[#FFC01E] hover:bg-[#323232] cursor-pointer"
        >
          <Trophy className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};

export default ContestTopBar;
