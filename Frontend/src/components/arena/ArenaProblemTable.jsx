import { ArrowUpDown, Check, Filter, Search, Shuffle } from "lucide-react";
import { isProblemSolved } from "../../utils/problemFilters";

const DIFFICULTY_TEXT = {
  easy: "text-[#00B8A3]",
  medium: "text-[#FFC01E]",
  hard: "text-[#FF375F]",
};

const DIFFICULTY_LABEL = {
  easy: "Easy",
  medium: "Med.",
  hard: "Hard",
};

const ArenaProblemTable = ({
  problems = [],
  solvedProblems = [],
  stats = { total: 0, solved: 0 },
  filters = { search: "", difficulty: "all", status: "all" },
  onFiltersChange,
  sortBy = "default",
  onSortChange,
  onSelectProblem,
  onShuffle,
  loading = false,
  error = null,
  onRetry,
}) => {
  const solvedPct =
    stats.total > 0 ? Math.round((stats.solved / stats.total) * 100) : 0;

  const cycleSort = () => {
    const order = ["default", "title", "difficulty"];
    const next = order[(order.indexOf(sortBy) + 1) % order.length];
    onSortChange(next);
  };

  return (
    <div className="space-y-3">
      {/* Search, Sort, Filter, Solved Ring & Shuffle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-[var(--cx-text-primary)]/40 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={filters.search || ""}
              onChange={(e) =>
                onFiltersChange({ ...filters, search: e.target.value })
              }
              placeholder="Search questions"
              aria-label="Search questions"
              className="w-full pl-9 pr-3 py-1.5 rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-primary)] placeholder-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-default)]"
            />
          </div>

          <button
            type="button"
            onClick={cycleSort}
            title={`Sort: ${sortBy}`}
            aria-label={`Sort problems (${sortBy})`}
            className="w-8 h-8 rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] flex items-center justify-center text-[var(--cx-text-primary)]/70 hover:text-[var(--cx-text-primary)] cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>

          <select
            aria-label="Filter by difficulty"
            value={filters.difficulty || "all"}
            onChange={(e) =>
              onFiltersChange({ ...filters, difficulty: e.target.value })
            }
            className="px-3 py-1.5 rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-primary)]/80 focus:outline-none"
          >
            <option value="all">All Levels</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>

          <div className="inline-flex items-center gap-1 rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] px-2.5 py-1">
            <Filter className="w-3 h-3 text-[var(--cx-text-primary)]/50" />
            <select
              aria-label="Filter by solved status"
              value={filters.status || "all"}
              onChange={(e) =>
                onFiltersChange({ ...filters, status: e.target.value })
              }
              className="bg-transparent text-xs text-[var(--cx-text-primary)]/80 focus:outline-none"
            >
              <option value="all" className="bg-[var(--cx-bg-elevated)]">All Status</option>
              <option value="solved" className="bg-[var(--cx-bg-elevated)]">Solved</option>
              <option value="unsolved" className="bg-[var(--cx-bg-elevated)]">Unsolved</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-[var(--cx-text-primary)]/70">
          <div className="flex items-center gap-2" title={`${solvedPct}% Solved`}>
            <span className="w-3.5 h-3.5 rounded-full border-2 border-white/20 border-t-[#00B8A3] inline-block" />
            <span>
              <strong className="text-[var(--cx-text-primary)]">{stats.solved}</strong>/{stats.total} Solved
            </span>
          </div>
          <button
            type="button"
            onClick={onShuffle}
            disabled={!problems.length}
            aria-label="Pick random problem"
            title="Pick random problem"
            className="w-8 h-8 rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] flex items-center justify-center text-[var(--cx-text-primary)]/70 hover:text-[var(--cx-text-primary)] disabled:opacity-40 cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Problem List */}
      {error && (
        <div className="rounded-xl border border-[#FF375F]/30 bg-[#FF375F]/10 p-4 text-xs text-[#FF375F] flex items-center justify-between">
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 rounded bg-[#FF375F]/20 font-semibold hover:bg-[#FF375F]/30"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="space-y-2" aria-label="Loading problems">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-11 rounded-lg bg-[var(--cx-bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : !problems.length ? (
        <div className="rounded-xl bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] p-8 text-center text-xs text-[var(--cx-text-primary)]/60">
          No coding problems match your current filters.
        </div>
      ) : (
        <div className="space-y-1">
          {problems.map((problem, index) => {
            const solved = isProblemSolved(problem._id, solvedProblems);
            const diffKey = String(problem.difficulty || "easy").toLowerCase();
            return (
              <button
                key={problem._id}
                type="button"
                onClick={() => onSelectProblem(problem)}
                className={`w-full text-left px-4 py-3 rounded-lg flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                  index % 2 === 0 ? "bg-[var(--cx-bg-elevated)]/80" : "bg-transparent"
                } hover:bg-[var(--cx-hover-bg)]`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-5 flex-shrink-0 flex items-center justify-center">
                    {solved ? (
                      <Check className="w-4 h-4 text-[#00B8A3]" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-white/20" />
                    )}
                  </span>
                  <span className="text-sm text-[var(--cx-text-primary)] font-medium truncate">
                    {`${index + 1}. ${problem.title}`}
                  </span>
                </div>

                <div className="flex items-center gap-6 flex-shrink-0 text-xs">
                  <span className="text-[var(--cx-text-primary)]/50 w-12 text-right font-mono">
                    {typeof problem.acceptanceRate === "number"
                      ? `${problem.acceptanceRate.toFixed(1)}%`
                      : "—"}
                  </span>
                  <span
                    className={`w-12 text-right font-semibold ${
                      DIFFICULTY_TEXT[diffKey] || "text-[var(--cx-text-primary)]/70"
                    }`}
                  >
                    {DIFFICULTY_LABEL[diffKey] || problem.difficulty}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ArenaProblemTable;
