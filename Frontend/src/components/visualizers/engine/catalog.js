import * as arrStr from "./arrayStringAlgorithms";
import * as linear from "./linearStructureAlgorithms";
import * as treeGraph from "./treeHeapGraphAlgorithms";
import * as recDp from "./recursionDpAlgorithms";

export const DSA_CATEGORIES = [
  { key: "arrays", label: "Arrays" },
  { key: "strings", label: "Strings" },
  { key: "linked-lists", label: "Linked Lists" },
  { key: "stacks", label: "Stacks" },
  { key: "queues", label: "Queues" },
  { key: "recursion", label: "Recursion & Backtracking" },
  { key: "sorting", label: "Searching & Sorting" },
  { key: "trees", label: "Trees" },
  { key: "heaps-tries", label: "Heaps & Tries" },
  { key: "graphs", label: "Graphs" },
  { key: "dp", label: "Dynamic Programming" },
];

const alg = (
  id,
  category,
  title,
  whatItDoes,
  whyUsed,
  time,
  space,
  example,
  edgeCases,
  inputMode,
  defaultInput,
  run,
) => ({
  id,
  category,
  title,
  whatItDoes,
  whyUsed,
  timeComplexity: time,
  spaceComplexity: space,
  example,
  edgeCases,
  inputMode,
  defaultInput,
  run,
});

export const DSA_ALGORITHMS = [
  // 1. Arrays
  alg("arr-traversal", "arrays", "Array Traversal", "Visits every element sequentially.", "Baseline for aggregation and inspection.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(1)", "[5, 2, 8] -> visits 5, 2, 8", "Empty array, single element", "array", { array: "5, 2, 8, 1, 9" }, arrStr.arrayTraversal),
  alg("arr-insert", "arrays", "Array Insert", "Shifts elements right and inserts a value at index.", "Demonstrates contiguous memory cost of insertion.", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(1)", "Insert 99 at index 1", "Index out of bounds, empty array", "array-val-idx", { array: "5, 2, 8, 1", value: 99, index: 1 }, arrStr.arrayInsert),
  alg("arr-delete", "arrays", "Array Delete", "Removes element at index and shifts remaining left.", "Shows O(n) shift cost for mid-array deletion.", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(1)", "Delete index 1 from [5,2,8]", "Empty array, invalid index", "array-idx", { array: "5, 2, 8, 1", index: 1 }, arrStr.arrayDelete),
  alg("arr-linear-search", "arrays", "Linear Search", "Scans elements left-to-right until target matches.", "Works on unsorted arrays.", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(1)", "Find 8 in [5, 2, 8, 1] -> 2", "Duplicates, target absent", "array-target", { array: "5, 2, 8, 1, 9", target: 8 }, arrStr.linearSearch),
  alg("arr-binary-search", "arrays", "Binary Search", "Halves a sorted search interval each step.", "Fast O(log n) lookup on sorted arrays.", { best: "O(1)", average: "O(log n)", worst: "O(log n)" }, "O(1)", "Find 8 in [1,2,5,8,9] -> 3", "Unsorted input auto-sorted, target missing", "array-target", { array: "1, 2, 5, 8, 9", target: 8 }, arrStr.binarySearch),
  alg("arr-two-pointers", "arrays", "Two Pointers (Pair Sum)", "Moves inward from both ends on sorted array.", "Finds pair sum in O(n) without hash map.", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(1)", "[1,2,4,6,8], target 10 -> [1,4]", "Less than 2 elements, negatives", "array-target", { array: "1, 2, 4, 6, 8", target: 10 }, arrStr.twoPointers),
  alg("arr-sliding-window", "arrays", "Sliding Window (Max Sum)", "Maintains fixed-size window sum in O(n).", "Avoids O(n*k) recomputation.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(1)", "[2,1,5,1,3,2], k=3 -> 9", "k > array length, negatives", "array-window", { array: "2, 1, 5, 1, 3, 2", windowSize: 3 }, arrStr.slidingWindow),
  alg("arr-prefix-sum", "arrays", "Prefix Sum", "Builds cumulative sums for O(1) range queries.", "Accelerates subarray sum queries.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(n)", "[1,2,3,4] -> [1,3,6,10]", "Empty array, negative values", "array", { array: "1, 2, 3, 4, 5" }, arrStr.prefixSum),

  // 2. Strings
  alg("str-traversal", "strings", "String Traversal", "Iterates character-by-character.", "Foundation for parsing and validation.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(1)", "\"CODEX\" -> C,O,D,E,X", "Empty string", "string", { text: "CODEX" }, arrStr.stringTraversal),
  alg("str-reverse", "strings", "Reverse String", "Swaps symmetric ends with two pointers.", "In-place character reversal.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(n)", "\"CODEX\" -> \"XEDOC\"", "Empty or 1-char string", "string", { text: "CODEX" }, arrStr.stringReverse),
  alg("str-palindrome", "strings", "Palindrome Check", "Compares mirrored characters inward.", "Validates symmetry in O(n).", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(1)", "\"RACECAR\" -> true", "Case sensitivity, empty string", "string", { text: "RACECAR" }, arrStr.stringPalindrome),
  alg("str-freq", "strings", "Character Frequency", "Counts occurrences of each character.", "Used in hashing, anagrams, compression.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(k)", "\"BANANA\" -> {B:1,A:3,N:2}", "Empty string, repeated chars", "string", { text: "BANANA" }, arrStr.stringCharFrequency),
  alg("str-anagram", "strings", "Anagram Check", "Balances character counts across two strings.", "Verifies permutation equivalence.", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(k)", "\"LISTEN\" & \"SILENT\" -> true", "Mismatched lengths", "string-pattern", { text: "LISTEN", pattern: "SILENT" }, arrStr.stringAnagram),
  alg("str-pattern", "strings", "Pattern Matching", "Slides pattern window across text.", "Substring search.", { best: "O(n)", average: "O(n*m)", worst: "O(n*m)" }, "O(1)", "Find \"ABABC\" in \"ABABDABABC\"", "Pattern longer than text", "string-pattern", { text: "ABABDABACDABABCABAB", pattern: "ABABC" }, arrStr.stringPatternMatch),

  // 3. Linked Lists
  alg("ll-singly", "linked-lists", "Singly Linked List (Insert/Search)", "Appends a node and searches sequentially.", "Dynamic size without contiguous reallocation.", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(1)", "10->20->30 + 25", "Empty list", "array-target", { array: "10, 20, 30", value: 25, target: 25 }, (inp) => linear.linkedListOps({ ...inp, doubly: false })),
  alg("ll-doubly", "linked-lists", "Doubly Linked List", "Maintains prev and next pointers per node.", "O(1) bidirectional deletion with node ref.", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(1)", "10<->20<->30 + 25", "Empty list", "array-target", { array: "10, 20, 30", value: 25, target: 25 }, (inp) => linear.linkedListOps({ ...inp, doubly: true })),
  alg("ll-reverse", "linked-lists", "Reverse Linked List", "Reverses next pointers iteratively.", "Classic in-place pointer manipulation.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(1)", "1->2->3->4 => 4->3->2->1", "Empty or 1-node list", "array", { array: "1, 2, 3, 4" }, linear.linkedListReverse),
  alg("ll-cycle", "linked-lists", "Cycle Detection (Floyd)", "Uses slow (+1) and fast (+2) pointers.", "Detects cycles in O(1) extra space.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(1)", "[3,2,0,-4] cycle->1 => true", "Acyclic list, single-node cycle", "array-idx", { array: "3, 2, 0, -4", index: 1 }, (inp) => linear.linkedListCycleDetection({ array: inp.array, cycleIndex: inp.index })),

  // 4. Stacks
  alg("stack-ops", "stacks", "Stack Push / Peek / Pop", "LIFO operations on top element.", "Function call stacks, undo history.", { best: "O(1)", average: "O(1)", worst: "O(1)" }, "O(n)", "push(30), peek(), pop()", "Popping empty stack", "array-val", { array: "10, 20", value: 30 }, linear.stackOps),
  alg("stack-parens", "stacks", "Balanced Parentheses", "Matches opening/closing brackets via stack.", "Syntax & expression validation.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(n)", "\"({[]})\" -> true", "Unclosed opener, stray closer", "string", { text: "({[]})" }, linear.balancedParentheses),
  alg("stack-nge", "stacks", "Next Greater Element", "Monotonic decreasing stack finds next larger value.", "O(n) span & stock problems.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(n)", "[4,5,2,25] -> [5,25,25,-1]", "Descending array (all -1)", "array", { array: "4, 5, 2, 25" }, linear.nextGreaterElement),

  // 5. Queues
  alg("queue-ops", "queues", "Queue Enqueue / Dequeue", "FIFO insertion at rear, removal at front.", "BFS, task scheduling, buffering.", { best: "O(1)", average: "O(1)", worst: "O(1)" }, "O(n)", "enqueue(30), dequeue() -> 10", "Empty queue", "array-val", { array: "10, 20", value: 30 }, (inp) => linear.queueOps({ ...inp })),
  alg("queue-circular", "queues", "Circular Queue", "Wraps rear/front indices modulo capacity.", "Fixed-buffer ring queues.", { best: "O(1)", average: "O(1)", worst: "O(1)" }, "O(n)", "Ring enqueue/dequeue", "Full buffer wrap-around", "array-val", { array: "10, 20", value: 30 }, (inp) => linear.queueOps({ ...inp, circular: true })),
  alg("queue-deque", "queues", "Deque (Double-Ended)", "Supports insertion/removal at both ends.", "Sliding window maximum.", { best: "O(1)", average: "O(1)", worst: "O(1)" }, "O(n)", "pushBack, pushFront, popFront", "Empty deque", "array-val", { array: "10, 20", value: 30 }, (inp) => linear.queueOps({ ...inp, deque: true })),

  // 6. Recursion & Backtracking
  alg("rec-fib", "recursion", "Recursion Tree (Fibonacci)", "Visualizes branching recursive calls.", "Shows overlapping subproblems.", { best: "O(2^n)", average: "O(2^n)", worst: "O(2^n)" }, "O(n)", "fib(4) = 3", "n <= 1 base cases", "number", { n: 4 }, recDp.fibonacciRecursion),
  alg("rec-fact", "recursion", "Factorial", "Linear recursive call stack n * fact(n-1).", "Introduces base case & call stack.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(n)", "fact(5) = 120", "0! = 1", "number", { n: 5 }, recDp.factorialRecursion),
  alg("rec-subsets", "recursion", "Subsets (Power Set)", "Explores include/exclude decision tree.", "Combinatorial generation.", { best: "O(n*2^n)", average: "O(n*2^n)", worst: "O(n*2^n)" }, "O(n)", "[1,2,3] -> 8 subsets", "Empty array -> [[]]", "array", { array: "1, 2, 3" }, recDp.subsetsBacktracking),
  alg("rec-perms", "recursion", "Permutations", "Generates all n! orderings via backtracking.", "Exhaustive ordering search.", { best: "O(n*n!)", average: "O(n*n!)", worst: "O(n*n!)" }, "O(n)", "[1,2,3] -> 6 permutations", "Single element", "array", { array: "1, 2, 3" }, recDp.permutationsBacktracking),
  alg("rec-nqueens", "recursion", "N-Queens", "Places N non-attacking queens row-by-row.", "Constraint-satisfaction backtracking.", { best: "O(N!)", average: "O(N!)", worst: "O(N!)" }, "O(N^2)", "N=4 -> 2 solutions", "N=2, N=3 have 0 solutions", "number", { n: 4 }, recDp.nQueensBacktracking),

  // 7. Searching & Sorting
  alg("sort-linear", "sorting", "Linear Search", "Sequential scan for target.", "Works on unsorted arrays.", { best: "O(1)", average: "O(n)", worst: "O(n)" }, "O(1)", "Find 8 in [5,2,8,1]", "Target missing", "array-target", { array: "5, 2, 8, 1, 9", target: 8 }, arrStr.linearSearch),
  alg("sort-binary", "sorting", "Binary Search", "Halves sorted array each step.", "O(log n) search.", { best: "O(1)", average: "O(log n)", worst: "O(log n)" }, "O(1)", "Find 8 in [1,2,5,8,9]", "Duplicates, missing target", "array-target", { array: "1, 2, 5, 8, 9", target: 8 }, arrStr.binarySearch),
  alg("sort-bubble", "sorting", "Bubble Sort", "Repeatedly swaps adjacent out-of-order pairs.", "Educational baseline sort.", { best: "O(n)", average: "O(n^2)", worst: "O(n^2)" }, "O(1)", "[5,2,8,1] -> [1,2,5,8]", "Already sorted, duplicates", "array", { array: "5, 2, 8, 1, 9" }, arrStr.bubbleSort),
  alg("sort-selection", "sorting", "Selection Sort", "Selects minimum from unsorted suffix each pass.", "Minimizes swaps.", { best: "O(n^2)", average: "O(n^2)", worst: "O(n^2)" }, "O(1)", "[5,2,8,1] -> [1,2,5,8]", "Negatives, duplicates", "array", { array: "5, 2, 8, 1, 9" }, arrStr.selectionSort),
  alg("sort-insertion", "sorting", "Insertion Sort", "Inserts each element into sorted prefix.", "Fast for nearly-sorted small arrays.", { best: "O(n)", average: "O(n^2)", worst: "O(n^2)" }, "O(1)", "[5,2,8,1] -> [1,2,5,8]", "Reverse sorted input", "array", { array: "5, 2, 8, 1, 9" }, arrStr.insertionSort),
  alg("sort-merge", "sorting", "Merge Sort", "Divide-and-conquer split and sorted merge.", "Guaranteed O(n log n) stable sort.", { best: "O(n log n)", average: "O(n log n)", worst: "O(n log n)" }, "O(n)", "[5,2,8,1] -> [1,2,5,8]", "Single element, empty", "array", { array: "5, 2, 8, 1, 9" }, arrStr.mergeSort),
  alg("sort-quick", "sorting", "Quick Sort", "Partitions around pivot recursively.", "Fast in-place average O(n log n).", { best: "O(n log n)", average: "O(n log n)", worst: "O(n^2)" }, "O(log n)", "[5,2,8,1] -> [1,2,5,8]", "Already sorted worst-case pivot", "array", { array: "5, 2, 8, 1, 9" }, arrStr.quickSort),
  alg("sort-heap", "sorting", "Heap Sort", "Builds max-heap and extracts max repeatedly.", "Guaranteed O(n log n) in O(1) space.", { best: "O(n log n)", average: "O(n log n)", worst: "O(n log n)" }, "O(1)", "[5,2,8,1] -> [1,2,5,8]", "Duplicates, negatives", "array", { array: "5, 2, 8, 1, 9" }, arrStr.heapSort),

  // 8. Trees
  alg("tree-bst", "trees", "BST Insert & Search", "Builds Binary Search Tree and searches target.", "Ordered dynamic dictionary.", { best: "O(log n)", average: "O(log n)", worst: "O(n)" }, "O(h)", "Insert [50,30,70], find 40", "Skewed sorted input -> O(n)", "array-target", { array: "50, 30, 70, 20, 40, 60, 80", target: 40 }, treeGraph.bstOperations),
  alg("tree-inorder", "trees", "Inorder Traversal", "Visits Left -> Root -> Right (sorted for BST).", "Produces sorted order on BST.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(h)", "[50,30,70] -> [30,50,70]", "Empty tree", "array", { array: "50, 30, 70, 20, 40" }, (inp) => treeGraph.treeTraversal({ ...inp, order: "inorder" })),
  alg("tree-preorder", "trees", "Preorder Traversal", "Visits Root -> Left -> Right.", "Tree serialization/cloning.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(h)", "[50,30,70] -> [50,30,70]", "Empty tree", "array", { array: "50, 30, 70, 20, 40" }, (inp) => treeGraph.treeTraversal({ ...inp, order: "preorder" })),
  alg("tree-postorder", "trees", "Postorder Traversal", "Visits Left -> Right -> Root.", "Tree deletion / bottom-up DP.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(h)", "[50,30,70] -> [30,70,50]", "Empty tree", "array", { array: "50, 30, 70, 20, 40" }, (inp) => treeGraph.treeTraversal({ ...inp, order: "postorder" })),
  alg("tree-levelorder", "trees", "Level Order (BFS)", "Visits tree level by level via queue.", "Shortest depth / level views.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(w)", "[50,30,70] -> [50,30,70]", "Empty tree", "array", { array: "50, 30, 70, 20, 40" }, (inp) => treeGraph.treeTraversal({ ...inp, order: "levelorder" })),
  alg("tree-height", "trees", "Tree Height", "Computes max depth recursively.", "Measures balance.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(h)", "[50,30,70,20] -> 3", "Empty tree -> 0", "array", { array: "50, 30, 70, 20, 40" }, treeGraph.treeHeight),

  // 9. Heaps & Tries
  alg("heap-min", "heaps-tries", "Min Heap Insert", "Maintains smallest element at root index 0.", "Priority queues, Dijkstra.", { best: "O(1)", average: "O(log n)", worst: "O(log n)" }, "O(n)", "Insert [10,4,15,2] -> root 2", "Duplicates", "array", { array: "10, 4, 15, 20, 2" }, (inp) => treeGraph.heapOps({ ...inp, isMax: false })),
  alg("heap-max", "heaps-tries", "Max Heap Insert", "Maintains largest element at root index 0.", "Top-k & Heap Sort.", { best: "O(1)", average: "O(log n)", worst: "O(log n)" }, "O(n)", "Insert [10,4,15,20] -> root 20", "Negatives", "array", { array: "10, 4, 15, 20, 2" }, (inp) => treeGraph.heapOps({ ...inp, isMax: true })),
  alg("trie-ops", "heaps-tries", "Trie Insert & Prefix Search", "Stores words by character prefix tree.", "Autocomplete & dictionary lookup.", { best: "O(L)", average: "O(L)", worst: "O(L)" }, "O(N*L)", "Words [code,codex], prefix 'cod'", "Empty query", "string-pattern", { text: "code, codex, coder", pattern: "cod" }, (inp) => treeGraph.trieOps({ words: inp.text, query: inp.pattern })),

  // 10. Graphs
  alg("graph-bfs", "graphs", "Breadth-First Search (BFS)", "Explores graph layer-by-layer from start.", "Shortest path in unweighted graphs.", { best: "O(V+E)", average: "O(V+E)", worst: "O(V+E)" }, "O(V)", "Start 0 -> [0,1,2,3,4]", "Disconnected nodes", "graph", { graph: treeGraph.DEFAULT_GRAPH, start: 0 }, treeGraph.graphBfs),
  alg("graph-dfs", "graphs", "Depth-First Search (DFS)", "Explores as deep as possible before backtracking.", "Reachability, cycle & component checks.", { best: "O(V+E)", average: "O(V+E)", worst: "O(V+E)" }, "O(V)", "Start 0 -> depth order", "Cycles, disconnected graph", "graph", { graph: treeGraph.DEFAULT_GRAPH, start: 0 }, treeGraph.graphDfs),
  alg("graph-components", "graphs", "Connected Components", "Counts isolated subgraphs via DFS.", "Network partitioning.", { best: "O(V+E)", average: "O(V+E)", worst: "O(V+E)" }, "O(V)", "5 nodes, 2 edges -> 3 components", "All isolated nodes", "graph", { graph: { nodes: [0, 1, 2, 3, 4], edges: [[0, 1, 1], [2, 3, 1]] } }, treeGraph.graphConnectedComponents),
  alg("graph-dijkstra", "graphs", "Dijkstra Shortest Path", "Greedily relaxes shortest distances with non-negative weights.", "GPS/network routing.", { best: "O((V+E)log V)", average: "O((V+E)log V)", worst: "O((V+E)log V)" }, "O(V)", "Start 0 -> distances map", "Unreachable nodes stay Infinity", "graph", { graph: treeGraph.DEFAULT_GRAPH, start: 0 }, treeGraph.graphDijkstra),
  alg("graph-cycle", "graphs", "Cycle Detection", "Detects back-edges in undirected graph via DFS.", "Deadlock & dependency validation.", { best: "O(V+E)", average: "O(V+E)", worst: "O(V+E)" }, "O(V)", "Triangle -> true", "Tree -> false", "graph", { graph: treeGraph.DEFAULT_GRAPH }, treeGraph.graphCycleDetection),
  alg("graph-topo", "graphs", "Topological Sort (Kahn's)", "Orders DAG vertices with in-degree 0 first.", "Build systems & task scheduling.", { best: "O(V+E)", average: "O(V+E)", worst: "O(V+E)" }, "O(V)", "DAG -> [0,1,2,3]", "Cycle prevents full order", "graph", { graph: { nodes: [0, 1, 2, 3], edges: [[0, 1, 1], [0, 2, 1], [1, 3, 1], [2, 3, 1]] } }, treeGraph.graphTopologicalSort),
  alg("graph-mst", "graphs", "Minimum Spanning Tree (Kruskal)", "Selects lowest-weight cycle-free edges via DSU.", "Minimum network wiring cost.", { best: "O(E log E)", average: "O(E log E)", worst: "O(E log E)" }, "O(V)", "5-node graph -> MST cost", "Disconnected graph forms forest", "graph", { graph: treeGraph.DEFAULT_GRAPH }, treeGraph.graphMstKruskal),

  // 11. Dynamic Programming
  alg("dp-memo", "dp", "Fibonacci Memoization", "Top-down recursion caching subproblem answers.", "Eliminates O(2^n) recomputation.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(n)", "fib(6) = 8", "n = 0, n = 1", "number", { n: 6 }, (inp) => recDp.dpFibonacci({ ...inp, memoized: true })),
  alg("dp-tab", "dp", "Fibonacci Tabulation", "Bottom-up iterative DP table.", "Avoids recursion stack overhead.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(n)", "dp[6] = 8", "n = 0, n = 1", "number", { n: 6 }, (inp) => recDp.dpFibonacci({ ...inp, memoized: false })),
  alg("dp-stairs", "dp", "Climbing Stairs", "Counts ways to reach step n (1 or 2 steps).", "Introduces linear DP recurrence.", { best: "O(n)", average: "O(n)", worst: "O(n)" }, "O(n)", "n=5 -> 8 ways", "n = 1", "number", { n: 5 }, recDp.dpClimbingStairs),
  alg("dp-knapsack", "dp", "0/1 Knapsack", "Maximizes value within weight capacity.", "Resource allocation.", { best: "O(n*W)", average: "O(n*W)", worst: "O(n*W)" }, "O(W)", "cap=4 -> 35", "Zero capacity", "number", { n: 4, capacity: 4 }, (inp) => recDp.dpKnapsack01({ capacity: inp.n ?? inp.capacity })),
  alg("dp-lcs", "dp", "Longest Common Subsequence", "Finds longest shared subsequence between two strings.", "Diff tools & bioinformatics.", { best: "O(m*n)", average: "O(m*n)", worst: "O(m*n)" }, "O(m*n)", "ABCBDAB & BDCABA -> 4", "Empty string -> 0", "string-pattern", { text: "ABCBDAB", pattern: "BDCABA" }, recDp.dpLcs),
  alg("dp-coin", "dp", "Coin Change (Min Coins)", "Computes fewest coins to form target amount.", "Unbounded knapsack DP.", { best: "O(n*A)", average: "O(n*A)", worst: "O(n*A)" }, "O(A)", "coins [1,2,5], amt 11 -> 3", "Unreachable amount -> -1", "number", { n: 11 }, (inp) => recDp.dpCoinChange({ amount: inp.n })),
];

export const getAlgorithmsByCategory = (categoryKey) =>
  DSA_ALGORITHMS.filter((a) => a.category === categoryKey);

export const getAlgorithmById = (algoId) =>
  DSA_ALGORITHMS.find((a) => a.id === algoId) || DSA_ALGORITHMS[0];

export const generateAlgorithmSteps = (algoId, rawInput) => {
  const algo = getAlgorithmById(algoId);
  const input = { ...algo.defaultInput, ...(rawInput || {}) };
  return algo.run(input);
};
