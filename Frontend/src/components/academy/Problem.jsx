import React, { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { useDispatch, useSelector } from "react-redux";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  Flame,
  Folder,
  FolderPlus,
  Grid,
  List,
  ListPlus,
  Play,
  Plus,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { fetchSolvedProblems } from "../../store/slices/problemSlice";
import axiosClient from "../../utils/axiosClient";
import computeDsaProgress from "../../utils/dsaProgress";
import ArenaLayout from "../arena/layout/ArenaLayout";
import AppShell from "../layout/AppShell";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Badge from "../ui/Badge";
import Modal from "../ui/Modal";
import { fadeUpVariant, staggerContainerVariant } from "../../lib/motion";

const formatShortDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

const Problem = ({ embedded = false, layoutMode = "default" }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const problemState = useSelector((state) => state.problem);
  const solvedProblems = Array.isArray(problemState?.solvedProblems)
    ? problemState.solvedProblems
    : [];

  const [problems, setProblems] = useState([]);
  const [profileProblems, setProfileProblems] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [streaks, setStreaks] = useState({ currentStreak: 0, maxStreak: 0 });
  const [heatmap, setHeatmap] = useState([]);
  const [playlists, setPlaylists] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [potd, setPotd] = useState(null);
  const [potdLoading, setPotdLoading] = useState(!embedded);
  const [potdError, setPotdError] = useState(null);

  const [filters, setFilters] = useState({
    difficulty: "all",
    tag: "all",
    status: "all",
    search: "",
  });
  const [sortBy, setSortBy] = useState("title");
  const [viewMode, setViewMode] = useState("card");
  const [activityTab, setActivityTab] = useState("solved"); // solved | attempted | history

  // Playlist modals
  const [showPlaylistModal, setShowPlaylistModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [playlistLoading, setPlaylistLoading] = useState(false);
  const [selectedProblemForPlaylist, setSelectedProblemForPlaylist] =
    useState(null);
  const [showAddToPlaylistModal, setShowAddToPlaylistModal] = useState(false);
  const [addingToPlaylist, setAddingToPlaylist] = useState(false);

  const fetchAllData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);

      const [
        allProblemsRes,
        playlistsRes,
        profileAllRes,
        submissionsRes,
        streaksRes,
        heatmapRes,
      ] = await Promise.allSettled([
        axiosClient.get("/problem/getAllProblems"),
        user ? axiosClient.get("/playlists/user") : Promise.resolve({ data: [] }),
        user
          ? axiosClient.get("/problem/profile/allProblems")
          : Promise.resolve({ data: null }),
        user
          ? axiosClient.get("/user/submissions")
          : Promise.resolve({ data: null }),
        user ? axiosClient.get("/user/streaks") : Promise.resolve({ data: null }),
        user ? axiosClient.get("/user/heatmap") : Promise.resolve({ data: null }),
      ]);

      if (allProblemsRes.status === "rejected") {
        throw allProblemsRes.reason || new Error("Failed to load problems");
      }

      const rawProblems = Array.isArray(allProblemsRes.value?.data)
        ? allProblemsRes.value.data
        : Array.isArray(allProblemsRes.value?.data?.problems)
          ? allProblemsRes.value.data.problems
          : [];
      setProblems(rawProblems);

      if (playlistsRes.status === "fulfilled") {
        const pData = playlistsRes.value?.data;
        setPlaylists(
          Array.isArray(pData)
            ? pData
            : Array.isArray(pData?.playlists)
              ? pData.playlists
              : [],
        );
      }

      if (profileAllRes.status === "fulfilled" && profileAllRes.value?.data) {
        setProfileProblems(
          Array.isArray(profileAllRes.value.data.problems)
            ? profileAllRes.value.data.problems
            : [],
        );
      }

      if (submissionsRes.status === "fulfilled" && submissionsRes.value?.data) {
        setSubmissions(
          Array.isArray(submissionsRes.value.data.submissions)
            ? submissionsRes.value.data.submissions
            : [],
        );
      }

      if (streaksRes.status === "fulfilled" && streaksRes.value?.data) {
        setStreaks({
          currentStreak: streaksRes.value.data.currentStreak || 0,
          maxStreak: streaksRes.value.data.maxStreak || 0,
        });
      }

      if (heatmapRes.status === "fulfilled" && heatmapRes.value?.data) {
        setHeatmap(
          Array.isArray(heatmapRes.value.data.submissions)
            ? heatmapRes.value.data.submissions
            : [],
        );
      }
    } catch (err) {
      setLoadError(
        err?.response?.data?.message || err?.message || "Error loading problems",
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchAllData();
    if (user) {
      dispatch(fetchSolvedProblems());
    }
  }, [dispatch, fetchAllData, user]);

  useEffect(() => {
    if (embedded) return undefined;
    let cancelled = false;
    setPotdLoading(true);
    setPotdError(null);
    axiosClient
      .get("/api/arena/daily-problem")
      .then((res) => {
        if (!cancelled) {
          setPotd(res?.data?.problem || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPotdError("Could not load Problem of the Day.");
        }
      })
      .finally(() => {
        if (!cancelled) setPotdLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [embedded]);

  const solvedIdSet = useMemo(() => {
    const ids = new Set();
    for (const item of solvedProblems) {
      const id = typeof item === "string" ? item : item?._id;
      if (id) ids.add(String(id));
    }
    for (const item of profileProblems) {
      if (item?.isSolved && item?._id) ids.add(String(item._id));
    }
    return ids;
  }, [solvedProblems, profileProblems]);

  const attemptingIdSet = useMemo(() => {
    const ids = new Set();
    for (const item of profileProblems) {
      if (item?.isAttempting && !item?.isSolved && item?._id) {
        ids.add(String(item._id));
      }
    }
    return ids;
  }, [profileProblems]);

  // Merge status onto problems list so progress calculations work even if /profile/allProblems wasn't returned
  const enrichedProblems = useMemo(() => {
    const source = profileProblems.length > 0 ? profileProblems : problems;
    return source.map((p) => {
      const pid = String(p._id);
      const isSolved = Boolean(p.isSolved || solvedIdSet.has(pid));
      const isAttempting = Boolean(
        !isSolved && (p.isAttempting || attemptingIdSet.has(pid)),
      );
      return { ...p, isSolved, isAttempting };
    });
  }, [attemptingIdSet, problems, profileProblems, solvedIdSet]);

  const progress = useMemo(
    () =>
      computeDsaProgress({
        problems: enrichedProblems,
        submissions,
        streaks,
        heatmap,
      }),
    [enrichedProblems, heatmap, streaks, submissions],
  );

  const availableTags = useMemo(
    () => progress.topics.map((t) => t.topic),
    [progress.topics],
  );

  const filteredProblems = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const diffOrder = { easy: 1, medium: 2, hard: 3 };

    return problems
      .map((p) => {
        const pid = String(p._id);
        const isSolved = solvedIdSet.has(pid);
        const isAttempting = !isSolved && attemptingIdSet.has(pid);
        return { ...p, isSolved, isAttempting };
      })
      .filter((p) => {
        if (
          filters.difficulty !== "all" &&
          String(p.difficulty || "").toLowerCase() !== filters.difficulty
        ) {
          return false;
        }
        if (filters.tag !== "all") {
          const tags = Array.isArray(p.tags)
            ? p.tags.map((t) => String(t).toLowerCase())
            : [];
          if (!tags.includes(filters.tag.toLowerCase())) return false;
        }
        if (filters.status === "solved" && !p.isSolved) return false;
        if (filters.status === "attempted" && !p.isAttempting) return false;
        if (filters.status === "unsolved" && p.isSolved) return false;
        if (q) {
          const titleMatch = String(p.title || "").toLowerCase().includes(q);
          const tagMatch = (Array.isArray(p.tags) ? p.tags : []).some((t) =>
            String(t).toLowerCase().includes(q),
          );
          if (!titleMatch && !tagMatch) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "difficulty") {
          return (
            (diffOrder[String(a.difficulty || "").toLowerCase()] || 4) -
            (diffOrder[String(b.difficulty || "").toLowerCase()] || 4)
          );
        }
        return String(a.title || "").localeCompare(String(b.title || ""));
      });
  }, [attemptingIdSet, filters, problems, solvedIdSet, sortBy]);

  const handleCreatePlaylist = async (e) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    try {
      setPlaylistLoading(true);
      const { data } = await axiosClient.post("/playlists", {
        name: newPlaylistName.trim(),
      });
      const created = data?.playlist || data;
      if (created) {
        setPlaylists((prev) => [created, ...prev]);
      }
      setNewPlaylistName("");
      setShowPlaylistModal(false);
      toast.success("Playlist created");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to create playlist");
    } finally {
      setPlaylistLoading(false);
    }
  };

  const handleAddProblemToPlaylist = async (playlistId) => {
    if (!selectedProblemForPlaylist) return;
    try {
      setAddingToPlaylist(true);
      await axiosClient.post(`/playlists/${playlistId}/problems`, {
        problemId: selectedProblemForPlaylist._id,
      });
      toast.success("Added problem to playlist");
      setShowAddToPlaylistModal(false);
      setSelectedProblemForPlaylist(null);
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to add problem to playlist",
      );
    } finally {
      setAddingToPlaylist(false);
    }
  };

  const maxWeeklyCount = useMemo(
    () => Math.max(1, ...progress.activity.weeklyActivity.map((d) => d.count)),
    [progress.activity.weeklyActivity],
  );

  const content = (
    <motion.div
      variants={staggerContainerVariant}
      initial="hidden"
      animate="visible"
      className="space-y-6"
    >
      {/* Problem of the Day */}
      {!embedded && (
        <motion.div variants={fadeUpVariant}>
          <Card>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[var(--cx-accent-coral)] shrink-0" />
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                    Problem of the Day
                  </span>
                </div>
                {potdLoading ? (
                  <div className="h-6 w-52 rounded-[8px] bg-[var(--cx-bg-surface)] animate-pulse" />
                ) : potdError ? (
                  <p className="text-xs text-[var(--cx-status-error)]">{potdError}</p>
                ) : potd ? (
                  <>
                    <h2 className="text-lg font-medium tracking-[-0.02em] text-[var(--cx-text-primary)] truncate">
                      {potd.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="default" size="sm" className="capitalize">
                        {potd.difficulty}
                      </Badge>
                      {(Array.isArray(potd.tags) ? potd.tags : [])
                        .slice(0, 3)
                        .map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)] text-[11px]"
                          >
                            {tag}
                          </span>
                        ))}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-[var(--cx-text-secondary)]">
                    No Problem of the Day assigned yet.
                  </p>
                )}
              </div>

              {potd && !potdLoading && !potdError && (
                <NavLink
                  to={`/problem/${potd._id}`}
                  className="h-9 px-4 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 self-start sm:self-auto"
                >
                  <span>Solve Now</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </NavLink>
              )}
            </div>
          </Card>
        </motion.div>
      )}

      {loadError && (
        <div
          role="alert"
          className="rounded-[15px] border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2 text-xs text-[var(--cx-status-error)]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Error loading problems: {loadError}</span>
          </div>
          <Button variant="outline" size="sm" onClick={fetchAllData}>
            Retry
          </Button>
        </div>
      )}

      {/* A. Overall Progress */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <Card>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
              Total DSA
            </span>
            <BookOpen className="w-4 h-4 text-[var(--cx-accent-sky)]" />
          </div>
          <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
            {progress.overall.total}
          </div>
          <p className="text-[11px] text-[var(--cx-text-muted)] mt-0.5">
            Problems available
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
              Solved
            </span>
            <CheckCircle2 className="w-4 h-4 text-[var(--cx-status-success)]" />
          </div>
          <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
            {progress.overall.solved}
          </div>
          <p className="text-[11px] text-[var(--cx-text-muted)] mt-0.5">
            {progress.overall.completionPct}% complete
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
              Attempted
            </span>
            <Clock className="w-4 h-4 text-[var(--cx-accent-amber)]" />
          </div>
          <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
            {progress.overall.attempted}
          </div>
          <p className="text-[11px] text-[var(--cx-text-muted)] mt-0.5">
            In progress
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
              Unsolved
            </span>
            <Circle className="w-4 h-4 text-[var(--cx-text-muted)]" />
          </div>
          <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
            {progress.overall.unsolved}
          </div>
          <p className="text-[11px] text-[var(--cx-text-muted)] mt-0.5">
            Remaining
          </p>
        </Card>

        <Card className="col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
              Accuracy
            </span>
            <TrendingUp className="w-4 h-4 text-[var(--cx-accent-lime)]" />
          </div>
          <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
            {progress.overall.accuracyPct !== null
              ? `${progress.overall.accuracyPct}%`
              : "—"}
          </div>
          <p className="text-[11px] text-[var(--cx-text-muted)] mt-0.5">
            {progress.overall.totalSubmissions > 0
              ? `${progress.overall.acceptedSubmissions}/${progress.overall.totalSubmissions} accepted`
              : "No submissions yet"}
          </p>
        </Card>
      </div>

      {/* B. Difficulty Analysis + D. Weekly Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6">
          <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4" />
            Difficulty Analysis
          </h2>
          <div className="space-y-4">
            {[
              { key: "easy", label: "Easy", barClass: "bg-[var(--cx-status-success)]" },
              { key: "medium", label: "Medium", barClass: "bg-[var(--cx-accent-amber)]" },
              { key: "hard", label: "Hard", barClass: "bg-[var(--cx-accent-coral)]" },
            ].map(({ key, label, barClass }) => {
              const stat = progress.difficultyBreakdown[key];
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--cx-text-primary)]">
                      {label}
                    </span>
                    <span className="text-[var(--cx-text-secondary)]">
                      {stat.solved} solved · {stat.remaining} remaining ({stat.pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[var(--cx-bg-surface)] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${stat.pct}%` }}
                      transition={{ duration: 0.45 }}
                      className={`h-full rounded-full ${barClass}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2">
              <Activity className="w-4 h-4" />
              Weekly Learning Activity
            </h2>
            <span className="text-xs text-[var(--cx-text-secondary)]">
              Streak: {progress.activity.streaks.currentStreak}d (Best{" "}
              {progress.activity.streaks.maxStreak}d)
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
            {progress.activity.weeklyActivity.map((day) => {
              const heightPct =
                day.count > 0
                  ? Math.max(18, Math.round((day.count / maxWeeklyCount) * 100))
                  : 8;
              return (
                <div
                  key={day.date}
                  className="flex flex-col items-center justify-end gap-1.5 h-full"
                  title={`${day.date}: ${day.count} submissions`}
                >
                  <span className="text-[10px] text-[var(--cx-text-muted)]">
                    {day.count > 0 ? day.count : ""}
                  </span>
                  <div
                    className={`w-full max-w-[28px] rounded-t-md transition-all ${
                      day.count > 0
                        ? "bg-[var(--cx-accent-lime)]"
                        : "bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)]"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[10px] text-[var(--cx-text-secondary)]">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* C. Topic-wise Learning Analysis */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--cx-text-primary)]">
              Topic-wise Learning Analysis
            </h2>
            <p className="text-xs text-[var(--cx-text-secondary)]">
              Click any topic to filter the Problem Explorer below.
            </p>
          </div>
          {filters.tag !== "all" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFilters((f) => ({ ...f, tag: "all" }))}
            >
              Clear Topic Filter ({filters.tag})
            </Button>
          )}
        </div>

        {progress.topics.length === 0 ? (
          <p className="text-xs text-[var(--cx-text-secondary)]">
            No topic metadata available yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {progress.topics.map((item) => {
              const active =
                filters.tag.toLowerCase() === item.topic.toLowerCase();
              return (
                <button
                  key={item.topic}
                  type="button"
                  onClick={() =>
                    setFilters((f) => ({
                      ...f,
                      tag: active ? "all" : item.topic,
                    }))
                  }
                  className={`text-left rounded-2xl border p-3.5 transition-colors cursor-pointer ${
                    active
                      ? "border-[var(--cx-border-strong)] bg-[var(--cx-bg-elevated)]"
                      : "border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-default)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-xs font-semibold text-[var(--cx-text-primary)] capitalize truncate">
                      {item.topic}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--cx-text-secondary)]">
                      {item.pct}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--cx-bg-canvas-muted)] overflow-hidden mb-2">
                    <div
                      className="h-full rounded-full bg-[var(--cx-accent-sky)]"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--cx-text-muted)]">
                    <span>
                      {item.solved}/{item.total} solved · {item.remaining} left
                    </span>
                    {item.lastActivityAt && (
                      <span>{formatShortDate(item.lastActivityAt)}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* D & E. Recent Activity + Remaining Learning Roadmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-[var(--cx-text-primary)]">
              Learning Activity
            </h2>
            <div className="flex items-center gap-1 rounded-full bg-[var(--cx-bg-surface)] p-1 border border-[var(--cx-border-subtle)]">
              {[
                { id: "solved", label: "Solved" },
                { id: "attempted", label: "Attempted" },
                { id: "history", label: "History" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActivityTab(t.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                    activityTab === t.id
                      ? "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)]"
                      : "text-[var(--cx-text-secondary)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const list =
              activityTab === "solved"
                ? progress.activity.recentSolved
                : activityTab === "attempted"
                  ? progress.activity.recentAttempted
                  : progress.activity.recentSubmissions;
            if (list.length === 0) {
              return (
                <p className="text-xs text-[var(--cx-text-secondary)] py-4">
                  No {activityTab} activity recorded yet.
                </p>
              );
            }
            return (
              <div className="divide-y divide-[var(--cx-border-subtle)]">
                {list.map((sub) => (
                  <div
                    key={sub._id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <NavLink
                        to={`/problem/${sub.problemId?._id || sub.problemId}`}
                        className="font-medium text-[var(--cx-text-primary)] hover:underline truncate block"
                      >
                        {sub.title}
                      </NavLink>
                      <span className="text-[11px] text-[var(--cx-text-muted)] capitalize">
                        {sub.difficulty} · {formatShortDate(sub.createdAt)}
                      </span>
                    </div>
                    <Badge
                      variant={sub.status === "Accepted" ? "lime" : "default"}
                      size="sm"
                    >
                      {sub.status}
                    </Badge>
                  </div>
                ))}
              </div>
            );
          })()}
        </Card>

        <Card className="lg:col-span-6">
          <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2 mb-4">
            <Target className="w-4 h-4 text-[var(--cx-accent-lime)]" />
            Remaining Learning Roadmap
          </h2>

          {progress.roadmap.recommendedTopic && (
            <div className="rounded-xl border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] p-3.5 mb-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--cx-text-primary)] capitalize">
                  Recommended Next Topic: {progress.roadmap.recommendedTopic.topic}
                </span>
                <Badge variant="amber" size="sm">
                  {progress.roadmap.recommendedTopic.remaining} remaining
                </Badge>
              </div>
              <p className="text-[11px] text-[var(--cx-text-secondary)] mt-1">
                {progress.roadmap.weakAreas.length > 0
                  ? `Focus on weak area (${progress.roadmap.weakAreas[0].topic}) based on recent attempts.`
                  : "Work through remaining unsolved problems in this topic."}
              </p>
            </div>
          )}

          {progress.roadmap.recommendedProblems.length === 0 ? (
            <p className="text-xs text-[var(--cx-text-secondary)]">
              You have completed all available DSA problems!
            </p>
          ) : (
            <div className="space-y-2">
              {progress.roadmap.recommendedProblems.map((prob) => (
                <NavLink
                  key={prob._id}
                  to={`/problem/${prob._id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] p-3 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--cx-text-primary)] truncate">
                      {prob.title}
                    </p>
                    <p className="text-[11px] text-[var(--cx-text-secondary)] capitalize">
                      {prob.difficulty}
                      {prob.isAttempting ? " · Attempted" : " · Unsolved"}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--cx-text-secondary)] shrink-0" />
                </NavLink>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Playlists Strip */}
      {user && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2">
              <Folder className="w-4 h-4" />
              Study Playlists
            </h2>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowPlaylistModal(true)}
            >
              <FolderPlus className="w-3.5 h-3.5 mr-1.5" />
              New Playlist
            </Button>
          </div>
          {playlists.length === 0 ? (
            <p className="text-xs text-[var(--cx-text-secondary)]">
              Create playlists to group problems by interview company or topic.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {playlists.map((playlist) => (
                <NavLink
                  key={playlist._id}
                  to={`/playlists/${playlist._id}`}
                  className="px-3 py-1.5 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] text-xs font-medium text-[var(--cx-text-primary)] inline-flex items-center gap-1.5 transition-colors"
                >
                  <Folder className="w-3.5 h-3.5 text-[var(--cx-text-secondary)]" />
                  <span>{playlist.name}</span>
                  <span className="text-[10px] text-[var(--cx-text-muted)]">
                    ({playlist.problems?.length || 0})
                  </span>
                </NavLink>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* F. Problem Explorer */}
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--cx-text-primary)]">
              Problem Explorer
            </h2>
            <p className="text-xs text-[var(--cx-text-secondary)]">
              Showing {filteredProblems.length} of {problems.length} problems
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--cx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, search: e.target.value }))
                }
                placeholder="Search problems or tags..."
                aria-label="Search problems"
                className="pl-8 pr-3 py-1.5 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
              />
            </div>

            <select
              value={filters.difficulty}
              onChange={(e) =>
                setFilters((f) => ({ ...f, difficulty: e.target.value }))
              }
              aria-label="Filter by difficulty"
              className="px-3 py-1.5 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none"
            >
              <option value="all">All Difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>

            <select
              value={filters.tag}
              onChange={(e) => setFilters((f) => ({ ...f, tag: e.target.value }))}
              aria-label="Filter by topic"
              className="px-3 py-1.5 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none"
            >
              <option value="all">All Topics</option>
              {availableTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>

            <select
              value={filters.status}
              onChange={(e) =>
                setFilters((f) => ({ ...f, status: e.target.value }))
              }
              aria-label="Filter by status"
              className="px-3 py-1.5 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none"
            >
              <option value="all">All Status</option>
              <option value="solved">Solved</option>
              <option value="attempted">Attempted</option>
              <option value="unsolved">Unsolved</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort problems"
              className="px-3 py-1.5 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none"
            >
              <option value="title">Sort: Title</option>
              <option value="difficulty">Sort: Difficulty</option>
            </select>

            <div className="flex items-center rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("card")}
                aria-label="Card view"
                className={`p-1.5 rounded-full cursor-pointer ${
                  viewMode === "card"
                    ? "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)]"
                    : "text-[var(--cx-text-secondary)]"
                }`}
              >
                <Grid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label="Table view"
                className={`p-1.5 rounded-full cursor-pointer ${
                  viewMode === "table"
                    ? "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)]"
                    : "text-[var(--cx-text-secondary)]"
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 rounded-2xl bg-[var(--cx-bg-surface)] animate-pulse"
              />
            ))}
          </div>
        ) : filteredProblems.length === 0 ? (
          <div className="rounded-2xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-8 text-center text-xs text-[var(--cx-text-secondary)]">
            No problems match the selected filters.
          </div>
        ) : viewMode === "card" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredProblems.map((problem) => (
              <div
                key={problem._id}
                className="rounded-2xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] p-4 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <NavLink
                      to={`/problem/${problem._id}`}
                      className="text-sm font-semibold text-[var(--cx-text-primary)] hover:underline"
                    >
                      {problem.title}
                    </NavLink>
                    {problem.isSolved ? (
                      <Badge variant="lime" size="sm">
                        Solved
                      </Badge>
                    ) : problem.isAttempting ? (
                      <Badge variant="amber" size="sm">
                        Attempted
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] capitalize font-medium text-[var(--cx-text-primary)]">
                      {problem.difficulty}
                    </span>
                    {(Array.isArray(problem.tags) ? problem.tags : [])
                      .slice(0, 3)
                      .map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full bg-[var(--cx-bg-elevated)] text-[var(--cx-text-secondary)]"
                        >
                          {tag}
                        </span>
                      ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--cx-border-subtle)]">
                  {user && playlists.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProblemForPlaylist(problem);
                        setShowAddToPlaylistModal(true);
                      }}
                      className="text-[11px] font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                      Add to Playlist
                    </button>
                  ) : (
                    <span />
                  )}

                  <NavLink
                    to={`/problem/${problem._id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--cx-text-primary)] hover:underline"
                  >
                    <Play className="w-3 h-3" />
                    {problem.isSolved ? "Review" : "Solve"}
                  </NavLink>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)]">
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Problem</th>
                  <th className="py-2.5 px-3 font-medium">Difficulty</th>
                  <th className="py-2.5 px-3 font-medium">Topics</th>
                  <th className="py-2.5 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cx-border-subtle)]">
                {filteredProblems.map((problem) => (
                  <tr
                    key={problem._id}
                    className="hover:bg-[var(--cx-bg-surface)] transition-colors"
                  >
                    <td className="py-2.5 px-3">
                      {problem.isSolved ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--cx-status-success)]" />
                      ) : problem.isAttempting ? (
                        <Clock className="w-4 h-4 text-[var(--cx-accent-amber)]" />
                      ) : (
                        <Circle className="w-4 h-4 text-[var(--cx-text-muted)]" />
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[var(--cx-text-primary)]">
                      <NavLink
                        to={`/problem/${problem._id}`}
                        className="hover:underline"
                      >
                        {problem.title}
                      </NavLink>
                    </td>
                    <td className="py-2.5 px-3 capitalize text-[var(--cx-text-secondary)]">
                      {problem.difficulty}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--cx-text-secondary)]">
                      {(Array.isArray(problem.tags) ? problem.tags : [])
                        .slice(0, 3)
                        .join(", ") || "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <NavLink
                        to={`/problem/${problem._id}`}
                        className="font-semibold text-[var(--cx-text-primary)] hover:underline"
                      >
                        Solve
                      </NavLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create Playlist Modal */}
      <Modal
        isOpen={showPlaylistModal}
        onClose={() => setShowPlaylistModal(false)}
        title="Create Study Playlist"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreatePlaylist} className="space-y-4">
          <input
            type="text"
            value={newPlaylistName}
            onChange={(e) => setNewPlaylistName(e.target.value)}
            placeholder="e.g. Blind 75, Graph Mastery"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
            required
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowPlaylistModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={playlistLoading}
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              {playlistLoading ? "Creating..." : "Create"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add to Playlist Modal */}
      <Modal
        isOpen={showAddToPlaylistModal}
        onClose={() => setShowAddToPlaylistModal(false)}
        title="Add Problem to Playlist"
        subtitle={selectedProblemForPlaylist?.title}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-2">
          {playlists.map((pl) => (
            <button
              key={pl._id}
              type="button"
              disabled={addingToPlaylist}
              onClick={() => handleAddProblemToPlaylist(pl._id)}
              className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] text-xs font-medium text-[var(--cx-text-primary)] flex items-center justify-between cursor-pointer"
            >
              <span>{pl.name}</span>
              <Plus className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      </Modal>
    </motion.div>
  );

  if (embedded) {
    return content;
  }

  const renderShell = (openMobileSidebar = null) => (
    <AppShell
      eyebrow="Learning Analytics"
      title="DSA Progress"
      subtitle="Track your problem-solving mastery, topic coverage, accuracy, and explore practice problems"
      maxWidthClass="max-w-6xl"
      hideSidebar={layoutMode === "arena"}
      onOpenMobileSidebar={openMobileSidebar}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate("/interview")}
        >
          <Sparkles className="w-3.5 h-3.5 mr-1.5" />
          Interview Prep
        </Button>
      }
    >
      {content}
    </AppShell>
  );

  if (layoutMode === "arena") {
    return (
      <ArenaLayout>
        {({ openMobileSidebar }) => renderShell(openMobileSidebar)}
      </ArenaLayout>
    );
  }

  return renderShell();
};

export default Problem;
