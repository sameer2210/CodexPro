import { describe, expect, it } from "vitest";
import computeDsaProgress from "./dsaProgress";

describe("computeDsaProgress", () => {
  it("handles empty user activity safely without NaN or fabricated numbers", () => {
    const res = computeDsaProgress({
      problems: [],
      submissions: [],
      streaks: { currentStreak: 0, maxStreak: 0 },
      heatmap: [],
    });

    expect(res.overall).toEqual({
      total: 0,
      solved: 0,
      attempted: 0,
      unsolved: 0,
      completionPct: 0,
      totalSubmissions: 0,
      acceptedSubmissions: 0,
      accuracyPct: null,
    });
    expect(res.topics).toEqual([]);
    expect(res.roadmap.recommendedTopic).toBeNull();
    expect(res.roadmap.recommendedProblems).toEqual([]);
    expect(res.activity.weeklyActivity).toHaveLength(7);
  });

  it("computes overall progress, accuracy, difficulty, topics, and roadmap from partial history", () => {
    const problems = [
      {
        _id: "p1",
        title: "Two Sum",
        difficulty: "easy",
        tags: ["Arrays", "Hash Map"],
        isSolved: true,
        isAttempting: false,
      },
      {
        _id: "p2",
        title: "Maximum Subarray",
        difficulty: "medium",
        tags: ["Arrays", "Dynamic Programming"],
        isSolved: false,
        isAttempting: true,
      },
      {
        _id: "p3",
        title: "Word Ladder",
        difficulty: "hard",
        tags: ["Graphs"],
        isSolved: false,
        isAttempting: false,
      },
    ];

    const submissions = [
      {
        _id: "s1",
        problemId: "p1",
        title: "Two Sum",
        difficulty: "easy",
        status: "Accepted",
        createdAt: new Date().toISOString(),
      },
      {
        _id: "s2",
        problemId: "p2",
        title: "Maximum Subarray",
        difficulty: "medium",
        status: "Wrong Answer",
        createdAt: new Date().toISOString(),
      },
      {
        _id: "s3",
        problemId: "p2",
        title: "Maximum Subarray",
        difficulty: "medium",
        status: "Time Limit Exceeded",
        createdAt: new Date().toISOString(),
      },
    ];

    const res = computeDsaProgress({
      problems,
      submissions,
      streaks: { currentStreak: 2, maxStreak: 5 },
    });

    expect(res.overall.total).toBe(3);
    expect(res.overall.solved).toBe(1);
    expect(res.overall.attempted).toBe(1);
    expect(res.overall.unsolved).toBe(2);
    expect(res.overall.completionPct).toBe(33);
    expect(res.overall.accuracyPct).toBe(33);

    expect(res.difficultyBreakdown.easy.solved).toBe(1);
    expect(res.difficultyBreakdown.medium.attempted).toBe(1);
    expect(res.difficultyBreakdown.hard.remaining).toBe(1);

    const arraysTopic = res.topics.find((t) => t.topic === "Arrays");
    expect(arraysTopic.total).toBe(2);
    expect(arraysTopic.solved).toBe(1);
    expect(arraysTopic.attempted).toBe(1);
    expect(arraysTopic.pct).toBe(50);

    expect(res.roadmap.weakAreas.length).toBeGreaterThan(0);
    expect(res.roadmap.recommendedProblems[0]._id).toBe("p2");
    expect(res.activity.streaks.currentStreak).toBe(2);
  });
});
