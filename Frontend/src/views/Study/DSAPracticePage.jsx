import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bookmark,
  Building2,
  Check,
  Filter,
  Lock,
  Search,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import ArenaLayout from "../../components/arena/layout/ArenaLayout";
import StudyLayout from "../../components/study/layout/StudyLayout";
import {
  DifficultyBadge,
  StudyCard,
  StudyEmptyState,
  StudyErrorState,
} from "../../components/study/shared/StudyPrimitives";
import useProblemsCatalog from "../../hooks/useProblemsCatalog";
import { getProblemTags, isProblemSolved } from "../../utils/problemFilters";
import api from "../../api/config";
import { notify } from "../../lib/notify";

const DSAPracticePage = ({ layoutMode = "study" }) => {
  const navigate = useNavigate();
  const {
    allProblems,
    filteredProblems,
    solvedProblems,
    tagCounts,
    stats,
    filters,
    setFilters,
    sortBy,
    setSortBy,
    loading,
    error,
    reload,
  } = useProblemsCatalog();

  const [quickTab, setQuickTab] = useState("pattern");
  const [potdId, setPotdId] = useState(null);
  const [bookmarkedIds, setBookmarkedIds] = useState([]);
  const [companyScope, setCompanyScope] = useState("global");
  const [companySearch, setCompanySearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .get("/arena/daily")
      .then((res) => {
        if (!cancelled) setPotdId(res.data?.problem?._id || null);
      })
      .catch(() => {});

    api
      .get("/problem/bookmarks")
      .then((res) => {
        if (!cancelled) setBookmarkedIds(res.data?.bookmarks || []);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const solvedByDifficulty = useMemo(() => {
    const counts = { easy: 0, medium: 0, hard: 0 };
    allProblems.forEach((p) => {
      if (isProblemSolved(p?._id, solvedProblems)) {
        const key = String(p?.difficulty || "").toLowerCase();
        if (key in counts) counts[key]++;
      }
    });
    return counts;
  }, [allProblems, solvedProblems]);

  const handleToggleBookmark = async (e, problemId) => {
    e.stopPropagation();
    try {
      const res = await api.post(`/problem/${problemId}/bookmark`);
      setBookmarkedIds(res.data?.bookmarks || []);
    } catch (err) {
      notify(err?.response?.data?.message || "Bookmark unavailable", "error");
    }
  };

  const handleShuffle = () => {
    if (!filteredProblems.length) return;
    const pick =
      filteredProblems[Math.floor(Math.random() * filteredProblems.length)];
    if (pick?._id) navigate(`/study/dsa/${pick._id}`);
  };

  const progressPct =
    stats.total > 0 ? Math.round((stats.solved / stats.total) * 100) : 0;

  const LayoutWrapper = layoutMode === "arena" ? ArenaLayout : StudyLayout;

  return (
    <LayoutWrapper>
      <div className="max-w-[1400px] mx-auto p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Main Column */}
          <div className="xl:col-span-9 space-y-5 min-w-0">
            {/* Header + Your Progress Card */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-7 space-y-1.5">
                <div className="text-xs text-[var(--cx-text-muted)]">
                  Practice / <span className="text-[var(--cx-text-primary)]">DSA</span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--cx-text-primary)]">
                  DSA Practice Set
                </h1>
                <p className="text-xs text-[var(--cx-text-secondary)] leading-relaxed">
                  Build problem-solving skills with DSA practice organised by
                  topic, pattern, and difficulty.
                </p>
              </div>

              <StudyCard className="md:col-span-5 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--cx-text-secondary)]">Your Progress</span>
                  <span className="font-semibold text-[var(--cx-text-primary)]">
                    {stats.solved}{" "}
                    <span className="text-[var(--cx-text-muted)] font-normal">
                      / {stats.total}
                    </span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--cx-border-subtle)] overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  <div>
                    <div className="text-[var(--cx-text-secondary)]">
                      {solvedByDifficulty.easy}/{stats.easy}
                    </div>
                    <div className="h-1 rounded-full bg-[var(--cx-border-subtle)] mt-1 overflow-hidden">
                      <div
                        className="h-full bg-[#22C55E]"
                        style={{
                          width: `${stats.easy ? (solvedByDifficulty.easy / stats.easy) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--cx-text-secondary)]">
                      {solvedByDifficulty.medium}/{stats.medium}
                    </div>
                    <div className="h-1 rounded-full bg-[var(--cx-border-subtle)] mt-1 overflow-hidden">
                      <div
                        className="h-full bg-[#F59E0B]"
                        style={{
                          width: `${stats.medium ? (solvedByDifficulty.medium / stats.medium) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--cx-text-secondary)]">
                      {solvedByDifficulty.hard}/{stats.hard}
                    </div>
                    <div className="h-1 rounded-full bg-[var(--cx-border-subtle)] mt-1 overflow-hidden">
                      <div
                        className="h-full bg-[#EF4444]"
                        style={{
                          width: `${stats.hard ? (solvedByDifficulty.hard / stats.hard) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </StudyCard>
            </div>

            {/* Quick Filters */}
            <StudyCard className="p-2 flex flex-wrap items-center gap-2">
              {[
                { id: "pattern", label: "Pattern Based", icon: SlidersHorizontal },
                { id: "company", label: "Company Asked", icon: Building2 },
                { id: "frequency", label: "Asked Frequency", icon: Sparkles },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setQuickTab(id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                    quickTab === id
                      ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
                      : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </StudyCard>

            {quickTab === "pattern" && tagCounts.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilters((p) => ({ ...p, tag: "all" }))}
                  className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                    filters.tag === "all"
                      ? "bg-[var(--cx-bg-nav-active)] border-[var(--cx-border-default)] text-[var(--cx-text-primary)]"
                      : "bg-[var(--cx-bg-elevated)] border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)]"
                  }`}
                >
                  All Patterns
                </button>
                {tagCounts.slice(0, 10).map(({ tag, count }) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setFilters((p) => ({
                        ...p,
                        tag: p.tag === tag ? "all" : tag,
                      }))
                    }
                    className={`px-2.5 py-1 rounded-md text-xs border capitalize cursor-pointer ${
                      filters.tag === tag
                        ? "bg-[var(--cx-bg-nav-active)] border-[var(--cx-border-default)] text-[var(--cx-text-primary)]"
                        : "bg-[var(--cx-bg-elevated)] border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)]"
                    }`}
                  >
                    {tag} <span className="text-[var(--cx-text-muted)]">{count}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[var(--cx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={filters.search}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, search: e.target.value }))
                  }
                  placeholder="Search problem"
                  aria-label="Search problem"
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-primary)] placeholder-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-default)]"
                />
              </div>

              <div className="flex items-center gap-2 text-xs text-[var(--cx-text-secondary)]">
                <span>{filteredProblems.length} problems</span>

                <select
                  aria-label="Filter difficulty"
                  value={filters.difficulty}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, difficulty: e.target.value }))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-primary)]"
                >
                  <option value="all">All Levels</option>
                  <option value="easy">Basic</option>
                  <option value="medium">Core</option>
                  <option value="hard">Pro</option>
                </select>

                <button
                  type="button"
                  onClick={() =>
                    setSortBy((s) =>
                      s === "default"
                        ? "difficulty"
                        : s === "difficulty"
                          ? "title"
                          : "default",
                    )
                  }
                  title={`Sort: ${sortBy}`}
                  aria-label="Cycle sort order"
                  className="p-2 rounded-lg bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-default)] cursor-pointer"
                >
                  <Filter className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleShuffle}
                  disabled={!filteredProblems.length}
                  aria-label="Shuffle problem"
                  className="p-2 rounded-lg bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-default)] disabled:opacity-40 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {error && <StudyErrorState message={error} onRetry={reload} />}

            {/* Problem Table */}
            {loading ? (
              <div className="space-y-2" aria-label="Loading DSA problems">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-12 rounded-lg bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProblems.length === 0 ? (
              <StudyEmptyState
                title="No problems found"
                description="Try clearing your search or difficulty filters."
              />
            ) : (
              <StudyCard className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--cx-border-subtle)] text-[var(--cx-text-muted)] font-medium">
                      <th className="py-3 px-4">Problem</th>
                      <th className="py-3 px-3">Difficulty</th>
                      <th className="py-3 px-3 hidden sm:table-cell">Companies</th>
                      <th className="py-3 px-3 hidden md:table-cell">Topics</th>
                      <th className="py-3 px-4 text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProblems.map((problem, idx) => {
                      const solved = isProblemSolved(problem._id, solvedProblems);
                      const tags = getProblemTags(problem);
                      const isPotd =
                        potdId && String(potdId) === String(problem._id);
                      const bookmarked = bookmarkedIds.some(
                        (id) => String(id) === String(problem._id),
                      );
                      return (
                        <tr
                          key={problem._id}
                          onClick={() => navigate(`/study/dsa/${problem._id}`)}
                          className="border-b border-[var(--cx-border-subtle)] last:border-b-0 hover:bg-[var(--cx-bg-nav-active)] transition-colors cursor-pointer"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 ${
                                  solved
                                    ? "bg-[#22C55E]/20 text-[#22C55E]"
                                    : "border border-[var(--cx-border-default)]"
                                }`}
                              >
                                {solved && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="text-[var(--cx-text-primary)] font-medium truncate">
                                {`${idx + 1}. ${problem.title}`}
                              </span>
                              {isPotd && (
                                <span className="px-1.5 py-0.5 rounded bg-[#2563EB]/20 text-[#60A5FA] text-[10px] font-semibold flex-shrink-0">
                                  POTD
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <DifficultyBadge difficulty={problem.difficulty} />
                          </td>

                          <td className="py-3 px-3 hidden sm:table-cell text-[var(--cx-text-muted)]">
                            {Array.isArray(problem.companies) &&
                            problem.companies.length > 0 ? (
                              <span>{problem.companies.slice(0, 2).join(", ")}</span>
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-[#2563EB]" />
                            )}
                          </td>

                          <td className="py-3 px-3 hidden md:table-cell">
                            <div className="flex items-center gap-1.5">
                              {tags[0] && (
                                <span className="px-2 py-0.5 rounded bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)] capitalize">
                                  {tags[0]}
                                </span>
                              )}
                              {tags.length > 1 && (
                                <span className="text-[var(--cx-text-muted)]">
                                  + {tags.length - 1} more
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              aria-label={`Bookmark ${problem.title}`}
                              onClick={(e) => handleToggleBookmark(e, problem._id)}
                              className={`p-1.5 rounded-md hover:bg-[var(--cx-border-subtle)] cursor-pointer ${
                                bookmarked ? "text-[#EAB308]" : "text-[var(--cx-text-muted)]"
                              }`}
                            >
                              <Bookmark
                                className="w-3.5 h-3.5"
                                fill={bookmarked ? "currentColor" : "none"}
                              />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </StudyCard>
            )}
          </div>

          {/* Right Rail: Top Companies */}
          <StudyCard className="xl:col-span-3 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                Top Companies
              </h2>
              <span className="text-[11px] text-[var(--cx-text-muted)]">Soon</span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--cx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={companySearch}
                onChange={(e) => setCompanySearch(e.target.value)}
                placeholder="Search companies..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-primary)] placeholder-[var(--cx-text-muted)]"
              />
            </div>

            <div className="grid grid-cols-2 p-1 rounded-lg bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] text-xs">
              {["global", "indian"].map((scope) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => setCompanyScope(scope)}
                  className={`py-1 rounded-md capitalize cursor-pointer ${
                    companyScope === scope
                      ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] font-medium"
                      : "text-[var(--cx-text-muted)]"
                  }`}
                >
                  {scope}
                </button>
              ))}
            </div>

            <p className="text-xs text-[var(--cx-text-muted)] leading-relaxed">
              Company tags ({companyScope}) will appear here once problem
              company metadata is populated in the backend.
            </p>
          </StudyCard>
        </div>
      </div>
    </LayoutWrapper>
  );
};

export default DSAPracticePage;
