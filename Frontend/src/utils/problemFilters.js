export const normalizeProblemList = (raw) => {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.problems)) return raw.problems;
  if (Array.isArray(raw?.data)) return raw.data;
  return [];
};

export const getProblemTags = (problem) => {
  if (!problem) return [];
  if (Array.isArray(problem.tags)) return problem.tags.filter(Boolean);
  if (typeof problem.tags === "string" && problem.tags.trim()) {
    return [problem.tags.trim()];
  }
  return [];
};

export const extractTagCounts = (problems = []) => {
  const counts = new Map();
  if (!Array.isArray(problems)) return [];
  problems.forEach((problem) => {
    getProblemTags(problem).forEach((tag) => {
      const key = String(tag).trim();
      if (key) {
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });
  });
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
};

export const isProblemSolved = (problemId, solvedProblems = []) => {
  if (!problemId || !Array.isArray(solvedProblems)) return false;
  return solvedProblems.some(
    (sp) => String(sp?._id || sp) === String(problemId),
  );
};

export const computeProblemStats = (problems = [], solvedProblems = []) => {
  const list = Array.isArray(problems) ? problems : [];
  let solved = 0;
  let easy = 0;
  let medium = 0;
  let hard = 0;

  list.forEach((p) => {
    if (isProblemSolved(p?._id, solvedProblems)) {
      solved++;
    }
    const diff = String(p?.difficulty || "").toLowerCase();
    if (diff === "easy") easy++;
    else if (diff === "medium") medium++;
    else if (diff === "hard") hard++;
  });

  return {
    total: list.length,
    solved,
    easy,
    medium,
    hard,
  };
};

const DIFFICULTY_RANK = { easy: 1, medium: 2, hard: 3 };

export const filterAndSortProblems = (
  problems = [],
  solvedProblems = [],
  filters = {},
  sortBy = "default",
) => {
  const list = Array.isArray(problems) ? problems : [];
  const search = String(filters.search || "")
    .trim()
    .toLowerCase();
  const difficulty = String(filters.difficulty || "all").toLowerCase();
  const tag = String(filters.tag || "all").toLowerCase();
  const status = String(filters.status || "all").toLowerCase();

  const filtered = list.filter((problem) => {
    if (!problem) return false;
    const title = String(problem.title || "").toLowerCase();
    const tags = getProblemTags(problem).map((t) => t.toLowerCase());

    if (
      search &&
      !title.includes(search) &&
      !tags.some((t) => t.includes(search))
    ) {
      return false;
    }
    if (
      difficulty !== "all" &&
      String(problem.difficulty || "").toLowerCase() !== difficulty
    ) {
      return false;
    }
    if (tag !== "all" && !tags.includes(tag)) {
      return false;
    }
    if (status === "solved" && !isProblemSolved(problem._id, solvedProblems)) {
      return false;
    }
    if (status === "unsolved" && isProblemSolved(problem._id, solvedProblems)) {
      return false;
    }
    return true;
  });

  if (sortBy === "title") {
    return [...filtered].sort((a, b) =>
      String(a?.title || "").localeCompare(String(b?.title || "")),
    );
  }
  if (sortBy === "difficulty") {
    return [...filtered].sort(
      (a, b) =>
        (DIFFICULTY_RANK[String(a?.difficulty || "").toLowerCase()] || 99) -
        (DIFFICULTY_RANK[String(b?.difficulty || "").toLowerCase()] || 99),
    );
  }
  return filtered;
};
