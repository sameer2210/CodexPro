const DIFFICULTIES = ["easy", "medium", "hard"];

const normalizeTag = (tag) => String(tag || "").trim();

export const computeDsaProgress = ({
  problems = [],
  submissions = [],
  streaks = { currentStreak: 0, maxStreak: 0 },
  heatmap = [],
} = {}) => {
  const safeProblems = Array.isArray(problems) ? problems : [];
  const safeSubmissions = Array.isArray(submissions) ? submissions : [];
  const safeHeatmap = Array.isArray(heatmap) ? heatmap : [];

  const total = safeProblems.length;
  const solved = safeProblems.filter((p) => p.isSolved).length;
  const attempted = safeProblems.filter((p) => !p.isSolved && p.isAttempting).length;
  const unsolved = Math.max(0, total - solved);
  const completionPct = total > 0 ? Math.round((solved / total) * 100) : 0;

  const totalSubmissions = safeSubmissions.length;
  const acceptedSubmissions = safeSubmissions.filter(
    (s) => s.status === "Accepted",
  ).length;
  const accuracyPct =
    totalSubmissions > 0
      ? Math.round((acceptedSubmissions / totalSubmissions) * 100)
      : null;

  // Difficulty analysis
  const difficultyBreakdown = {};
  for (const diff of DIFFICULTIES) {
    const group = safeProblems.filter(
      (p) => String(p.difficulty || "").toLowerCase() === diff,
    );
    const diffTotal = group.length;
    const diffSolved = group.filter((p) => p.isSolved).length;
    const diffAttempted = group.filter(
      (p) => !p.isSolved && p.isAttempting,
    ).length;
    difficultyBreakdown[diff] = {
      difficulty: diff,
      total: diffTotal,
      solved: diffSolved,
      attempted: diffAttempted,
      remaining: Math.max(0, diffTotal - diffSolved),
      pct: diffTotal > 0 ? Math.round((diffSolved / diffTotal) * 100) : 0,
    };
  }

  // Submission stats per problem & topic for lastActivityAt and failedAttempts
  const problemSubmissionMap = new Map();
  for (const sub of safeSubmissions) {
    const pid = String(sub.problemId?._id || sub.problemId || "");
    if (!pid) continue;
    const prev = problemSubmissionMap.get(pid) || {
      lastAt: null,
      failedCount: 0,
      acceptedCount: 0,
    };
    const ts = sub.createdAt ? new Date(sub.createdAt).getTime() : 0;
    if (ts && (!prev.lastAt || ts > prev.lastAt)) {
      prev.lastAt = ts;
    }
    if (sub.status === "Accepted") prev.acceptedCount += 1;
    else prev.failedCount += 1;
    problemSubmissionMap.set(pid, prev);
  }

  // Topic-wise analysis from actual problem database tags
  const topicMap = new Map();
  for (const problem of safeProblems) {
    const tags = Array.isArray(problem.tags)
      ? problem.tags.map(normalizeTag).filter(Boolean)
      : [];
    const pid = String(problem._id || "");
    const subMeta = problemSubmissionMap.get(pid);

    for (const tag of tags) {
      const key = tag.toLowerCase();
      const entry = topicMap.get(key) || {
        topic: tag,
        total: 0,
        solved: 0,
        attempted: 0,
        remaining: 0,
        pct: 0,
        lastActivityAt: null,
        failedAttempts: 0,
      };
      entry.total += 1;
      if (problem.isSolved) entry.solved += 1;
      else if (problem.isAttempting) entry.attempted += 1;

      if (subMeta) {
        entry.failedAttempts += subMeta.failedCount;
        if (
          subMeta.lastAt &&
          (!entry.lastActivityAt || subMeta.lastAt > entry.lastActivityAt)
        ) {
          entry.lastActivityAt = subMeta.lastAt;
        }
      }
      topicMap.set(key, entry);
    }
  }

  const topics = Array.from(topicMap.values())
    .map((entry) => ({
      ...entry,
      remaining: Math.max(0, entry.total - entry.solved),
      pct: entry.total > 0 ? Math.round((entry.solved / entry.total) * 100) : 0,
    }))
    .sort((a, b) => b.total - a.total || a.topic.localeCompare(b.topic));

  // Recent solved & attempted from actual submissions
  const recentSolved = [];
  const seenSolved = new Set();
  const recentAttempted = [];
  const seenAttempted = new Set();
  const solvedProblemIdSet = new Set(
    safeProblems.filter((p) => p.isSolved).map((p) => String(p._id)),
  );

  for (const sub of safeSubmissions) {
    const pid = String(sub.problemId?._id || sub.problemId || "");
    if (!pid) continue;
    if (sub.status === "Accepted") {
      if (!seenSolved.has(pid) && recentSolved.length < 6) {
        seenSolved.add(pid);
        recentSolved.push(sub);
      }
    } else if (!solvedProblemIdSet.has(pid)) {
      if (!seenAttempted.has(pid) && recentAttempted.length < 6) {
        seenAttempted.add(pid);
        recentAttempted.push(sub);
      }
    }
  }

  // Last 7 days activity from heatmap (fallback to submissions)
  const heatmapByDate = new Map();
  for (const item of safeHeatmap) {
    if (item?.date) {
      heatmapByDate.set(item.date, Number(item.count) || 0);
    }
  }
  if (heatmapByDate.size === 0 && safeSubmissions.length > 0) {
    for (const sub of safeSubmissions) {
      if (!sub.createdAt) continue;
      const d = new Date(sub.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = d.toISOString().slice(0, 10);
      heatmapByDate.set(key, (heatmapByDate.get(key) || 0) + 1);
    }
  }

  const weeklyActivity = [];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(now);
    day.setDate(now.getDate() - offset);
    const iso = day.toISOString().slice(0, 10);
    const label = day.toLocaleDateString(undefined, { weekday: "short" });
    weeklyActivity.push({
      date: iso,
      label,
      count: heatmapByDate.get(iso) || 0,
    });
  }

  // Roadmap & recommendations
  const incompleteTopics = topics.filter((t) => t.remaining > 0);
  const weakAreas = incompleteTopics
    .filter((t) => t.failedAttempts > 0 && t.pct < 60)
    .sort((a, b) => b.failedAttempts - a.failedAttempts || a.pct - b.pct);

  const recommendedTopic =
    weakAreas[0] ||
    incompleteTopics.find((t) => t.attempted > 0 || t.solved > 0) ||
    incompleteTopics[0] ||
    null;

  const difficultyWeight = { easy: 1, medium: 2, hard: 3 };
  const recommendedProblems = safeProblems
    .filter((p) => !p.isSolved)
    .sort((a, b) => {
      if (a.isAttempting !== b.isAttempting) return a.isAttempting ? -1 : 1;
      const wa = difficultyWeight[String(a.difficulty || "").toLowerCase()] || 4;
      const wb = difficultyWeight[String(b.difficulty || "").toLowerCase()] || 4;
      return wa - wb;
    })
    .slice(0, 4);

  return {
    overall: {
      total,
      solved,
      attempted,
      unsolved,
      completionPct,
      totalSubmissions,
      acceptedSubmissions,
      accuracyPct,
    },
    difficultyBreakdown,
    topics,
    activity: {
      recentSolved,
      recentAttempted,
      recentSubmissions: safeSubmissions.slice(0, 10),
      weeklyActivity,
      streaks: {
        currentStreak: streaks?.currentStreak || 0,
        maxStreak: streaks?.maxStreak || 0,
      },
    },
    roadmap: {
      completedTopics: topics.filter((t) => t.total > 0 && t.remaining === 0),
      incompleteTopics,
      weakAreas,
      recommendedTopic,
      recommendedProblems,
    },
  };
};

export default computeDsaProgress;
