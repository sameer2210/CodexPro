export const factorialRecursion = ({ n = 5 }) => {
  const num = Math.min(Math.max(Number(n) || 0, 0), 8);
  const steps = [];
  const solve = (k) => {
    steps.push({ kind: "recursion", data: { call: `fact(${k})`, depth: num - k }, operation: "visit", activeIndices: [k], explanation: `Call fact(${k}).` });
    if (k <= 1) {
      steps.push({ kind: "recursion", data: { call: `fact(${k}) => 1`, depth: num - k }, operation: "found", activeIndices: [k], result: 1, explanation: `Base case fact(${k}) returns 1.` });
      return 1;
    }
    const res = k * solve(k - 1);
    steps.push({ kind: "recursion", data: { call: `fact(${k}) => ${res}`, depth: num - k }, operation: "done", activeIndices: [k], result: res, explanation: `Return ${k} * fact(${k - 1}) = ${res}.` });
    return res;
  };
  solve(num);
  return steps;
};

export const fibonacciRecursion = ({ n = 4 }) => {
  const num = Math.min(Math.max(Number(n) || 0, 0), 6);
  const steps = [];
  const fib = (k, depth = 0) => {
    steps.push({ kind: "recursion", data: { call: `fib(${k})`, depth }, operation: "visit", activeIndices: [k], explanation: `Enter fib(${k}) at depth ${depth}.` });
    if (k <= 1) return k;
    const val = fib(k - 1, depth + 1) + fib(k - 2, depth + 1);
    steps.push({ kind: "recursion", data: { call: `fib(${k}) => ${val}`, depth }, operation: "done", activeIndices: [k], result: val, explanation: `fib(${k}) = ${val}.` });
    return val;
  };
  fib(num);
  return steps;
};

export const subsetsBacktracking = ({ array = [1, 2, 3] }) => {
  const arr = (Array.isArray(array) ? array : String(array || "").split(/[\s,]+/).filter(Boolean).map(Number)).slice(0, 4);
  const res = [];
  const steps = [];
  const bt = (idx, path) => {
    res.push([...path]);
    steps.push({ kind: "recursion", data: { path: [...path], all: res.map((r) => [...r]) }, operation: "visit", activeIndices: [idx], result: res.map((r) => [...r]), explanation: `Record subset [${path.join(", ")}].` });
    for (let i = idx; i < arr.length; i++) {
      path.push(arr[i]);
      bt(i + 1, path);
      path.pop();
    }
  };
  bt(0, []);
  return steps;
};

export const permutationsBacktracking = ({ array = [1, 2, 3] }) => {
  const arr = (Array.isArray(array) ? array : String(array || "").split(/[\s,]+/).filter(Boolean).map(Number)).slice(0, 4);
  const res = [];
  const used = new Array(arr.length).fill(false);
  const steps = [];
  const bt = (path) => {
    if (path.length === arr.length) {
      res.push([...path]);
      steps.push({ kind: "recursion", data: { path: [...path], all: res.map((r) => [...r]) }, operation: "found", activeIndices: [], result: res.map((r) => [...r]), explanation: `Found permutation [${path.join(", ")}].` });
      return;
    }
    for (let i = 0; i < arr.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      path.push(arr[i]);
      bt(path);
      path.pop();
      used[i] = false;
    }
  };
  bt([]);
  return steps;
};

export const nQueensBacktracking = ({ n = 4 }) => {
  const size = Math.min(Math.max(Number(n) || 4, 1), 6);
  const board = Array.from({ length: size }, () => Array(size).fill("."));
  const solutions = [];
  const steps = [];
  const isSafe = (r, c) => {
    for (let i = 0; i < r; i++) if (board[i][c] === "Q") return false;
    for (let i = r - 1, j = c - 1; i >= 0 && j >= 0; i--, j--) if (board[i][j] === "Q") return false;
    for (let i = r - 1, j = c + 1; i >= 0 && j < size; i--, j++) if (board[i][j] === "Q") return false;
    return true;
  };
  const bt = (r) => {
    if (r === size) {
      const snap = board.map((row) => row.join(""));
      solutions.push(snap);
      steps.push({ kind: "dp", data: snap, operation: "found", activeIndices: [], result: solutions.length, explanation: `Found N-Queens solution #${solutions.length}.` });
      return;
    }
    for (let c = 0; c < size; c++) {
      if (isSafe(r, c)) {
        board[r][c] = "Q";
        steps.push({ kind: "dp", data: board.map((row) => row.join("")), operation: "insert", activeIndices: [r], explanation: `Place Queen at (${r}, ${c}).` });
        bt(r + 1);
        board[r][c] = ".";
      }
    }
  };
  bt(0);
  steps.push({
    kind: "dp",
    data: solutions[0] || [],
    operation: "done",
    activeIndices: [],
    result: solutions.length,
    explanation: `Found ${solutions.length} solution(s) for ${size}-Queens.`,
  });
  return steps;
};

export const dpFibonacci = ({ n = 6, memoized = false }) => {
  const num = Math.min(Math.max(Number(n) || 0, 0), 15);
  const dp = new Array(num + 1).fill(memoized ? null : 0);
  const steps = [];
  if (memoized) {
    const solve = (k) => {
      if (dp[k] !== null) return dp[k];
      dp[k] = k <= 1 ? k : solve(k - 1) + solve(k - 2);
      steps.push({ kind: "dp", data: [...dp], operation: "memo", activeIndices: [k], result: dp[k], explanation: `Memoize dp[${k}] = ${dp[k]}.` });
      return dp[k];
    };
    solve(num);
  } else {
    dp[0] = 0;
    if (num >= 1) dp[1] = 1;
    steps.push({ kind: "dp", data: [...dp], operation: "start", activeIndices: [0], explanation: "Base cases dp[0]=0, dp[1]=1." });
    for (let i = 2; i <= num; i++) {
      dp[i] = dp[i - 1] + dp[i - 2];
      steps.push({ kind: "dp", data: [...dp], operation: "visit", activeIndices: [i], result: dp[i], explanation: `Tabulate dp[${i}] = ${dp[i - 1]} + ${dp[i - 2]} = ${dp[i]}.` });
    }
  }
  return steps;
};

export const dpClimbingStairs = ({ n = 5 }) => {
  const num = Math.min(Math.max(Number(n) || 1, 1), 15);
  const dp = new Array(num + 1).fill(0);
  dp[0] = 1;
  dp[1] = 1;
  const steps = [{ kind: "dp", data: [...dp], operation: "start", activeIndices: [0, 1], explanation: "Base cases: 1 way for 0 or 1 stair." }];
  for (let i = 2; i <= num; i++) {
    dp[i] = dp[i - 1] + dp[i - 2];
    steps.push({ kind: "dp", data: [...dp], operation: "visit", activeIndices: [i], result: dp[i], explanation: `dp[${i}] = dp[${i - 1}] + dp[${i - 2}] = ${dp[i]}.` });
  }
  return steps;
};

export const dpKnapsack01 = ({ weights = [1, 3, 4], values = [15, 20, 30], capacity = 4 }) => {
  const cap = Math.min(Math.max(Number(capacity) || 4, 1), 12);
  const dp = new Array(cap + 1).fill(0);
  const steps = [];
  for (let i = 0; i < weights.length; i++) {
    for (let w = cap; w >= weights[i]; w--) {
      dp[w] = Math.max(dp[w], dp[w - weights[i]] + values[i]);
    }
    steps.push({ kind: "dp", data: [...dp], operation: "visit", activeIndices: [cap], result: dp[cap], explanation: `After item ${i} (w=${weights[i]}, v=${values[i]}), max value = ${dp[cap]}.` });
  }
  return steps;
};

export const dpLcs = ({ text = "ABCBDAB", pattern = "BDCABA" }) => {
  const a = String(text || "").slice(0, 12);
  const b = String(pattern || "").slice(0, 12);
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  const steps = [];
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
    steps.push({ kind: "dp", data: dp[i], operation: "visit", activeIndices: [b.length], result: dp[i][b.length], explanation: `Row ${i} ('${a[i - 1]}'): LCS so far = ${dp[i][b.length]}.` });
  }
  return steps;
};

export const dpCoinChange = ({ coins = [1, 2, 5], amount = 11 }) => {
  const amt = Math.min(Math.max(Number(amount) || 1, 1), 25);
  const dp = new Array(amt + 1).fill(Infinity);
  dp[0] = 0;
  const steps = [];
  for (let a = 1; a <= amt; a++) {
    for (const c of coins) {
      if (a - c >= 0 && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;
    }
    steps.push({ kind: "dp", data: dp.map((v) => (v === Infinity ? "∞" : v)), operation: "visit", activeIndices: [a], result: dp[a] === Infinity ? -1 : dp[a], explanation: `Min coins for amount ${a}: ${dp[a] === Infinity ? "unreachable" : dp[a]}.` });
  }
  return steps;
};
