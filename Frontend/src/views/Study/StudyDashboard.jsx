import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Code2,
  Layers,
  Pin,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import StudyLayout from "../../components/study/layout/StudyLayout";
import DSAProgressCard from "../../components/study/dashboard/DSAProgressCard";
import {
  StudyCard,
  StudyErrorState,
} from "../../components/study/shared/StudyPrimitives";
import useProblemsCatalog from "../../hooks/useProblemsCatalog";
import { isProblemSolved } from "../../utils/problemFilters";
import api, { getTeamToken } from "../../api/config";
import studyApi from "../../services/studyApi";
import { useAppSelector } from "../../store/hooks";
import { notify } from "../../lib/notify";

const StudyDashboard = () => {
  const navigate = useNavigate();
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const authUser = useAppSelector((state) => state.auth.user);
  const hasTeamSession = Boolean(getTeamToken() || reduxIsAuth);

  const { allProblems, solvedProblems, stats, loading: catalogLoading } =
    useProblemsCatalog();

  const [categories, setCategories] = useState([]);
  const [dailyTask, setDailyTask] = useState(null);
  const [potd, setPotd] = useState(null);
  const [teamData, setTeamData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState(null);
  const [assignmentTitle, setAssignmentTitle] = useState("");

  const displayName = useMemo(() => {
    try {
      const academy = JSON.parse(localStorage.getItem("academy_user") || "null");
      if (academy?.firstName) return academy.firstName;
    } catch {
      /* ignore */
    }
    return authUser?.username || authUser?.name || "Learner";
  }, [authUser]);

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

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    const mode = hasTeamSession ? "team" : "individual";
    try {
      const [catRes, taskRes, potdRes, teamRes] = await Promise.allSettled([
        studyApi.getCategories(),
        studyApi.getTodayTasks(mode),
        api.get("/arena/daily"),
        hasTeamSession ? studyApi.getTeamAssignments() : Promise.resolve(null),
      ]);

      if (catRes.status === "fulfilled") {
        setCategories(catRes.value?.categories || []);
      } else {
        throw catRes.reason;
      }

      if (taskRes.status === "fulfilled") {
        setDailyTask(taskRes.value?.dailyTask || null);
      }
      if (potdRes.status === "fulfilled") {
        setPotd(potdRes.value?.data || null);
      }
      if (teamRes.status === "fulfilled" && teamRes.value) {
        setTeamData(teamRes.value);
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load Study workspace");
    } finally {
      setLoading(false);
    }
  }, [hasTeamSession]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleToggleTask = async (task) => {
    const mode = hasTeamSession ? "team" : "individual";
    try {
      const res = await studyApi.toggleTodayTask(task.taskId, {
        completed: !task.completed,
        mode,
      });
      setDailyTask(res.dailyTask);
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to update task", "error");
    }
  };

  const handleRegenerateTasks = async () => {
    setRegenerating(true);
    const mode = hasTeamSession ? "team" : "individual";
    try {
      const res = await studyApi.regenerateTodayTasks(mode);
      setDailyTask(res.dailyTask);
      notify("Today tasks refreshed", "success");
    } catch (err) {
      notify(
        err?.response?.data?.message || "Failed to regenerate tasks",
        "error",
      );
    } finally {
      setRegenerating(false);
    }
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    if (!assignmentTitle.trim()) return;
    try {
      await studyApi.createTeamAssignment({
        title: assignmentTitle.trim(),
        scope: "team",
      });
      setAssignmentTitle("");
      const updated = await studyApi.getTeamAssignments();
      setTeamData(updated);
      notify("Team study assignment created", "success");
    } catch (err) {
      notify(
        err?.response?.data?.message || "Failed to create assignment",
        "error",
      );
    }
  };

  return (
    <StudyLayout>
      <div className="max-w-[1400px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {error && <StudyErrorState message={error} onRetry={loadDashboard} />}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Main Column (68%) */}
          <div className="lg:col-span-8 space-y-6 min-w-0">
            {/* A. Greeting Header */}
            <div className="space-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-[var(--cx-text-primary)]">
                Welcome back, {displayName}
              </h1>
              <p className="text-xs text-[var(--cx-text-secondary)]">
                One focused push today builds lasting mastery.
              </p>
            </div>

            {/* B. Hero Banner */}
            <StudyCard className="p-6 bg-gradient-to-r from-[var(--cx-bg-elevated)] via-[#18181c] to-[var(--cx-bg-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#2563EB]/15 text-[#60A5FA] text-[11px] font-medium">
                  <Sparkles className="w-3 h-3" />
                  <span>Structured Study Hub</span>
                </div>
                <h2 className="text-lg font-bold text-[var(--cx-text-primary)]">
                  Your Engineering Roadmap & Practice
                </h2>
                <p className="text-xs text-[var(--cx-text-secondary)] max-w-lg">
                  Continue DSA problems, step through visual algorithms, or
                  master System Design case studies.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/study/prep-hub")}
                className="px-4 py-2 rounded-lg bg-[var(--cx-text-primary)] text-[var(--cx-bg-canvas)] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white cursor-pointer flex-shrink-0"
              >
                <span>Open Prephub</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </StudyCard>

            {/* C. Pinned Subjects */}
            <section className="space-y-3" aria-label="Pinned Subjects">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2">
                  <Pin className="w-3.5 h-3.5 text-[var(--cx-text-muted)]" />
                  <span>Pinned Subjects</span>
                </h2>
                <button
                  type="button"
                  onClick={() => navigate("/study/prep-hub")}
                  className="px-2.5 py-1 rounded-lg bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] cursor-pointer"
                >
                  Explore All
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => navigate("/study/dsa")}
                  className="p-4 rounded-xl bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-default)] flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-lg bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] flex items-center justify-center text-[#2563EB] flex-shrink-0">
                    <Code2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--cx-text-primary)] truncate">
                      DSA Practice Set
                    </div>
                    <div className="text-xs text-[var(--cx-text-muted)]">
                      {stats.solved} / {stats.total} solved
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigate("/study/system-design")}
                  className="p-4 rounded-xl bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-default)] flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-lg bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] flex items-center justify-center text-[#22C55E] flex-shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[var(--cx-text-primary)] truncate">
                      System Design
                    </div>
                    <div className="text-xs text-[var(--cx-text-muted)]">
                      {(categories.find((c) => c.key === "system-design")?.topics || []).length}{" "}
                      core modules
                    </div>
                  </div>
                </button>
              </div>
            </section>

            {/* D. AI-Powered Today Tasks */}
            <StudyCard className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#EAB308]" />
                    <span>Today&apos;s Learning Tasks</span>
                  </h2>
                  <p className="text-[11px] text-[var(--cx-text-muted)]">
                    {dailyTask?.source === "ai_generated"
                      ? "Personalized by AI from your progress"
                      : "Deterministic daily plan from your unsolved topics"}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={regenerating}
                  onClick={handleRegenerateTasks}
                  className="px-2.5 py-1 rounded-lg bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${regenerating ? "animate-spin" : ""}`}
                  />
                  <span>Regenerate</span>
                </button>
              </div>

              {loading ? (
                <div className="h-24 rounded-lg bg-[var(--cx-bg-nav-active)] animate-pulse" />
              ) : (dailyTask?.tasks || []).length === 0 ? (
                <p className="text-xs text-[var(--cx-text-muted)]">
                  No tasks generated for today yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {dailyTask.tasks.map((task) => (
                    <div
                      key={task.taskId}
                      className="p-3 rounded-lg bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleTask(task)}
                        aria-label={`Toggle ${task.title}`}
                        className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                      >
                        {task.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#22C55E] flex-shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-[var(--cx-text-muted)] flex-shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-medium truncate ${
                              task.completed
                                ? "line-through text-[var(--cx-text-muted)]"
                                : "text-[var(--cx-text-primary)]"
                            }`}
                          >
                            {task.title}
                          </div>
                          {task.description && (
                            <div className="text-[11px] text-[var(--cx-text-muted)] truncate">
                              {task.description}
                            </div>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate(task.targetRoute || "/study/dsa")}
                        className="px-2.5 py-1 rounded-md bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] text-[11px] text-[var(--cx-text-primary)] flex-shrink-0 cursor-pointer"
                      >
                        Start →
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </StudyCard>

            {/* E. Planly Promotion */}
            <StudyCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <span className="inline-block px-2 py-0.5 rounded bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--cx-text-secondary)]">
                  Planly · Personal Planner
                </span>
                <h2 className="text-base font-semibold text-[var(--cx-text-primary)]">
                  Know what to study every day and adjust as you go
                </h2>
                <p className="text-xs text-[var(--cx-text-muted)]">
                  Create multi-day schedules across DSA, System Design, and
                  Visualization.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/study/planly")}
                className="px-4 py-2 rounded-lg bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-default)] hover:bg-[var(--cx-border-subtle)] text-xs font-medium text-[var(--cx-text-primary)] inline-flex items-center gap-1.5 cursor-pointer flex-shrink-0"
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Build my plan →</span>
              </button>
            </StudyCard>

            {/* F. Team Assignments (Preserved in Team mode) */}
            {hasTeamSession && teamData && (
              <StudyCard className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                    Team Study Assignments ({teamData.teamName || "Team"})
                  </h3>
                  <span className="text-xs text-[var(--cx-text-muted)]">
                    {(teamData.assignments || []).length} assigned
                  </span>
                </div>

                {teamData.isAdmin && (
                  <form onSubmit={handleCreateAssignment} className="flex gap-2">
                    <input
                      value={assignmentTitle}
                      onChange={(e) => setAssignmentTitle(e.target.value)}
                      placeholder="Assign topic or problem to team..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-primary)]"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-medium cursor-pointer"
                    >
                      Assign
                    </button>
                  </form>
                )}

                <div className="space-y-1.5 text-xs">
                  {(teamData.assignments || []).map((a) => (
                    <div
                      key={a._id}
                      className="px-3 py-2 rounded-lg bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] flex items-center justify-between"
                    >
                      <span className="text-[var(--cx-text-primary)]">{a.title}</span>
                      <span className="text-[var(--cx-text-muted)] capitalize">
                        {a.myStatus || "pending"}
                      </span>
                    </div>
                  ))}
                  {(teamData.assignments || []).length === 0 && (
                    <p className="text-[var(--cx-text-muted)]">
                      No team assignments created yet.
                    </p>
                  )}
                </div>
              </StudyCard>
            )}
          </div>

          {/* Right Rail (32%) */}
          <div className="lg:col-span-4 space-y-4">
            <DSAProgressCard
              stats={stats}
              solvedByDifficulty={solvedByDifficulty}
              loading={catalogLoading}
            />

            <StudyCard className="p-5 space-y-3">
              <span className="inline-block px-2 py-0.5 rounded bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] text-[10px] text-[var(--cx-text-secondary)]">
                One-stop platform
              </span>
              <h3 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                Too many tabs open?
              </h3>
              <p className="text-xs text-[var(--cx-text-muted)]">
                Unlock AI Doubt Assistant, Study Planner, and full problem
                workflows in one place.
              </p>
              <button
                type="button"
                onClick={() => navigate("/premium")}
                className="w-full py-2 rounded-lg bg-[#EAB308]/12 border border-[#EAB308]/35 text-[#EAB308] text-xs font-semibold hover:bg-[#EAB308]/20 cursor-pointer"
              >
                Upgrade to Plus
              </button>
            </StudyCard>

            <StudyCard className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                  Problem Of The Day
                </h3>
                <span className="text-[11px] text-[var(--cx-text-muted)]">
                  {potd?.dateKey || "IST"}
                </span>
              </div>
              {potd?.problem ? (
                <div className="space-y-3">
                  <div className="text-xs font-medium text-[var(--cx-text-primary)]">
                    {potd.problem.title}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[var(--cx-text-muted)]">
                      {potd.userStatus?.solved ? "Solved today" : "Unsolved"}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate(`/study/dsa/${potd.problem._id}`)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-default)] text-xs font-medium text-[var(--cx-text-primary)] cursor-pointer"
                    >
                      Solve Problem
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--cx-text-muted)]">
                  No Problem of the Day available right now.
                </p>
              )}
            </StudyCard>
          </div>
        </div>
      </div>
    </StudyLayout>
  );
};

export default StudyDashboard;
