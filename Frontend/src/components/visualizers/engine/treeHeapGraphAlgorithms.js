import { parseNumberArray } from "./arrayStringAlgorithms";

const insertBst = (node, val) => {
  if (!node) return { value: val, left: null, right: null };
  if (val < node.value) return { ...node, left: insertBst(node.left, val) };
  if (val > node.value) return { ...node, right: insertBst(node.right, val) };
  return node;
};

const flattenTree = (node, list = [], depth = 0, pos = 0) => {
  if (!node) return list;
  list.push({ value: node.value, depth, pos });
  flattenTree(node.left, list, depth + 1, pos * 2);
  flattenTree(node.right, list, depth + 1, pos * 2 + 1);
  return list;
};

export const bstOperations = ({ array = [50, 30, 70, 20, 40, 60, 80], target = 40 }) => {
  const arr = parseNumberArray(array);
  const tgt = Number(target);
  let root = null;
  const steps = [];
  for (const val of arr) {
    root = insertBst(root, val);
    steps.push({
      kind: "tree",
      data: flattenTree(root),
      operation: "insert",
      activeIndices: [val],
      result: flattenTree(root).map((n) => n.value),
      explanation: `Insert ${val} into BST.`,
    });
  }
  if (!Number.isNaN(tgt) && root) {
    let cur = root;
    while (cur) {
      const found = cur.value === tgt;
      steps.push({
        kind: "tree",
        data: flattenTree(root),
        operation: found ? "found" : "compare",
        activeIndices: [cur.value],
        result: found,
        explanation: found ? `Found ${tgt} in BST!` : `Compare ${tgt} with ${cur.value}; go ${tgt < cur.value ? "left" : "right"}.`,
      });
      if (found) break;
      cur = tgt < cur.value ? cur.left : cur.right;
    }
  }
  return steps.length ? steps : [{ kind: "tree", data: [], operation: "done", activeIndices: [], result: [], explanation: "Empty tree." }];
};

export const treeTraversal = ({ array = [50, 30, 70, 20, 40], order = "inorder" }) => {
  const arr = parseNumberArray(array);
  let root = null;
  for (const v of arr) root = insertBst(root, v);
  const flat = flattenTree(root);
  if (!root) return [{ kind: "tree", data: [], operation: "done", activeIndices: [], result: [], explanation: "Empty tree." }];
  const visited = [];
  const steps = [];

  const visit = (val) => {
    visited.push(val);
    steps.push({
      kind: "tree",
      data: flat,
      operation: "visit",
      activeIndices: [val],
      visitedIndices: [...visited],
      result: [...visited],
      explanation: `${order.toUpperCase()} visit ${val} → [${visited.join(", ")}].`,
    });
  };

  const dfs = (n) => {
    if (!n) return;
    if (order === "preorder") visit(n.value);
    dfs(n.left);
    if (order === "inorder") visit(n.value);
    dfs(n.right);
    if (order === "postorder") visit(n.value);
  };

  if (order === "levelorder") {
    const q = [root];
    while (q.length) {
      const n = q.shift();
      visit(n.value);
      if (n.left) q.push(n.left);
      if (n.right) q.push(n.right);
    }
  } else {
    dfs(root);
  }
  return steps;
};

export const treeHeight = ({ array = [50, 30, 70, 20, 40] }) => {
  const arr = parseNumberArray(array);
  let root = null;
  for (const v of arr) root = insertBst(root, v);
  const flat = flattenTree(root);
  const height = (n) => (n ? 1 + Math.max(height(n.left), height(n.right)) : 0);
  const h = height(root);
  return [
    {
      kind: "tree",
      data: flat,
      operation: "done",
      activeIndices: flat.map((n) => n.value),
      result: h,
      explanation: `Tree height is ${h} levels.`,
    },
  ];
};

export const heapOps = ({ array = [10, 4, 15, 20, 2], isMax = false }) => {
  const arr = parseNumberArray(array);
  const heap = [];
  const steps = [];
  const cmp = (a, b) => (isMax ? a > b : a < b);

  for (const val of arr) {
    heap.push(val);
    let idx = heap.length - 1;
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (!cmp(heap[idx], heap[parent])) break;
      [heap[idx], heap[parent]] = [heap[parent], heap[idx]];
      idx = parent;
    }
    steps.push({
      kind: "array",
      data: [...heap],
      operation: "insert",
      activeIndices: [idx],
      result: [...heap],
      explanation: `Insert ${val} into ${isMax ? "Max" : "Min"} Heap → [${heap.join(", ")}].`,
    });
  }
  return steps.length ? steps : [{ kind: "array", data: [], operation: "done", activeIndices: [], result: [], explanation: "Empty heap." }];
};

export const trieOps = ({ words = ["code", "codex", "coder"], query = "cod" }) => {
  const list = Array.isArray(words) ? words : String(words || "").split(/[\s,]+/).filter(Boolean).slice(0, 10);
  const root = {};
  const steps = [];
  for (const w of list) {
    let node = root;
    for (const ch of w.toLowerCase()) {
      node[ch] = node[ch] || {};
      node = node[ch];
    }
    node.$ = true;
    steps.push({
      kind: "dp",
      data: list,
      operation: "insert",
      activeIndices: [],
      result: Object.keys(root),
      explanation: `Inserted "${w}" into Trie.`,
    });
  }
  let cur = root;
  const q = String(query || "").toLowerCase();
  let prefixFound = Boolean(q);
  for (const ch of q) {
    if (!cur[ch]) {
      prefixFound = false;
      break;
    }
    cur = cur[ch];
  }
  steps.push({
    kind: "dp",
    data: list,
    operation: prefixFound ? "found" : "done",
    activeIndices: [],
    result: prefixFound,
    explanation: `Prefix search "${q}": ${prefixFound ? "found" : "not found"}.`,
  });
  return steps;
};

export const DEFAULT_GRAPH = {
  nodes: [0, 1, 2, 3, 4],
  edges: [
    [0, 1, 4],
    [0, 2, 1],
    [2, 1, 2],
    [1, 3, 1],
    [2, 3, 5],
    [3, 4, 3],
  ],
};

const buildAdj = (nodes, edges, directed = false) => {
  const adj = new Map(nodes.map((n) => [n, []]));
  for (const [u, v, w = 1] of edges) {
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.has(v)) adj.set(v, []);
    adj.get(u).push({ to: v, weight: w });
    if (!directed) adj.get(v).push({ to: u, weight: w });
  }
  return adj;
};

export const graphBfs = ({ graph = DEFAULT_GRAPH, start = 0 }) => {
  const nodes = graph?.nodes || DEFAULT_GRAPH.nodes;
  const edges = graph?.edges || DEFAULT_GRAPH.edges;
  const adj = buildAdj(nodes, edges, false);
  const visited = new Set([start]);
  const q = [start];
  const order = [];
  const steps = [];
  while (q.length) {
    const u = q.shift();
    order.push(u);
    steps.push({
      kind: "graph",
      data: { nodes, edges },
      operation: "visit",
      activeIndices: [u],
      visitedIndices: [...order],
      result: [...order],
      explanation: `BFS visit node ${u} → [${order.join(", ")}].`,
    });
    for (const { to } of adj.get(u) || []) {
      if (!visited.has(to)) {
        visited.add(to);
        q.push(to);
      }
    }
  }
  return steps;
};

export const graphDfs = ({ graph = DEFAULT_GRAPH, start = 0 }) => {
  const nodes = graph?.nodes || DEFAULT_GRAPH.nodes;
  const edges = graph?.edges || DEFAULT_GRAPH.edges;
  const adj = buildAdj(nodes, edges, false);
  const visited = new Set();
  const order = [];
  const steps = [];
  const dfs = (u) => {
    visited.add(u);
    order.push(u);
    steps.push({
      kind: "graph",
      data: { nodes, edges },
      operation: "visit",
      activeIndices: [u],
      visitedIndices: [...order],
      result: [...order],
      explanation: `DFS visit node ${u} → [${order.join(", ")}].`,
    });
    for (const { to } of adj.get(u) || []) {
      if (!visited.has(to)) dfs(to);
    }
  };
  if (nodes.includes(start)) dfs(start);
  return steps;
};

export const graphConnectedComponents = ({ graph = { nodes: [0, 1, 2, 3, 4], edges: [[0, 1, 1], [2, 3, 1]] } }) => {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const adj = buildAdj(nodes, edges, false);
  const visited = new Set();
  const components = [];
  const steps = [];
  for (const n of nodes) {
    if (visited.has(n)) continue;
    const comp = [];
    const stack = [n];
    visited.add(n);
    while (stack.length) {
      const u = stack.pop();
      comp.push(u);
      for (const { to } of adj.get(u) || []) {
        if (!visited.has(to)) {
          visited.add(to);
          stack.push(to);
        }
      }
    }
    components.push(comp);
    steps.push({
      kind: "graph",
      data: { nodes, edges },
      operation: "visit",
      activeIndices: comp,
      visitedIndices: [...visited],
      result: components.length,
      explanation: `Discovered component #${components.length}: [${comp.join(", ")}].`,
    });
  }
  return steps;
};

export const graphDijkstra = ({ graph = DEFAULT_GRAPH, start = 0 }) => {
  const nodes = graph?.nodes || DEFAULT_GRAPH.nodes;
  const edges = graph?.edges || DEFAULT_GRAPH.edges;
  const adj = buildAdj(nodes, edges, false);
  const dist = Object.fromEntries(nodes.map((n) => [n, Infinity]));
  dist[start] = 0;
  const visited = new Set();
  const steps = [];
  while (visited.size < nodes.length) {
    let u = null;
    for (const n of nodes) {
      if (!visited.has(n) && (u === null || dist[n] < dist[u])) u = n;
    }
    if (u === null || dist[u] === Infinity) break;
    visited.add(u);
    for (const { to, weight } of adj.get(u) || []) {
      if (dist[u] + weight < dist[to]) dist[to] = dist[u] + weight;
    }
    steps.push({
      kind: "graph",
      data: { nodes, edges },
      operation: "visit",
      activeIndices: [u],
      visitedIndices: [...visited],
      result: { ...dist },
      explanation: `Relaxed edges from ${u}: distances = ${JSON.stringify(dist)}.`,
    });
  }
  return steps;
};

export const graphCycleDetection = ({ graph = DEFAULT_GRAPH }) => {
  const nodes = graph?.nodes || DEFAULT_GRAPH.nodes;
  const edges = graph?.edges || DEFAULT_GRAPH.edges;
  const adj = buildAdj(nodes, edges, false);
  const visited = new Set();
  const steps = [];
  const dfs = (u, parent) => {
    visited.add(u);
    steps.push({ kind: "graph", data: { nodes, edges }, operation: "visit", activeIndices: [u], visitedIndices: [...visited], explanation: `Checking node ${u} (parent=${parent}).` });
    for (const { to } of adj.get(u) || []) {
      if (!visited.has(to)) {
        if (dfs(to, u)) return true;
      } else if (to !== parent) {
        steps.push({ kind: "graph", data: { nodes, edges }, operation: "found", activeIndices: [u, to], result: true, explanation: `Cycle detected via back-edge ${u} - ${to}!` });
        return true;
      }
    }
    return false;
  };
  for (const n of nodes) {
    if (!visited.has(n) && dfs(n, -1)) return steps;
  }
  steps.push({ kind: "graph", data: { nodes, edges }, operation: "done", activeIndices: [], result: false, explanation: "No cycle detected." });
  return steps;
};

export const graphTopologicalSort = ({ graph = { nodes: [0, 1, 2, 3], edges: [[0, 1, 1], [0, 2, 1], [1, 3, 1], [2, 3, 1]] } }) => {
  const nodes = graph?.nodes || [];
  const edges = graph?.edges || [];
  const adj = buildAdj(nodes, edges, true);
  const indeg = Object.fromEntries(nodes.map((n) => [n, 0]));
  for (const [, v] of edges) indeg[v] = (indeg[v] || 0) + 1;
  const q = nodes.filter((n) => indeg[n] === 0);
  const order = [];
  const steps = [];
  while (q.length) {
    const u = q.shift();
    order.push(u);
    for (const { to } of adj.get(u) || []) {
      indeg[to]--;
      if (indeg[to] === 0) q.push(to);
    }
    steps.push({
      kind: "graph",
      data: { nodes, edges },
      operation: "visit",
      activeIndices: [u],
      visitedIndices: [...order],
      result: [...order],
      explanation: `Emit ${u} with in-degree 0 → [${order.join(", ")}].`,
    });
  }
  return steps;
};

export const graphMstKruskal = ({ graph = DEFAULT_GRAPH }) => {
  const nodes = graph?.nodes || DEFAULT_GRAPH.nodes;
  const edges = [...(graph?.edges || DEFAULT_GRAPH.edges)].sort((a, b) => (a[2] || 1) - (b[2] || 1));
  const parent = Object.fromEntries(nodes.map((n) => [n, n]));
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const mst = [];
  let cost = 0;
  const steps = [];
  for (const [u, v, w = 1] of edges) {
    const ru = find(u), rv = find(v);
    if (ru !== rv) {
      parent[ru] = rv;
      mst.push([u, v, w]);
      cost += w;
      steps.push({
        kind: "graph",
        data: { nodes, edges },
        operation: "insert",
        activeIndices: [u, v],
        result: { cost, edges: [...mst] },
        explanation: `Add edge (${u}-${v}, w=${w}) to MST. Total cost = ${cost}.`,
      });
    }
  }
  return steps;
};
