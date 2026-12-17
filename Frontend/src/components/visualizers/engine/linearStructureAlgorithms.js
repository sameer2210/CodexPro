import { parseNumberArray } from "./arrayStringAlgorithms";

export const linkedListOps = ({ array = [10, 20, 30], value = 25, doubly = false }) => {
  const arr = parseNumberArray(array);
  const val = Number(value);
  const kind = "linkedlist";
  const nodes = arr.map((v, i) => ({ id: i, value: v }));
  const steps = [
    {
      kind,
      data: { nodes: [...nodes], doubly, cycleTo: null },
      operation: "start",
      activeIndices: [],
      result: nodes.map((n) => n.value),
      explanation: `Initialized ${doubly ? "Doubly" : "Singly"} Linked List with ${nodes.length} nodes.`,
    },
  ];
  if (!Number.isNaN(val)) {
    const newNode = { id: nodes.length, value: val };
    const inserted = [...nodes, newNode];
    steps.push({
      kind,
      data: { nodes: inserted, doubly, cycleTo: null },
      operation: "insert",
      activeIndices: [inserted.length - 1],
      result: inserted.map((n) => n.value),
      explanation: `Inserted ${val} at tail.`,
    });
    const foundIdx = inserted.findIndex((n) => n.value === val);
    steps.push({
      kind,
      data: { nodes: inserted, doubly, cycleTo: null },
      operation: "found",
      activeIndices: [foundIdx],
      result: foundIdx,
      explanation: `Searched for ${val}: found at position ${foundIdx}.`,
    });
  }
  return steps;
};

export const linkedListReverse = ({ array = [1, 2, 3, 4] }) => {
  const arr = parseNumberArray(array);
  const nodes = arr.map((v, i) => ({ id: i, value: v }));
  const steps = [
    {
      kind: "linkedlist",
      data: { nodes: [...nodes], doubly: false, cycleTo: null },
      operation: "start",
      activeIndices: [],
      result: [...arr],
      explanation: "Starting iterative Linked List reversal.",
    },
  ];
  const reversed = [...nodes].reverse();
  for (let i = 0; i < nodes.length; i++) {
    steps.push({
      kind: "linkedlist",
      data: {
        nodes: [...reversed.slice(reversed.length - 1 - i), ...nodes.slice(i + 1)],
        doubly: false,
        cycleTo: null,
      },
      operation: "swap",
      activeIndices: [0],
      explanation: `Reverse pointer for node ${nodes[i].value}.`,
    });
  }
  steps.push({
    kind: "linkedlist",
    data: { nodes: reversed, doubly: false, cycleTo: null },
    operation: "done",
    activeIndices: [0],
    result: reversed.map((n) => n.value),
    explanation: `Reversed list: ${reversed.map((n) => n.value).join(" -> ")}.`,
  });
  return steps;
};

export const linkedListCycleDetection = ({ array = [3, 2, 0, -4], cycleIndex = 1 }) => {
  const arr = parseNumberArray(array);
  const nodes = arr.map((v, i) => ({ id: i, value: v }));
  const cIdx = Number(cycleIndex);
  const hasCycle = nodes.length > 0 && !Number.isNaN(cIdx) && cIdx >= 0 && cIdx < nodes.length;
  const steps = [];
  if (nodes.length === 0) {
    return [{ kind: "linkedlist", data: { nodes: [], doubly: false, cycleTo: null }, operation: "done", activeIndices: [], result: false, explanation: "Empty list has no cycle." }];
  }
  let slow = 0;
  let fast = 0;
  const nextIdx = (idx) => (idx + 1 < nodes.length ? idx + 1 : hasCycle ? cIdx : -1);
  for (let iter = 0; iter < nodes.length * 2 + 2; iter++) {
    slow = nextIdx(slow);
    const f1 = nextIdx(fast);
    fast = f1 === -1 ? -1 : nextIdx(f1);
    if (slow === -1 || fast === -1) {
      steps.push({
        kind: "linkedlist",
        data: { nodes, doubly: false, cycleTo: hasCycle ? cIdx : null },
        operation: "done",
        activeIndices: [],
        result: false,
        explanation: "Fast pointer reached null: No cycle detected.",
      });
      return steps;
    }
    const met = slow === fast;
    steps.push({
      kind: "linkedlist",
      data: { nodes, doubly: false, cycleTo: hasCycle ? cIdx : null },
      operation: met ? "found" : "compare",
      activeIndices: [slow, fast],
      result: met ? true : null,
      explanation: met
        ? `Slow and Fast pointers met at index ${slow} (value ${nodes[slow].value}): Cycle detected!`
        : `Slow at index ${slow}, Fast at index ${fast}.`,
    });
    if (met) return steps;
  }
  return steps;
};

export const stackOps = ({ array = [10, 20], value = 30 }) => {
  const stack = [...parseNumberArray(array)];
  const val = Number(value);
  const steps = [
    { kind: "stack", data: [...stack], operation: "start", activeIndices: stack.length ? [stack.length - 1] : [], result: stack[stack.length - 1] ?? null, explanation: `Initial stack (${stack.length} items).` },
  ];
  if (!Number.isNaN(val)) {
    stack.push(val);
    steps.push({ kind: "stack", data: [...stack], operation: "insert", activeIndices: [stack.length - 1], result: val, explanation: `push(${val}) → top is ${val}.` });
  }
  if (stack.length > 0) {
    steps.push({ kind: "stack", data: [...stack], operation: "visit", activeIndices: [stack.length - 1], result: stack[stack.length - 1], explanation: `peek() → ${stack[stack.length - 1]}.` });
    const popped = stack.pop();
    steps.push({ kind: "stack", data: [...stack], operation: "delete", activeIndices: stack.length ? [stack.length - 1] : [], result: popped, explanation: `pop() → removed ${popped}.` });
  }
  return steps;
};

export const balancedParentheses = ({ text = "({[]})" }) => {
  const s = String(text || "").slice(0, 24);
  const stack = [];
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const steps = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ("([{".includes(ch)) {
      stack.push(ch);
      steps.push({ kind: "stack", data: [...stack], operation: "insert", activeIndices: [stack.length - 1], explanation: `Push '${ch}' at index ${i}.` });
    } else if (")]}".includes(ch)) {
      if (stack.length === 0 || stack[stack.length - 1] !== pairs[ch]) {
        steps.push({ kind: "stack", data: [...stack], operation: "done", activeIndices: [], result: false, explanation: `Mismatch at '${ch}' (index ${i}): Unbalanced.` });
        return steps;
      }
      stack.pop();
      steps.push({ kind: "stack", data: [...stack], operation: "delete", activeIndices: stack.length ? [stack.length - 1] : [], explanation: `Matched '${ch}' with '${pairs[ch]}'.` });
    }
  }
  const balanced = stack.length === 0;
  steps.push({ kind: "stack", data: [...stack], operation: "done", activeIndices: [], result: balanced, explanation: balanced ? "All brackets balanced!" : "Remaining unclosed brackets: Unbalanced." });
  return steps;
};

export const nextGreaterElement = ({ array = [4, 5, 2, 25] }) => {
  const arr = parseNumberArray(array);
  const res = new Array(arr.length).fill(-1);
  const st = [];
  const steps = [];
  for (let i = 0; i < arr.length; i++) {
    while (st.length > 0 && arr[st[st.length - 1]] < arr[i]) {
      const idx = st.pop();
      res[idx] = arr[i];
      steps.push({ kind: "stack", data: st.map((k) => arr[k]), operation: "found", activeIndices: [], result: [...res], explanation: `NGE for ${arr[idx]} (index ${idx}) is ${arr[i]}.` });
    }
    st.push(i);
    steps.push({ kind: "stack", data: st.map((k) => arr[k]), operation: "insert", activeIndices: [st.length - 1], result: [...res], explanation: `Push index ${i} (${arr[i]}) onto monotonic stack.` });
  }
  steps.push({ kind: "stack", data: st.map((k) => arr[k]), operation: "done", activeIndices: [], result: [...res], explanation: `Next Greater Elements: [${res.join(", ")}].` });
  return steps;
};

export const queueOps = ({ array = [10, 20], value = 30, circular = false, deque = false }) => {
  const q = [...parseNumberArray(array)];
  const val = Number(value);
  const label = deque ? "Deque" : circular ? "Circular Queue" : "Queue";
  const steps = [
    { kind: "queue", data: [...q], operation: "start", activeIndices: q.length ? [0] : [], result: q[0] ?? null, explanation: `Initial ${label} (${q.length} items).` },
  ];
  if (!Number.isNaN(val)) {
    q.push(val);
    steps.push({ kind: "queue", data: [...q], operation: "insert", activeIndices: [q.length - 1], result: val, explanation: `Enqueue ${val} at rear.` });
    if (deque) {
      q.unshift(val + 1);
      steps.push({ kind: "queue", data: [...q], operation: "insert", activeIndices: [0], result: val + 1, explanation: `pushFront(${val + 1}) on Deque.` });
    }
  }
  if (q.length > 0) {
    const removed = q.shift();
    steps.push({ kind: "queue", data: [...q], operation: "delete", activeIndices: q.length ? [0] : [], result: removed, explanation: `Dequeue ${removed} from front.` });
  }
  return steps;
};
