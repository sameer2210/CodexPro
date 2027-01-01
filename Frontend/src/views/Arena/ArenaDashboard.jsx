import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Menu, Trophy } from "lucide-react";
import Sidebar from "../../components/layout/Sidebar";
import ArenaContestBannerStrip from "../../components/arena/ArenaContestBannerStrip";
import ArenaTopicBar from "../../components/arena/ArenaTopicBar";
import ArenaProblemTable from "../../components/arena/ArenaProblemTable";
import ArenaRightRail from "../../components/arena/ArenaRightRail";
import useProblemsCatalog from "../../hooks/useProblemsCatalog";
import api, { getTeamToken } from "../../api/config";
import { useAppSelector } from "../../store/hooks";
import { notify } from "../../lib/notify";

const ArenaDashboard = () => {
  const navigate = useNavigate();
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const hasTeamSession = Boolean(getTeamToken() || reduxIsAuth);

  const [contests, setContests] = useState([]);
  const [selectedContestId, setSelectedContestId] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [participantMode, setParticipantMode] = useState("individual");
  const [leaderboard, setLeaderboard] = useState([]);
  const [history, setHistory] = useState([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [registeringId, setRegisteringId] = useState(null);

  const {
    filteredProblems,
    solvedProblems,
    tagCounts,
    stats,
    filters,
    setFilters,
    sortBy,
    setSortBy,
    loading: problemsLoading,
    error: problemsError,
    reload: reloadProblems,
  } = useProblemsCatalog();

  const loadContests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, historyRes] = await Promise.allSettled([
        api.get("/contest/overview"),
        api.get("/contest/user/history"),
      ]);

      if (overviewRes.status === "fulfilled") {
        const list = overviewRes.value.data?.contests || [];
        setContests(list);
        const srv = Date.parse(overviewRes.value.data?.serverTime);
        if (!Number.isNaN(srv)) {
          setServerOffsetMs(srv - Date.now());
        }
        if (list.length > 0) {
          setSelectedContestId((prev) => prev || list[0]._id);
        }
      } else {
        throw overviewRes.reason;
      }

      if (historyRes.status === "fulfilled") {
        setHistory(
          historyRes.value.data?.contestHistory ||
            historyRes.value.data?.history ||
            [],
        );
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || "Failed to load Arena contests",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContests();
  }, [loadContests]);

  useEffect(() => {
    const tickId = setInterval(() => setNowTick(Date.now()), 1000);
    const resyncId = setInterval(() => {
      api
        .get("/contest/overview")
        .then((res) => {
          const srv = Date.parse(res.data?.serverTime);
          if (!Number.isNaN(srv)) setServerOffsetMs(srv - Date.now());
        })
        .catch(() => {});
    }, 60_000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setNowTick(Date.now());
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(tickId);
      clearInterval(resyncId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const selectedContest = useMemo(
    () =>
      contests.find((c) => String(c._id) === String(selectedContestId)) ||
      contests[0] ||
      null,
    [contests, selectedContestId],
  );

  useEffect(() => {
    if (!selectedContest?._id) return;
    let cancelled = false;
    Promise.allSettled([
      api.get(`/contest/${selectedContest._id}/participants`),
      api.get(`/contest/${selectedContest._id}/leaderboard`),
    ]).then(([partRes, lbRes]) => {
      if (cancelled) return;
      if (partRes.status === "fulfilled") {
        setParticipants(partRes.value.data?.participants || []);
        setParticipantMode(partRes.value.data?.mode || "individual");
      } else {
        setParticipants([]);
      }
      if (lbRes.status === "fulfilled") {
        setLeaderboard(lbRes.value.data?.leaderboard?.rankings || []);
      } else {
        setLeaderboard([]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedContest?._id]);

  const handleRegister = async (contestId) => {
    setRegisteringId(contestId);
    try {
      const res = await api.post(`/contest/${contestId}/register`);
      notify(res.data?.message || "Registered successfully", "success");
      await loadContests();
    } catch (err) {
      notify(err?.response?.data?.message || "Registration failed", "error");
    } finally {
      setRegisteringId(null);
    }
  };

  const handleSelectProblem = (problem) => {
    if (problem?._id) {
      navigate(`/problem/${problem._id}`);
    }
  };

  const handleShuffle = () => {
    if (!filteredProblems.length) return;
    const random =
      filteredProblems[Math.floor(Math.random() * filteredProblems.length)];
    handleSelectProblem(random);
  };

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const serverNow = nowTick + serverOffsetMs;

  return (
    <div className="min-h-screen flex bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] transition-colors">
      <div className="hidden lg:block fixed inset-y-0 left-0 z-40">
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onHoverExpand={() => setIsSidebarCollapsed(false)}
          onHoverCollapse={() => setIsSidebarCollapsed(true)}
        />
      </div>

      {/* Mobile Drawer */}
      {isMobileSidebarOpen && (
        <div
          onClick={() => setIsMobileSidebarOpen(false)}
          className="fixed inset-0 bg-black/25 backdrop-blur-xs z-40 lg:hidden"
          aria-hidden="true"
        />
      )}
      <div className="lg:hidden">
        <Sidebar
          isMobile
          isOpen={isMobileSidebarOpen}
          onClose={() => setIsMobileSidebarOpen(false)}
        />
      </div>

      <main
        className={`flex-1 p-4 sm:p-6 lg:p-8 min-w-0 transition-[margin] duration-300 ${
          isSidebarCollapsed ? "lg:ml-20" : "lg:ml-64"
        }`}
      >
        <div className="max-w-[1440px] mx-auto space-y-6">
          {/* Compact Arena Header */}
          <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--cx-border-subtle)]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden w-9 h-9 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] flex items-center justify-center cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="w-9 h-9 rounded-full bg-[var(--cx-accent-amber)] text-black flex items-center justify-center">
                <Trophy className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-xl font-medium tracking-tight text-[var(--cx-text-primary)]">
                  Arena
                </h1>
                <p className="text-xs text-[var(--cx-text-secondary)]">
                  {hasTeamSession
                    ? "Team Arena · Contests & Practice"
                    : "Individual Arena · Contests & Practice"}
                </p>
              </div>
            </div>

            <span className="px-3 py-1 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs font-medium text-[var(--cx-text-primary)]">
              {hasTeamSession ? "Team Mode" : "Individual Mode"}
            </span>
          </header>

          {error && (
            <div className="rounded-xl border border-[#FF375F]/30 bg-[#FF375F]/10 p-4 text-xs text-[#FF375F] flex items-center justify-between">
              <span>{error}</span>
              <button
                type="button"
                onClick={loadContests}
                className="px-3 py-1 rounded bg-[#FF375F]/20 font-semibold"
              >
                Retry
              </button>
            </div>
          )}

          {/* 2-Column Screenshot 1 Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Main Column: Featured Contests + Topic Tags + Problem Table */}
            <div className="lg:col-span-8 space-y-6 min-w-0">
              <section aria-label="Featured Contests">
                <ArenaContestBannerStrip
                  contests={contests}
                  selectedContestId={selectedContest?._id}
                  serverNow={serverNow}
                  registeringId={registeringId}
                  loading={loading}
                  onSelect={setSelectedContestId}
                  onRegister={handleRegister}
                  onEnter={(id) => navigate(`/contest/${id}`)}
                />
              </section>

              <section aria-label="Topic Filters">
                <ArenaTopicBar
                  tagCounts={tagCounts}
                  selectedTag={filters.tag}
                  onSelectTag={(tag) => setFilters((prev) => ({ ...prev, tag }))}
                />
              </section>

              <section aria-label="Problem Discovery">
                <ArenaProblemTable
                  problems={filteredProblems}
                  solvedProblems={solvedProblems}
                  stats={stats}
                  filters={filters}
                  onFiltersChange={setFilters}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  onSelectProblem={handleSelectProblem}
                  onShuffle={handleShuffle}
                  loading={problemsLoading}
                  error={problemsError}
                  onRetry={reloadProblems}
                />
              </section>
            </div>

            {/* Right Rail: Schedule/Timer, Participants, Leaderboard/History */}
            <div className="lg:col-span-4">
              <ArenaRightRail
                selectedContest={selectedContest}
                serverNow={serverNow}
                participants={participants}
                participantMode={participantMode}
                leaderboard={leaderboard}
                history={history}
                registeringId={registeringId}
                onRegister={handleRegister}
                onEnter={(id) => navigate(`/contest/${id}`)}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ArenaDashboard;
