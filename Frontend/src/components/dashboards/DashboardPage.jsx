import { useEffect, useState, useCallback, useRef } from "react";
import {
  fetchUserProfile,
  fetchProblemsSolved,
  fetchAllProblems,
  fetchUserStreaks,
  fetchUserBadges,
  fetchUserRank,
  fetchAllUserSubmissions,
  fetchHeatmapData,
} from "../../utils/apis/dashboardApi";
import { getAcademyToken } from "../../api/authTokens";
import AppShell from "../layout/AppShell";
import Button from "../ui/Button";
import Card from "../ui/Card";
import EmptyState from "../ui/EmptyState";
import SidebarProfileCard from "../common/SidebarProfileCard";
import StatsOverview from "../project/StatsOverview";
import HeatmapCalendar from "../common/HeatmapCalendar";
import SubmissionsTabs from "../project/SubmissionsTabs";
import ProblemCard from "../contest/ProblemCard";
import LoadingSpinner from "../ui/LoadingSpinner";
import { getSocket } from "../../utils/socket";
import { useAuth } from "../../context/AuthContext";
import { Link } from "react-router-dom";

const settledValue = (result, fallback) =>
  result.status === "fulfilled" ? result.value : fallback;

const buildProblemStats = (allProblems, solvedProblems) => {
  const list = Array.isArray(allProblems) ? allProblems : [];
  const solved = Array.isArray(solvedProblems) ? solvedProblems : [];
  const countByDifficulty = (items, difficulty) =>
    items.filter(
      (p) => (p.difficulty || "").toLowerCase() === difficulty.toLowerCase(),
    ).length;

  return {
    totalProblems: list.length,
    solvedCount: solved.length,
    unsolvedCount: Math.max(list.length - solved.length, 0),
    easy: countByDifficulty(solved, "easy"),
    medium: countByDifficulty(solved, "medium"),
    hard: countByDifficulty(solved, "hard"),
    attempting: 0,
    problems: list,
  };
};

const DashboardPage = () => {
  const { user: academyUser } = useAuth();
  const [profileUser, setProfileUser] = useState(null);
  const [dashboardData, setDashboardData] = useState({
    problemsSolved: [],
    allProblems: null,
    streaks: { currentStreak: 0, maxStreak: 0 },
    badges: [],
    rank: null,
    fullSubmissions: [],
    activity: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [partialErrors, setPartialErrors] = useState([]);
  const [requiresAcademyAuth, setRequiresAcademyAuth] = useState(false);
  const isFetchingRef = useRef(false);

  const fetchDashboardData = useCallback(async () => {
    if (!getAcademyToken()) {
      setRequiresAcademyAuth(true);
      setLoading(false);
      return;
    }
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setRequiresAcademyAuth(false);
    setLoading(true);
    setError(null);
    setPartialErrors([]);

    try {
      const results = await Promise.allSettled([
        fetchUserProfile(),
        fetchProblemsSolved(),
        fetchAllProblems(),
        fetchUserStreaks(),
        fetchUserBadges(),
        fetchUserRank(),
        fetchAllUserSubmissions(),
        fetchHeatmapData(),
      ]);

      const labels = [
        "profile",
        "solved",
        "problems",
        "streaks",
        "badges",
        "rank",
        "submissions",
        "heatmap",
      ];
      const failures = results
        .map((r, i) =>
          r.status === "rejected"
            ? `${labels[i]}: ${r.reason?.response?.data?.message || r.reason?.message || "failed"}`
            : null,
        )
        .filter(Boolean);

      // Hard fail only if every request failed
      if (failures.length === results.length) {
        setError(failures.join("; ") || "Failed to fetch dashboard data");
        setLoading(false);
        return;
      }

      if (failures.length) setPartialErrors(failures);

      const profile = settledValue(results[0], null);
      const solvedPayload = settledValue(results[1], { problems: [] });
      const allProblems = settledValue(results[2], []);
      const streaks = settledValue(results[3], {
        currentStreak: 0,
        maxStreak: 0,
      });
      const badgesPayload = settledValue(results[4], { badges: [] });
      const rank = settledValue(results[5], null);
      const submissions = settledValue(results[6], []);
      const heatmap = settledValue(results[7], {});

      const solvedProblems = Array.isArray(solvedPayload)
        ? solvedPayload
        : solvedPayload?.problems || [];
      const badges = Array.isArray(badgesPayload)
        ? badgesPayload
        : badgesPayload?.badges || [];
      const activity = Array.isArray(heatmap)
        ? heatmap
        : heatmap?.submissions || [];

      setProfileUser(profile);
      setDashboardData({
        problemsSolved: solvedProblems,
        allProblems: buildProblemStats(allProblems, solvedProblems),
        streaks: {
          currentStreak:
            streaks?.currentStreak ?? profile?.streak ?? 0,
          maxStreak: streaks?.maxStreak ?? 0,
        },
        badges,
        rank,
        fullSubmissions: Array.isArray(submissions) ? submissions : [],
        activity: Array.isArray(activity) ? activity : [],
      });
      setLoading(false);
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const handleUserStatsUpdate = () => {
      fetchDashboardData();
    };
    socket.on("userStatsUpdate", handleUserStatsUpdate);
    return () => {
      socket.off("userStatsUpdate", handleUserStatsUpdate);
    };
  }, [fetchDashboardData]);

  const displayUser = profileUser || academyUser;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)]">
        <LoadingSpinner size="xl" />
      </div>
    );
  }

  if (requiresAcademyAuth) {
    return (
      <AppShell eyebrow="Statistics" title="Academy Stats">
        <div className="min-h-[60vh] flex items-center justify-center p-4">
          <Card className="max-w-md w-full text-center p-8 space-y-4">
            <h2 className="text-xl font-semibold tracking-tight">
              Academy Account Required
            </h2>
            <p className="text-xs sm:text-sm text-[var(--cx-text-secondary)]">
              You are currently signed in with a Team Collaboration session.
              Sign in with your individual Academy account to view personal
              problem-solving stats, streaks, and submissions.
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
              <Link
                to="/login"
                className="px-5 py-2 rounded-full bg-[var(--cx-accent-lime)] text-black font-medium text-xs"
              >
                Sign In
              </Link>
              <Link
                to="/dashboard"
                className="px-5 py-2 rounded-full border border-[var(--cx-border-default)] text-[var(--cx-text-primary)] font-medium text-xs"
              >
                Back to Workspace
              </Link>
            </div>
          </Card>
        </div>
      </AppShell>
    );
  }

  if (error) return <ErrorDisplay message={error} onRetry={fetchDashboardData} />;

  return (
    <AppShell
      eyebrow="Statistics"
      title="Progress & Activity"
      subtitle="Track your solved problems, streaks, badges, and submission history."
    >
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {partialErrors.length > 0 && (
          <div className="lg:col-span-4 rounded-[12px] border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-[var(--cx-status-warning)] flex flex-wrap items-center justify-between gap-3">
            <span>Some widgets could not load: {partialErrors.join(" · ")}</span>
            <button
              type="button"
              onClick={fetchDashboardData}
              className="px-3 py-1 rounded-full bg-amber-500/20 font-medium cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        <div className="lg:col-span-1 space-y-6">
          <SidebarProfileCard
            user={displayUser}
            stats={dashboardData.allProblems}
            rank={dashboardData.rank?.rank}
          />
        </div>

        <div className="lg:col-span-3 space-y-6">
          <StatsOverview
            stats={dashboardData.allProblems}
            streaks={dashboardData.streaks}
            badges={dashboardData.badges}
            rank={dashboardData.rank}
            loading={false}
            user={displayUser}
          />

          <HeatmapCalendar activity={dashboardData.activity} />

          <Card>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold tracking-tight">
                Recent Problems
              </h2>
              <Link
                to="/problems"
                className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4"
              >
                View all →
              </Link>
            </div>

            <div className="space-y-3">
              {dashboardData.allProblems?.problems?.length > 0 ? (
                dashboardData.allProblems.problems
                  .slice(0, 5)
                  .map((problem) => (
                    <div
                      key={problem._id}
                      className="p-3.5 rounded-[12px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)]"
                    >
                      <ProblemCard problem={problem} compact />
                    </div>
                  ))
              ) : (
                <EmptyState
                  title="No problems available yet"
                  description="Explore the problem catalog to start building your streak."
                  action={
                    <Link to="/problems">
                      <Button size="sm">Browse Problems</Button>
                    </Link>
                  }
                />
              )}
            </div>
          </Card>

          <SubmissionsTabs
            submissions={dashboardData.fullSubmissions}
            loading={false}
          />
        </div>
      </div>
    </AppShell>
  );
};

const ErrorDisplay = ({ message, onRetry }) => (
  <div className="min-h-screen flex items-center justify-center bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] p-4">
    <Card className="max-w-md w-full text-center p-8 space-y-4">
      <h3 className="text-xl font-semibold text-[var(--cx-status-error)]">
        Oops! Something went wrong
      </h3>
      <p className="text-xs sm:text-sm text-[var(--cx-text-secondary)]">{message}</p>
      <div>
        <Button size="sm" onClick={onRetry}>
          Try Again
        </Button>
      </div>
    </Card>
  </div>
);

export default DashboardPage;
