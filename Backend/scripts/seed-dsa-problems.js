import "dotenv/config";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import config from "../src/config/config.js";
import Problem from "../src/models/problem.js";
import User from "../src/models/user.js";

const DEFAULT_SEED_CREATOR_ID = new mongoose.Types.ObjectId(
  "000000000000000000000001",
);

export const INITIAL_DSA_PROBLEMS = [
  {
    title: "Two Sum",
    description:
      "Given an array of integers nums and an integer target, return the indices of the two numbers such that they add up to target. You may assume that each input has exactly one solution, and you may not use the same element twice.",
    difficulty: "easy",
    tags: ["array", "hashmap"],
    hints: [
      "A brute-force nested loop takes O(n^2) time. Can you trade space for time?",
      "Store each visited number's index in a hash map and check if (target - num) already exists.",
    ],
    constraints: [
      "2 <= nums.length <= 10^4",
      "-10^9 <= nums[i] <= 10^9",
      "-10^9 <= target <= 10^9",
      "Only one valid answer exists.",
    ],
    companies: ["Google", "Amazon", "Meta", "Microsoft"],
    visibleTestCases: [
      {
        input: "nums = [2,7,11,15], target = 9",
        output: "[0,1]",
        explanation: "Because nums[0] + nums[1] == 9, we return [0, 1].",
      },
      {
        input: "nums = [3,2,4], target = 6",
        output: "[1,2]",
        explanation: "Because nums[1] + nums[2] == 6, we return [1, 2].",
      },
    ],
    hiddenTestCases: [
      { input: "nums = [3,3], target = 6", output: "[0,1]" },
      { input: "nums = [-3,4,3,90], target = 0", output: "[0,2]" },
    ],
    startCode: [
      {
        language: "javascript",
        initialCode:
          "function twoSum(nums, target) {\n  // Write your solution here\n}\n",
      },
      {
        language: "java",
        initialCode:
          "class Solution {\n  public int[] twoSum(int[] nums, int target) {\n    return new int[]{};\n  }\n}\n",
      },
      {
        language: "cpp",
        initialCode:
          "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n  vector<int> twoSum(vector<int>& nums, int target) {\n    return {};\n  }\n};\n",
      },
    ],
    referenceSolution: [
      {
        language: "javascript",
        completeCode:
          "function twoSum(nums, target) {\n  const seen = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    const need = target - nums[i];\n    if (seen.has(need)) return [seen.get(need), i];\n    seen.set(nums[i], i);\n  }\n  return [];\n}\n",
      },
    ],
  },
  {
    title: "Valid Parentheses",
    description:
      "Given a string s containing just the characters '(', ')', '{', '}', '[' and ']', determine if the input string is valid. An input string is valid if open brackets are closed by the same type of brackets and in the correct order.",
    difficulty: "easy",
    tags: ["stack", "string"],
    hints: [
      "Use a stack to track opening brackets.",
      "Whenever a closing bracket appears, check that it matches the top of the stack.",
    ],
    constraints: [
      "1 <= s.length <= 10^4",
      "s consists of parentheses only '()[]{}'.",
    ],
    companies: ["Amazon", "Bloomberg", "Meta"],
    visibleTestCases: [
      {
        input: 's = "()"',
        output: "true",
        explanation: "The opening '(' is matched immediately by ')'.",
      },
      {
        input: 's = "()[]{}"',
        output: "true",
        explanation: "All bracket pairs are properly nested and closed.",
      },
    ],
    hiddenTestCases: [
      { input: 's = "(]"', output: "false" },
      { input: 's = "([{}])"', output: "true" },
    ],
    startCode: [
      {
        language: "javascript",
        initialCode:
          "function isValid(s) {\n  // Write your solution here\n}\n",
      },
      {
        language: "java",
        initialCode:
          "class Solution {\n  public boolean isValid(String s) {\n    return false;\n  }\n}\n",
      },
      {
        language: "cpp",
        initialCode:
          "#include <string>\nusing namespace std;\nclass Solution {\npublic:\n  bool isValid(string s) {\n    return false;\n  }\n};\n",
      },
    ],
    referenceSolution: [
      {
        language: "javascript",
        completeCode:
          "function isValid(s) {\n  const pairs = { ')': '(', ']': '[', '}': '{' };\n  const stack = [];\n  for (const ch of s) {\n    if (ch in pairs) {\n      if (stack.pop() !== pairs[ch]) return false;\n    } else {\n      stack.push(ch);\n    }\n  }\n  return stack.length === 0;\n}\n",
      },
    ],
  },
  {
    title: "Binary Search",
    description:
      "Given an array of integers nums sorted in ascending order, and an integer target, write a function to search target in nums. If target exists, return its index; otherwise, return -1. Your algorithm must run in O(log n) runtime complexity.",
    difficulty: "easy",
    tags: ["binary search", "searching", "array"],
    hints: [
      "Maintain two pointers left and right representing the current search interval.",
      "Compare nums[mid] with target and discard half of the search space each iteration.",
    ],
    constraints: [
      "1 <= nums.length <= 10^4",
      "-10^4 < nums[i], target < 10^4",
      "All integers in nums are unique and sorted in ascending order.",
    ],
    companies: ["Google", "Microsoft", "Apple"],
    visibleTestCases: [
      {
        input: "nums = [-1,0,3,5,9,12], target = 9",
        output: "4",
        explanation: "9 exists in nums and its index is 4.",
      },
      {
        input: "nums = [-1,0,3,5,9,12], target = 2",
        output: "-1",
        explanation: "2 does not exist in nums so return -1.",
      },
    ],
    hiddenTestCases: [
      { input: "nums = [5], target = 5", output: "0" },
      { input: "nums = [1,2,3,4,5], target = 1", output: "0" },
    ],
    startCode: [
      {
        language: "javascript",
        initialCode:
          "function search(nums, target) {\n  // Write your solution here\n}\n",
      },
      {
        language: "java",
        initialCode:
          "class Solution {\n  public int search(int[] nums, int target) {\n    return -1;\n  }\n}\n",
      },
      {
        language: "cpp",
        initialCode:
          "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n  int search(vector<int>& nums, int target) {\n    return -1;\n  }\n};\n",
      },
    ],
    referenceSolution: [
      {
        language: "javascript",
        completeCode:
          "function search(nums, target) {\n  let l = 0, r = nums.length - 1;\n  while (l <= r) {\n    const mid = l + Math.floor((r - l) / 2);\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) l = mid + 1;\n    else r = mid - 1;\n  }\n  return -1;\n}\n",
      },
    ],
  },
  {
    title: "Reverse Linked List",
    description:
      "Given the head of a singly linked list, reverse the list, and return the reversed list.",
    difficulty: "easy",
    tags: ["linkedList", "recursion"],
    hints: [
      "Track three pointers: prev, curr, and next.",
      "In each step, save curr.next, point curr.next to prev, and advance prev and curr.",
    ],
    constraints: [
      "The number of nodes in the list is in the range [0, 5000].",
      "-5000 <= Node.val <= 5000",
    ],
    companies: ["Amazon", "Microsoft", "Apple", "Meta"],
    visibleTestCases: [
      {
        input: "head = [1,2,3,4,5]",
        output: "[5,4,3,2,1]",
        explanation: "Reversing links transforms 1->2->3->4->5 into 5->4->3->2->1.",
      },
      {
        input: "head = [1,2]",
        output: "[2,1]",
        explanation: "Reversing a two-node list swaps their order.",
      },
    ],
    hiddenTestCases: [
      { input: "head = []", output: "[]" },
      { input: "head = [42]", output: "[42]" },
    ],
    startCode: [
      {
        language: "javascript",
        initialCode:
          "function reverseList(head) {\n  // Write your solution here\n}\n",
      },
      {
        language: "java",
        initialCode:
          "class Solution {\n  public ListNode reverseList(ListNode head) {\n    return head;\n  }\n}\n",
      },
      {
        language: "cpp",
        initialCode:
          "class Solution {\npublic:\n  ListNode* reverseList(ListNode* head) {\n    return head;\n  }\n};\n",
      },
    ],
    referenceSolution: [
      {
        language: "javascript",
        completeCode:
          "function reverseList(head) {\n  let prev = null;\n  let curr = head;\n  while (curr) {\n    const next = curr.next;\n    curr.next = prev;\n    prev = curr;\n    curr = next;\n  }\n  return prev;\n}\n",
      },
    ],
  },
  {
    title: "Maximum Subarray",
    description:
      "Given an integer array nums, find the contiguous subarray with the largest sum, and return its sum.",
    difficulty: "medium",
    tags: ["dynamic programming", "dp", "array"],
    hints: [
      "At each index, decide whether to extend the previous subarray or start a new one at the current element.",
      "Kadane's algorithm solves this in O(n) time and O(1) extra space.",
    ],
    constraints: [
      "1 <= nums.length <= 10^5",
      "-10^4 <= nums[i] <= 10^4",
    ],
    companies: ["Google", "Amazon", "LinkedIn", "Microsoft"],
    visibleTestCases: [
      {
        input: "nums = [-2,1,-3,4,-1,2,1,-5,4]",
        output: "6",
        explanation: "The subarray [4,-1,2,1] has the largest sum 6.",
      },
      {
        input: "nums = [1]",
        output: "1",
        explanation: "The single-element subarray [1] has sum 1.",
      },
    ],
    hiddenTestCases: [
      { input: "nums = [5,4,-1,7,8]", output: "23" },
      { input: "nums = [-3,-2,-5]", output: "-2" },
    ],
    startCode: [
      {
        language: "javascript",
        initialCode:
          "function maxSubArray(nums) {\n  // Write your solution here\n}\n",
      },
      {
        language: "java",
        initialCode:
          "class Solution {\n  public int maxSubArray(int[] nums) {\n    return 0;\n  }\n}\n",
      },
      {
        language: "cpp",
        initialCode:
          "#include <vector>\nusing namespace std;\nclass Solution {\npublic:\n  int maxSubArray(vector<int>& nums) {\n    return 0;\n  }\n};\n",
      },
    ],
    referenceSolution: [
      {
        language: "javascript",
        completeCode:
          "function maxSubArray(nums) {\n  let best = nums[0];\n  let current = nums[0];\n  for (let i = 1; i < nums.length; i++) {\n    current = Math.max(nums[i], current + nums[i]);\n    best = Math.max(best, current);\n  }\n  return best;\n}\n",
      },
    ],
  },
];

export async function seedDsaProblems({
  ProblemModel = Problem,
  UserModel = User,
  problems = INITIAL_DSA_PROBLEMS,
} = {}) {
  const adminUser =
    (await UserModel.findOne({ role: "admin" }).select("_id").lean()) ||
    (await UserModel.findOne({}).select("_id").lean());
  const creatorId = adminUser?._id || DEFAULT_SEED_CREATOR_ID;

  const inserted = [];
  const skipped = [];

  for (const item of problems) {
    const existing = await ProblemModel.findOne({ title: item.title })
      .select("_id title")
      .lean();

    if (existing) {
      skipped.push(item.title);
      continue;
    }

    const doc = new ProblemModel({
      ...item,
      problemCreator: creatorId,
    });
    await doc.save();
    inserted.push(item.title);
  }

  return {
    inserted,
    skipped,
    totalSeeded: inserted.length,
    totalSkipped: skipped.length,
  };
}

async function runCli() {
  const mongoURI = config.MONGODB_URI;
  if (!mongoURI || typeof mongoURI !== "string") {
    console.error("[seed:dsa] Missing MONGODB_URI configuration.");
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoURI);
    const summary = await seedDsaProblems();
    console.log(
      `[seed:dsa] Completed. Inserted: ${summary.totalSeeded} (${summary.inserted.join(", ") || "none"}), Skipped: ${summary.totalSkipped} (${summary.skipped.join(", ") || "none"}).`,
    );
  } catch (err) {
    console.error("[seed:dsa] Failed:", err?.message || err);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isDirectRun) {
  runCli();
}
