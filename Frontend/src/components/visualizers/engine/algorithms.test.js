import { describe, expect, it } from "vitest";
import {
  DSA_ALGORITHMS,
  DSA_CATEGORIES,
  generateAlgorithmSteps,
} from "./catalog";

describe("DSA Visualizer Deterministic Engine", () => {
  it("covers all 11 required categories", () => {
    expect(DSA_CATEGORIES.map((c) => c.key)).toEqual([
      "arrays",
      "strings",
      "linked-lists",
      "stacks",
      "queues",
      "recursion",
      "sorting",
      "trees",
      "heaps-tries",
      "graphs",
      "dp",
    ]);
  });

  it("executes every registered algorithm with default inputs deterministically", () => {
    for (const algo of DSA_ALGORITHMS) {
      const steps1 = generateAlgorithmSteps(algo.id, algo.defaultInput);
      const steps2 = generateAlgorithmSteps(algo.id, algo.defaultInput);
      expect(steps1.length).toBeGreaterThan(0);
      expect(steps1).toEqual(steps2);
      expect(steps1[0].explanation).toBeTruthy();
    }
  });

  it("handles empty, single-element, duplicate, negative, and invalid array inputs", () => {
    expect(generateAlgorithmSteps("arr-traversal", { array: "" })).toHaveLength(1);
    expect(generateAlgorithmSteps("sort-bubble", { array: "42" }).at(-1).result).toEqual([42]);
    expect(
      generateAlgorithmSteps("sort-quick", { array: "-5, 3, -5, 0, 2" }).at(-1).result,
    ).toEqual([-5, -5, 0, 2, 3]);
    expect(
      generateAlgorithmSteps("sort-heap", { array: "9, 1, 9, -2" }).at(-1).result,
    ).toEqual([-2, 1, 9, 9]);
    expect(
      generateAlgorithmSteps("arr-binary-search", { array: "1, 3, 5, 7", target: 5 }).at(-1).result,
    ).toBe(2);
    expect(
      generateAlgorithmSteps("arr-binary-search", { array: "1, 3, 5, 7", target: 99 }).at(-1).result,
    ).toBe(-1);

    expect(() =>
      generateAlgorithmSteps("sort-merge", { array: "1, abc, 3" }),
    ).toThrow(/valid numbers/i);
  });

  it("validates string, stack, linked-list cycle, graph, recursion, and DP outputs", () => {
    expect(
      generateAlgorithmSteps("str-palindrome", { text: "RACECAR" }).at(-1).result,
    ).toBe(true);
    expect(
      generateAlgorithmSteps("str-anagram", { text: "LISTEN", pattern: "SILENT" }).at(-1).result,
    ).toBe(true);
    expect(
      generateAlgorithmSteps("stack-parens", { text: "([)]" }).at(-1).result,
    ).toBe(false);
    expect(
      generateAlgorithmSteps("stack-nge", { array: "4, 5, 2, 25" }).at(-1).result,
    ).toEqual([5, 25, 25, -1]);
    expect(
      generateAlgorithmSteps("ll-cycle", { array: "3,2,0,-4", index: 1 }).at(-1).result,
    ).toBe(true);
    expect(
      generateAlgorithmSteps("ll-cycle", { array: "3,2,0,-4", index: -1 }).at(-1).result,
    ).toBe(false);
    expect(
      generateAlgorithmSteps("graph-components", {}).at(-1).result,
    ).toBe(3);
    expect(
      generateAlgorithmSteps("rec-nqueens", { n: 4 }).at(-1).result,
    ).toBe(2);
    expect(
      generateAlgorithmSteps("dp-tab", { n: 6 }).at(-1).result,
    ).toBe(8);
    expect(
      generateAlgorithmSteps("dp-coin", { n: 11 }).at(-1).result,
    ).toBe(3);
  });
});
