const PUBLIC_PROBLEM_FIELDS = [
  "_id",
  "title",
  "description",
  "difficulty",
  "tags",
  "hints",
  "constraints",
  "companies",
  "visibleTestCases",
  "startCode",
  "secureUrl",
  "thumbnailUrl",
  "duration",
  "createdAt",
  "updatedAt",
];

const PUBLIC_CONTEST_FIELDS = [
  "_id",
  "name",
  "description",
  "startTime",
  "endTime",
  "date",
  "isPublic",
  "status",
  "registrationOpenAt",
  "registrationCloseAt",
  "pausedAt",
  "pausedDurationMs",
  "cancelledAt",
  "createdAt",
  "updatedAt",
];

export const publicProblemSelect = PUBLIC_PROBLEM_FIELDS.join(" ");

export const toPublicProblem = (problem) => {
  if (!problem) return problem;
  const source =
    typeof problem.toObject === "function" ? problem.toObject() : problem;
  return Object.fromEntries(
    PUBLIC_PROBLEM_FIELDS.filter((field) => source[field] !== undefined).map(
      (field) => [field, source[field]],
    ),
  );
};

export const toPublicContest = (contest) => {
  if (!contest) return contest;
  const source =
    typeof contest.toObject === "function" ? contest.toObject() : contest;
  const sanitized = Object.fromEntries(
    PUBLIC_CONTEST_FIELDS.filter((field) => source[field] !== undefined).map(
      (field) => [field, source[field]],
    ),
  );
  if (Array.isArray(source.problems)) {
    sanitized.problems = source.problems.map(toPublicProblem);
  }
  return sanitized;
};
