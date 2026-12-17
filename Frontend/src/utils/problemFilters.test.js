import { describe, expect, it } from "vitest";
import {
  computeProblemStats,
  extractTagCounts,
  filterAndSortProblems,
  isProblemSolved,
  normalizeProblemList,
} from "./problemFilters";

const SAMPLE_PROBLEMS = [
  { _id: "p1", title: "Two Sum", difficulty: "easy", tags: ["array", "hashmap"] },
  { _id: "p2", title: "Longest Substring", difficulty: "medium", tags: ["string", "sliding window"] },
  { _id: "p3", title: "Median of Two Sorted Arrays", difficulty: "hard", tags: ["array", "binary search"] },
  null,
];

describe("problemFilters utilities", () => {
  it("normalizes array, .problems, .data, and malformed responses", () => {
    expect(normalizeProblemList([{ _id: "1" }])).toHaveLength(1);
    expect(normalizeProblemList({ problems: [{ _id: "1" }] })).toHaveLength(1);
    expect(normalizeProblemList({ data: [{ _id: "1" }] })).toHaveLength(1);
    expect(normalizeProblemList(null)).toEqual([]);
  });

  it("computes tag counts and difficulty/solved stats accurately", () => {
    const counts = extractTagCounts(SAMPLE_PROBLEMS);
    expect(counts[0]).toEqual({ tag: "array", count: 2 });

    const stats = computeProblemStats(SAMPLE_PROBLEMS, [{ _id: "p1" }]);
    expect(stats).toEqual({
      total: 4,
      solved: 1,
      easy: 1,
      medium: 1,
      hard: 1,
    });
    expect(isProblemSolved("p1", [{ _id: "p1" }])).toBe(true);
    expect(isProblemSolved("p2", [{ _id: "p1" }])).toBe(false);
  });

  it("filters by search, difficulty, tag, solved status, and sorts cleanly", () => {
    const solved = [{ _id: "p1" }];
    expect(
      filterAndSortProblems(SAMPLE_PROBLEMS, solved, { search: "median" }).map((p) => p._id),
    ).toEqual(["p3"]);

    expect(
      filterAndSortProblems(SAMPLE_PROBLEMS, solved, { difficulty: "medium" }).map((p) => p._id),
    ).toEqual(["p2"]);

    expect(
      filterAndSortProblems(SAMPLE_PROBLEMS, solved, { tag: "array", status: "unsolved" }).map((p) => p._id),
    ).toEqual(["p3"]);

    expect(
      filterAndSortProblems(SAMPLE_PROBLEMS, solved, {}, "title").map((p) => p._id),
    ).toEqual(["p2", "p3", "p1"]);

    expect(
      filterAndSortProblems(SAMPLE_PROBLEMS, solved, {}, "difficulty").map((p) => p._id),
    ).toEqual(["p1", "p2", "p3"]);
  });
});
