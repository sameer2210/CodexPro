export const parseNumberArray = (raw, maxLen = 20) => {
  if (Array.isArray(raw)) {
    return raw.slice(0, maxLen).map(Number).filter((n) => !Number.isNaN(n));
  }
  const str = String(raw ?? "").trim();
  if (!str) return [];
  const parts = str
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, maxLen)
    .map(Number);
  if (parts.some((n) => Number.isNaN(n))) {
    throw new Error("Array must contain valid numbers separated by commas or spaces.");
  }
  return parts;
};

const step = (arr, extra = {}) => ({
  kind: "array",
  data: [...arr],
  activeIndices: [],
  comparingIndices: [],
  visitedIndices: [],
  swappedIndices: [],
  operation: "step",
  result: null,
  explanation: "",
  ...extra,
});

export const arrayTraversal = ({ array }) => {
  const arr = parseNumberArray(array);
  if (arr.length === 0) return [step([], { operation: "done", explanation: "Array is empty; nothing to traverse." })];
  const steps = [];
  const visited = [];
  for (let i = 0; i < arr.length; i++) {
    visited.push(i);
    steps.push(
      step(arr, {
        operation: "visit",
        activeIndices: [i],
        visitedIndices: [...visited],
        result: arr[i],
        explanation: `Visit index ${i} with value ${arr[i]}.`,
      }),
    );
  }
  steps.push(step(arr, { operation: "done", visitedIndices: visited, result: arr, explanation: "Traversal complete." }));
  return steps;
};

export const arrayInsert = ({ array, value = 99, index = 0 }) => {
  const arr = parseNumberArray(array);
  const val = Number(value);
  const idx = Number(index);
  if (Number.isNaN(val)) throw new Error("Insert value must be a valid number.");
  if (Number.isNaN(idx) || idx < 0 || idx > arr.length) {
    throw new Error(`Insert index must be between 0 and ${arr.length}.`);
  }
  const working = [...arr];
  const steps = [step(working, { operation: "start", explanation: `Preparing to insert ${val} at index ${idx}.` })];
  working.push(null);
  for (let i = working.length - 1; i > idx; i--) {
    working[i] = working[i - 1];
    steps.push(
      step(working, {
        operation: "shift",
        activeIndices: [i],
        comparingIndices: [i - 1],
        explanation: `Shift element ${working[i]} right from index ${i - 1} to ${i}.`,
      }),
    );
  }
  working[idx] = val;
  steps.push(
    step(working, {
      operation: "insert",
      activeIndices: [idx],
      result: working,
      explanation: `Inserted ${val} at index ${idx}.`,
    }),
  );
  return steps;
};

export const arrayDelete = ({ array, index = 0 }) => {
  const arr = parseNumberArray(array);
  if (arr.length === 0) return [step([], { operation: "done", explanation: "Cannot delete from an empty array." })];
  const idx = Number(index);
  if (Number.isNaN(idx) || idx < 0 || idx >= arr.length) {
    throw new Error(`Delete index must be between 0 and ${arr.length - 1}.`);
  }
  const working = [...arr];
  const removed = working[idx];
  const steps = [
    step(working, {
      operation: "visit",
      activeIndices: [idx],
      explanation: `Targeting element ${removed} at index ${idx} for deletion.`,
    }),
  ];
  for (let i = idx; i < working.length - 1; i++) {
    working[i] = working[i + 1];
    steps.push(
      step(working, {
        operation: "shift",
        activeIndices: [i],
        comparingIndices: [i + 1],
        explanation: `Shift ${working[i]} left from index ${i + 1} to ${i}.`,
      }),
    );
  }
  working.pop();
  steps.push(
    step(working, {
      operation: "delete",
      result: removed,
      explanation: `Deleted ${removed}; new length is ${working.length}.`,
    }),
  );
  return steps;
};

export const linearSearch = ({ array, target = 8 }) => {
  const arr = parseNumberArray(array);
  const tgt = Number(target);
  if (Number.isNaN(tgt)) throw new Error("Search target must be a valid number.");
  if (arr.length === 0) return [step([], { operation: "done", result: -1, explanation: "Empty array: target not found (-1)." })];
  const steps = [];
  const visited = [];
  for (let i = 0; i < arr.length; i++) {
    visited.push(i);
    const match = arr[i] === tgt;
    steps.push(
      step(arr, {
        operation: match ? "found" : "compare",
        activeIndices: [i],
        visitedIndices: [...visited],
        result: match ? i : null,
        explanation: match
          ? `Found ${tgt} at index ${i}!`
          : `Compare arr[${i}] = ${arr[i]} with target ${tgt} — not a match.`,
      }),
    );
    if (match) return steps;
  }
  steps.push(
    step(arr, {
      operation: "done",
      visitedIndices: visited,
      result: -1,
      explanation: `Target ${tgt} not found in array (return -1).`,
    }),
  );
  return steps;
};

export const binarySearch = ({ array, target = 8 }) => {
  const arr = parseNumberArray(array).sort((a, b) => a - b);
  const tgt = Number(target);
  if (Number.isNaN(tgt)) throw new Error("Search target must be a valid number.");
  if (arr.length === 0) return [step([], { operation: "done", result: -1, explanation: "Empty array: target not found (-1)." })];
  const steps = [
    step(arr, {
      operation: "start",
      explanation: `Sorted array for Binary Search. Searching for ${tgt}.`,
    }),
  ];
  let left = 0;
  let right = arr.length - 1;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    steps.push(
      step(arr, {
        operation: "compare",
        activeIndices: [mid],
        comparingIndices: [left, right],
        explanation: `left=${left}, right=${right}, mid=${mid} (value=${arr[mid]}).`,
      }),
    );
    if (arr[mid] === tgt) {
      steps.push(
        step(arr, {
          operation: "found",
          activeIndices: [mid],
          result: mid,
          explanation: `Found ${tgt} at index ${mid}!`,
        }),
      );
      return steps;
    }
    if (arr[mid] < tgt) {
      left = mid + 1;
    } else {
      right = mid - 1;
    }
  }
  steps.push(
    step(arr, {
      operation: "done",
      result: -1,
      explanation: `${tgt} not found (left > right). Return -1.`,
    }),
  );
  return steps;
};

export const twoPointers = ({ array, target = 10 }) => {
  const arr = parseNumberArray(array).sort((a, b) => a - b);
  const tgt = Number(target);
  if (Number.isNaN(tgt)) throw new Error("Target sum must be a valid number.");
  if (arr.length < 2) {
    return [step(arr, { operation: "done", result: null, explanation: "Need at least 2 elements for Two Pointers pair sum." })];
  }
  const steps = [];
  let l = 0;
  let r = arr.length - 1;
  while (l < r) {
    const sum = arr[l] + arr[r];
    const match = sum === tgt;
    steps.push(
      step(arr, {
        operation: match ? "found" : "compare",
        activeIndices: [l, r],
        result: match ? [l, r] : sum,
        explanation: `arr[${l}](${arr[l]}) + arr[${r}](${arr[r]}) = ${sum} vs target ${tgt}.`,
      }),
    );
    if (match) return steps;
    if (sum < tgt) l++;
    else r--;
  }
  steps.push(step(arr, { operation: "done", result: null, explanation: `No pair sums to ${tgt}.` }));
  return steps;
};

export const slidingWindow = ({ array, windowSize = 3 }) => {
  const arr = parseNumberArray(array);
  const k = Number(windowSize);
  if (Number.isNaN(k) || k <= 0) throw new Error("Window size k must be >= 1.");
  if (arr.length < k) {
    return [step(arr, { operation: "done", result: null, explanation: `Array length (${arr.length}) is smaller than window size (${k}).` })];
  }
  const steps = [];
  let winSum = 0;
  for (let i = 0; i < k; i++) winSum += arr[i];
  let maxSum = winSum;
  steps.push(
    step(arr, {
      operation: "visit",
      activeIndices: Array.from({ length: k }, (_, i) => i),
      result: maxSum,
      explanation: `Initial window [0..${k - 1}] sum = ${winSum}, max = ${maxSum}.`,
    }),
  );
  for (let i = k; i < arr.length; i++) {
    winSum += arr[i] - arr[i - k];
    maxSum = Math.max(maxSum, winSum);
    steps.push(
      step(arr, {
        operation: "visit",
        activeIndices: Array.from({ length: k }, (_, j) => i - k + 1 + j),
        result: maxSum,
        explanation: `Slide window to [${i - k + 1}..${i}]: sum = ${winSum}, max = ${maxSum}.`,
      }),
    );
  }
  steps.push(step(arr, { operation: "done", result: maxSum, explanation: `Maximum window sum of size ${k} is ${maxSum}.` }));
  return steps;
};

export const prefixSum = ({ array }) => {
  const arr = parseNumberArray(array);
  if (arr.length === 0) return [step([], { operation: "done", result: [], explanation: "Empty array." })];
  const prefix = new Array(arr.length).fill(0);
  const steps = [];
  for (let i = 0; i < arr.length; i++) {
    prefix[i] = (i > 0 ? prefix[i - 1] : 0) + arr[i];
    steps.push(
      step(prefix, {
        operation: "visit",
        activeIndices: [i],
        result: [...prefix],
        explanation: `prefix[${i}] = ${i > 0 ? `${prefix[i - 1]} + ` : ""}${arr[i]} = ${prefix[i]}.`,
      }),
    );
  }
  return steps;
};

export const bubbleSort = ({ array }) => {
  const arr = parseNumberArray(array);
  const working = [...arr];
  const steps = [step(working, { operation: "start", explanation: "Starting Bubble Sort." })];
  for (let i = 0; i < working.length - 1; i++) {
    for (let j = 0; j < working.length - i - 1; j++) {
      steps.push(
        step(working, {
          operation: "compare",
          comparingIndices: [j, j + 1],
          explanation: `Compare ${working[j]} and ${working[j + 1]}.`,
        }),
      );
      if (working[j] > working[j + 1]) {
        [working[j], working[j + 1]] = [working[j + 1], working[j]];
        steps.push(
          step(working, {
            operation: "swap",
            swappedIndices: [j, j + 1],
            explanation: `Swap ${working[j + 1]} and ${working[j]}.`,
          }),
        );
      }
    }
  }
  steps.push(step(working, { operation: "done", result: [...working], explanation: "Bubble Sort complete." }));
  return steps;
};

export const selectionSort = ({ array }) => {
  const working = [...parseNumberArray(array)];
  const steps = [step(working, { operation: "start", explanation: "Starting Selection Sort." })];
  for (let i = 0; i < working.length - 1; i++) {
    let minIdx = i;
    for (let j = i + 1; j < working.length; j++) {
      steps.push(
        step(working, {
          operation: "compare",
          activeIndices: [minIdx],
          comparingIndices: [j],
          explanation: `Compare candidate ${working[j]} with current min ${working[minIdx]}.`,
        }),
      );
      if (working[j] < working[minIdx]) minIdx = j;
    }
    if (minIdx !== i) {
      [working[i], working[minIdx]] = [working[minIdx], working[i]];
      steps.push(
        step(working, {
          operation: "swap",
          swappedIndices: [i, minIdx],
          explanation: `Swap minimum ${working[i]} into index ${i}.`,
        }),
      );
    }
  }
  steps.push(step(working, { operation: "done", result: [...working], explanation: "Selection Sort complete." }));
  return steps;
};

export const insertionSort = ({ array }) => {
  const working = [...parseNumberArray(array)];
  const steps = [step(working, { operation: "start", explanation: "Starting Insertion Sort." })];
  for (let i = 1; i < working.length; i++) {
    const key = working[i];
    let j = i - 1;
    steps.push(step(working, { operation: "visit", activeIndices: [i], explanation: `Pick key = ${key} at index ${i}.` }));
    while (j >= 0 && working[j] > key) {
      working[j + 1] = working[j];
      steps.push(
        step(working, {
          operation: "shift",
          comparingIndices: [j, j + 1],
          explanation: `Shift ${working[j]} right to index ${j + 1}.`,
        }),
      );
      j--;
    }
    working[j + 1] = key;
    steps.push(step(working, { operation: "insert", activeIndices: [j + 1], explanation: `Place key ${key} at index ${j + 1}.` }));
  }
  steps.push(step(working, { operation: "done", result: [...working], explanation: "Insertion Sort complete." }));
  return steps;
};

export const mergeSort = ({ array }) => {
  const working = [...parseNumberArray(array)];
  const steps = [step(working, { operation: "start", explanation: "Starting Merge Sort." })];
  const sort = (l, r) => {
    if (l >= r) return;
    const m = Math.floor((l + r) / 2);
    sort(l, m);
    sort(m + 1, r);
    const left = working.slice(l, m + 1);
    const right = working.slice(m + 1, r + 1);
    let i = 0, j = 0, k = l;
    while (i < left.length && j < right.length) {
      working[k++] = left[i] <= right[j] ? left[i++] : right[j++];
    }
    while (i < left.length) working[k++] = left[i++];
    while (j < right.length) working[k++] = right[j++];
    steps.push(
      step(working, {
        operation: "merge",
        activeIndices: Array.from({ length: r - l + 1 }, (_, idx) => l + idx),
        explanation: `Merged subarray [${l}..${r}].`,
      }),
    );
  };
  if (working.length > 0) sort(0, working.length - 1);
  steps.push(step(working, { operation: "done", result: [...working], explanation: "Merge Sort complete." }));
  return steps;
};

export const quickSort = ({ array }) => {
  const working = [...parseNumberArray(array)];
  const steps = [step(working, { operation: "start", explanation: "Starting Quick Sort." })];
  const partition = (low, high) => {
    const pivot = working[high];
    let i = low - 1;
    for (let j = low; j < high; j++) {
      steps.push(step(working, { operation: "compare", activeIndices: [high], comparingIndices: [j], explanation: `Compare ${working[j]} with pivot ${pivot}.` }));
      if (working[j] < pivot) {
        i++;
        [working[i], working[j]] = [working[j], working[i]];
        steps.push(step(working, { operation: "swap", swappedIndices: [i, j], explanation: `Swap ${working[i]} and ${working[j]}.` }));
      }
    }
    [working[i + 1], working[high]] = [working[high], working[i + 1]];
    steps.push(step(working, { operation: "swap", swappedIndices: [i + 1, high], explanation: `Place pivot ${pivot} at index ${i + 1}.` }));
    return i + 1;
  };
  const qs = (low, high) => {
    if (low < high) {
      const pi = partition(low, high);
      qs(low, pi - 1);
      qs(pi + 1, high);
    }
  };
  if (working.length > 0) qs(0, working.length - 1);
  steps.push(step(working, { operation: "done", result: [...working], explanation: "Quick Sort complete." }));
  return steps;
};

export const heapSort = ({ array }) => {
  const working = [...parseNumberArray(array)];
  const n = working.length;
  const steps = [step(working, { operation: "start", explanation: "Starting Heap Sort (build max-heap)." })];
  const heapify = (size, i) => {
    let largest = i;
    const l = 2 * i + 1;
    const r = 2 * i + 2;
    if (l < size && working[l] > working[largest]) largest = l;
    if (r < size && working[r] > working[largest]) largest = r;
    if (largest !== i) {
      [working[i], working[largest]] = [working[largest], working[i]];
      steps.push(step(working, { operation: "swap", swappedIndices: [i, largest], explanation: `Heapify swap index ${i} and ${largest}.` }));
      heapify(size, largest);
    }
  };
  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) heapify(n, i);
  for (let i = n - 1; i > 0; i--) {
    [working[0], working[i]] = [working[i], working[0]];
    steps.push(step(working, { operation: "swap", swappedIndices: [0, i], explanation: `Extract max ${working[i]} to index ${i}.` }));
    heapify(i, 0);
  }
  steps.push(step(working, { operation: "done", result: [...working], explanation: "Heap Sort complete." }));
  return steps;
};

// Strings
const strStep = (chars, extra = {}) => step(chars, { kind: "string", ...extra });

export const stringTraversal = ({ text = "CODEX" }) => {
  const chars = String(text || "").slice(0, 24).split("");
  if (chars.length === 0) return [strStep([], { operation: "done", explanation: "Empty string." })];
  const steps = [];
  const visited = [];
  for (let i = 0; i < chars.length; i++) {
    visited.push(i);
    steps.push(strStep(chars, { operation: "visit", activeIndices: [i], visitedIndices: [...visited], result: chars[i], explanation: `Visit char '${chars[i]}' at index ${i}.` }));
  }
  return steps;
};

export const stringReverse = ({ text = "CODEX" }) => {
  const chars = String(text || "").slice(0, 24).split("");
  const steps = [strStep(chars, { operation: "start", explanation: `Reversing "${chars.join("")}".` })];
  let l = 0, r = chars.length - 1;
  while (l < r) {
    [chars[l], chars[r]] = [chars[r], chars[l]];
    steps.push(strStep(chars, { operation: "swap", swappedIndices: [l, r], result: chars.join(""), explanation: `Swap indices ${l} and ${r} → "${chars.join("")}".` }));
    l++;
    r--;
  }
  steps.push(strStep(chars, { operation: "done", result: chars.join(""), explanation: `Reversed string: "${chars.join("")}".` }));
  return steps;
};

export const stringPalindrome = ({ text = "RACECAR" }) => {
  const raw = String(text || "").slice(0, 24);
  const chars = raw.split("");
  if (chars.length === 0) return [strStep([], { operation: "done", result: true, explanation: "Empty string is a palindrome." })];
  const steps = [];
  let l = 0, r = chars.length - 1;
  while (l < r) {
    const eq = chars[l] === chars[r];
    steps.push(strStep(chars, { operation: "compare", comparingIndices: [l, r], explanation: `Compare '${chars[l]}' (${l}) with '${chars[r]}' (${r}) — ${eq ? "match" : "mismatch"}.` }));
    if (!eq) {
      steps.push(strStep(chars, { operation: "done", result: false, explanation: `"${raw}" is NOT a palindrome.` }));
      return steps;
    }
    l++;
    r--;
  }
  steps.push(strStep(chars, { operation: "done", result: true, explanation: `"${raw}" IS a palindrome.` }));
  return steps;
};

export const stringCharFrequency = ({ text = "BANANA" }) => {
  const chars = String(text || "").slice(0, 24).split("");
  const freq = {};
  const steps = [];
  for (let i = 0; i < chars.length; i++) {
    freq[chars[i]] = (freq[chars[i]] || 0) + 1;
    steps.push(strStep(chars, { operation: "visit", activeIndices: [i], result: { ...freq }, explanation: `Count '${chars[i]}' → ${freq[chars[i]]}.` }));
  }
  steps.push(strStep(chars, { operation: "done", result: { ...freq }, explanation: `Frequency map: ${JSON.stringify(freq)}` }));
  return steps;
};

export const stringAnagram = ({ text = "LISTEN", pattern = "SILENT" }) => {
  const a = String(text || "").slice(0, 24);
  const b = String(pattern || "").slice(0, 24);
  const chars = a.split("");
  if (a.length !== b.length) {
    return [strStep(chars, { operation: "done", result: false, explanation: `Lengths differ (${a.length} vs ${b.length}): NOT anagrams.` })];
  }
  const counts = {};
  const steps = [];
  for (let i = 0; i < a.length; i++) {
    counts[a[i]] = (counts[a[i]] || 0) + 1;
    counts[b[i]] = (counts[b[i]] || 0) - 1;
    steps.push(strStep(chars, { operation: "visit", activeIndices: [i], result: { ...counts }, explanation: `Process '${a[i]}' (+1) and '${b[i]}' (-1).` }));
  }
  const isAnagram = Object.values(counts).every((c) => c === 0);
  steps.push(strStep(chars, { operation: "done", result: isAnagram, explanation: isAnagram ? `"${a}" and "${b}" ARE anagrams.` : `"${a}" and "${b}" are NOT anagrams.` }));
  return steps;
};

export const stringPatternMatch = ({ text = "ABABDABACDABABCABAB", pattern = "ABABC" }) => {
  const t = String(text || "").slice(0, 24);
  const p = String(pattern || "").slice(0, 12);
  const chars = t.split("");
  if (!p) throw new Error("Pattern cannot be empty.");
  const steps = [];
  for (let i = 0; i <= t.length - p.length; i++) {
    let j = 0;
    while (j < p.length && t[i + j] === p[j]) j++;
    const matched = j === p.length;
    steps.push(
      strStep(chars, {
        operation: matched ? "found" : "compare",
        activeIndices: Array.from({ length: p.length }, (_, k) => i + k),
        result: matched ? i : null,
        explanation: matched ? `Pattern "${p}" matched at index ${i}!` : `Window at index ${i} matched ${j}/${p.length} chars.`,
      }),
    );
    if (matched) return steps;
  }
  steps.push(strStep(chars, { operation: "done", result: -1, explanation: `Pattern "${p}" not found.` }));
  return steps;
};
