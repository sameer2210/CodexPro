import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import Navbar from "../layout/Navbar";
import {
  DSA_CATEGORIES,
  generateAlgorithmSteps,
  getAlgorithmById,
  getAlgorithmsByCategory,
} from "../visualizers/engine/catalog";

const StepStage = ({ step }) => {
  if (!step) return null;

  if (step.kind === "array" || step.kind === "string" || step.kind === "stack" || step.kind === "queue") {
    const items = Array.isArray(step.data) ? step.data : [];
    return (
      <div className="flex flex-wrap gap-2 items-center justify-center py-6">
        {items.length === 0 ? (
          <p className="text-sm text-slate-400">Empty structure</p>
        ) : (
          items.map((val, idx) => {
            const isSwapped = step.swappedIndices?.includes(idx);
            const isActive = step.activeIndices?.includes(idx);
            const isComparing = step.comparingIndices?.includes(idx);
            const isVisited = step.visitedIndices?.includes(idx);
            let cls = "border-slate-600 bg-slate-800 text-white";
            if (isSwapped) cls = "border-rose-400 bg-rose-500/30 text-rose-200";
            else if (isActive) cls = "border-cyan-400 bg-cyan-500/30 text-cyan-200";
            else if (isComparing) cls = "border-amber-400 bg-amber-500/30 text-amber-200";
            else if (isVisited) cls = "border-emerald-400 bg-emerald-500/20 text-emerald-200";
            return (
              <div
                key={idx}
                className={`min-w-[48px] px-3 py-2 rounded-lg border-2 text-center font-mono ${cls}`}
              >
                <div className="text-sm font-bold">{val === null ? "∅" : String(val)}</div>
                <div className="text-[10px] opacity-60">{idx}</div>
              </div>
            );
          })
        )}
      </div>
    );
  }

  if (step.kind === "linkedlist") {
    const nodes = step.data?.nodes || [];
    return (
      <div className="flex flex-wrap items-center justify-center gap-2 py-6">
        {nodes.length === 0 ? (
          <p className="text-sm text-slate-400">Empty Linked List</p>
        ) : (
          nodes.map((n, idx) => (
            <div key={n.id ?? idx} className="flex items-center gap-2">
              <div
                className={`px-4 py-2 rounded-lg border-2 font-mono text-sm font-bold ${
                  step.activeIndices?.includes(idx)
                    ? "border-cyan-400 bg-cyan-500/25"
                    : "border-slate-600 bg-slate-800"
                }`}
              >
                {n.value}
              </div>
              {idx < nodes.length - 1 && (
                <span className="text-cyan-400 font-mono">
                  {step.data?.doubly ? "⇄" : "→"}
                </span>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  if (step.kind === "tree") {
    const nodes = Array.isArray(step.data) ? step.data : [];
    return (
      <div className="flex flex-wrap gap-2 justify-center py-6">
        {nodes.map((n, idx) => (
          <div
            key={idx}
            className={`px-3 py-2 rounded-full border-2 font-mono text-xs font-bold ${
              step.activeIndices?.includes(n.value)
                ? "border-cyan-400 bg-cyan-500/30"
                : step.visitedIndices?.includes(n.value)
                  ? "border-emerald-400 bg-emerald-500/20"
                  : "border-slate-600 bg-slate-800"
            }`}
          >
            {n.value} <span className="opacity-50">(d{n.depth})</span>
          </div>
        ))}
      </div>
    );
  }

  if (step.kind === "graph") {
    const nodes = step.data?.nodes || [];
    const edges = step.data?.edges || [];
    return (
      <div className="space-y-4 py-4">
        <div className="flex flex-wrap gap-2 justify-center">
          {nodes.map((n) => (
            <div
              key={n}
              className={`w-10 h-10 rounded-full border-2 flex items-center justify-center font-mono text-sm font-bold ${
                step.activeIndices?.includes(n)
                  ? "border-cyan-400 bg-cyan-500/30"
                  : step.visitedIndices?.includes(n)
                    ? "border-emerald-400 bg-emerald-500/20"
                    : "border-slate-600 bg-slate-800"
              }`}
            >
              {n}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 justify-center text-xs font-mono text-slate-300">
          {edges.map(([u, v, w], idx) => (
            <span key={idx} className="px-2 py-1 rounded bg-slate-800 border border-slate-700">
              {u} — {v} {w !== undefined ? `(w:${w})` : ""}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="py-4 px-3 rounded-lg bg-slate-900/70 font-mono text-xs text-cyan-200 overflow-x-auto">
      <pre>{JSON.stringify(step.data, null, 2)}</pre>
    </div>
  );
};

export const DSAVisualizer = () => {
  const [selectedCategory, setSelectedCategory] = useState("arrays");
  const categoryAlgorithms = useMemo(
    () => getAlgorithmsByCategory(selectedCategory),
    [selectedCategory],
  );
  const [selectedAlgoId, setSelectedAlgoId] = useState(
    categoryAlgorithms[0]?.id || "arr-traversal",
  );
  const algo = useMemo(() => getAlgorithmById(selectedAlgoId), [selectedAlgoId]);

  const [inputState, setInputState] = useState(() => ({ ...algo.defaultInput }));
  const [steps, setSteps] = useState(() =>
    generateAlgorithmSteps(algo.id, algo.defaultInput),
  );
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(600);
  const [inputError, setInputError] = useState(null);
  const timerRef = useRef(null);

  // Stop timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Deterministic playback tick
  useEffect(() => {
    if (!isPlaying) return undefined;
    if (currentStep >= steps.length - 1) {
      setIsPlaying(false);
      return undefined;
    }
    timerRef.current = setTimeout(() => {
      setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1));
    }, speed);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [isPlaying, currentStep, steps.length, speed]);

  const handleSelectCategory = (catKey) => {
    setIsPlaying(false);
    setSelectedCategory(catKey);
    const list = getAlgorithmsByCategory(catKey);
    if (list[0]) {
      setSelectedAlgoId(list[0].id);
      setInputState({ ...list[0].defaultInput });
      setInputError(null);
      setSteps(generateAlgorithmSteps(list[0].id, list[0].defaultInput));
      setCurrentStep(0);
    }
  };

  const handleSelectAlgorithm = (algoId) => {
    setIsPlaying(false);
    const nextAlgo = getAlgorithmById(algoId);
    setSelectedAlgoId(nextAlgo.id);
    setInputState({ ...nextAlgo.defaultInput });
    setInputError(null);
    setSteps(generateAlgorithmSteps(nextAlgo.id, nextAlgo.defaultInput));
    setCurrentStep(0);
  };

  const handleRunWithInput = (nextInput = inputState) => {
    setIsPlaying(false);
    try {
      const nextSteps = generateAlgorithmSteps(algo.id, nextInput);
      setInputError(null);
      setSteps(nextSteps);
      setCurrentStep(0);
    } catch (err) {
      setInputError(err?.message || "Invalid input");
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    const resetInput = { ...algo.defaultInput };
    setInputState(resetInput);
    setInputError(null);
    setSteps(generateAlgorithmSteps(algo.id, resetInput));
    setCurrentStep(0);
  };

  const activeStep = steps[currentStep] || steps[0];
  const progressPct =
    steps.length > 1 ? Math.round((currentStep / (steps.length - 1)) * 100) : 100;

  return (
    <div className="min-h-screen bg-[#0B0E11] text-white">
      <Navbar />
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-cyan-400">
              Interactive DSA Learning Engine
            </p>
            <h1 className="text-2xl sm:text-3xl font-black mt-1">
              Data Structures & Algorithms Visualizer
            </h1>
          </div>
        </header>

        {/* 11 Category Tabs */}
        <div className="flex flex-wrap gap-2 bg-slate-900/90 p-2 rounded-xl border border-slate-800">
          {DSA_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => handleSelectCategory(cat.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedCategory === cat.key
                  ? "bg-cyan-400 text-slate-950 font-bold"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Algorithm Selector */}
        <div className="flex flex-wrap gap-2">
          {categoryAlgorithms.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectAlgorithm(item.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                selectedAlgoId === item.id
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
              }`}
            >
              {item.title}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Visualization & Controls */}
          <div className="lg:col-span-8 space-y-4">
            {/* Input Bar */}
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="flex flex-wrap gap-3 items-end">
                {"array" in inputState && (
                  <label className="flex-1 min-w-[180px] text-xs space-y-1">
                    <span className="text-slate-400">Array (comma-separated)</span>
                    <input
                      aria-label="Array input"
                      type="text"
                      value={inputState.array ?? ""}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, array: e.target.value }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono"
                    />
                  </label>
                )}
                {"text" in inputState && (
                  <label className="flex-1 min-w-[160px] text-xs space-y-1">
                    <span className="text-slate-400">Text</span>
                    <input
                      aria-label="Text input"
                      type="text"
                      value={inputState.text ?? ""}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, text: e.target.value }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono"
                    />
                  </label>
                )}
                {"pattern" in inputState && (
                  <label className="w-40 text-xs space-y-1">
                    <span className="text-slate-400">Pattern / Compare</span>
                    <input
                      aria-label="Pattern input"
                      type="text"
                      value={inputState.pattern ?? ""}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, pattern: e.target.value }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono"
                    />
                  </label>
                )}
                {"target" in inputState && (
                  <label className="w-28 text-xs space-y-1">
                    <span className="text-slate-400">Target</span>
                    <input
                      aria-label="Target input"
                      type="number"
                      value={inputState.target ?? 0}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, target: e.target.value }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono"
                    />
                  </label>
                )}
                {"value" in inputState && (
                  <label className="w-28 text-xs space-y-1">
                    <span className="text-slate-400">Value</span>
                    <input
                      aria-label="Value input"
                      type="number"
                      value={inputState.value ?? 0}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, value: e.target.value }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono"
                    />
                  </label>
                )}
                {"index" in inputState && (
                  <label className="w-24 text-xs space-y-1">
                    <span className="text-slate-400">Index</span>
                    <input
                      aria-label="Index input"
                      type="number"
                      value={inputState.index ?? 0}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, index: e.target.value }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono"
                    />
                  </label>
                )}
                {"n" in inputState && (
                  <label className="w-24 text-xs space-y-1">
                    <span className="text-slate-400">N</span>
                    <input
                      aria-label="N input"
                      type="number"
                      value={inputState.n ?? 4}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, n: e.target.value }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-mono"
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => handleRunWithInput()}
                  className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 text-xs font-bold uppercase"
                >
                  Apply Input
                </button>
              </div>
              {inputError && (
                <p role="alert" className="text-xs text-rose-400">
                  {inputError}
                </p>
              )}
            </div>

            {/* Stage */}
            <div className="p-6 rounded-xl bg-slate-900 border border-slate-800 min-h-[240px] flex flex-col justify-between">
              <StepStage step={activeStep} />

              <div className="pt-4 border-t border-slate-800 space-y-2">
                <p className="text-sm text-cyan-200 font-medium">
                  {activeStep?.explanation}
                </p>
                {activeStep?.result !== null && activeStep?.result !== undefined && (
                  <p className="text-xs font-mono text-emerald-300">
                    Result: {JSON.stringify(activeStep.result)}
                  </p>
                )}
              </div>
            </div>

            {/* Playback Controls */}
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
              <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous Step"
                    disabled={currentStep <= 0}
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentStep((p) => Math.max(0, p - 1));
                    }}
                    className="p-2 rounded-lg bg-slate-800 disabled:opacity-40"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label={isPlaying ? "Pause" : "Play"}
                    onClick={() => setIsPlaying((p) => !p)}
                    className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{isPlaying ? "Pause" : "Play"}</span>
                  </button>

                  <button
                    type="button"
                    aria-label="Next Step"
                    disabled={currentStep >= steps.length - 1}
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentStep((p) => Math.min(steps.length - 1, p + 1));
                    }}
                    className="p-2 rounded-lg bg-slate-800 disabled:opacity-40"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label="Reset"
                    onClick={handleReset}
                    className="p-2 rounded-lg bg-slate-800"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <span data-testid="step-counter" className="font-mono text-slate-300">
                    Step {currentStep + 1} / {steps.length}
                  </span>
                  <label className="flex items-center gap-2">
                    <span className="text-slate-400">Speed</span>
                    <select
                      aria-label="Speed"
                      value={speed}
                      onChange={(e) => setSpeed(Number(e.target.value))}
                      className="px-2 py-1 rounded bg-slate-800 border border-slate-700"
                    >
                      <option value={1000}>0.5x</option>
                      <option value={600}>1x</option>
                      <option value={250}>2x</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Learning Info Panel */}
          <aside className="lg:col-span-4 p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-4 text-xs">
            <div>
              <h2 className="text-lg font-bold text-white">{algo.title}</h2>
              <p className="text-slate-300 mt-1">{algo.whatItDoes}</p>
            </div>
            <div>
              <h3 className="font-bold uppercase text-cyan-400">Why It Is Used</h3>
              <p className="text-slate-300 mt-1">{algo.whyUsed}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono">
              <div>Best: {algo.timeComplexity.best}</div>
              <div>Avg: {algo.timeComplexity.average}</div>
              <div>Worst: {algo.timeComplexity.worst}</div>
              <div>Space: {algo.spaceComplexity}</div>
            </div>
            <div>
              <h3 className="font-bold uppercase text-cyan-400">Example</h3>
              <p className="text-slate-300 font-mono mt-1">{algo.example}</p>
            </div>
            <div>
              <h3 className="font-bold uppercase text-cyan-400">Edge Cases</h3>
              <p className="text-slate-300 mt-1">{algo.edgeCases}</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default DSAVisualizer;
