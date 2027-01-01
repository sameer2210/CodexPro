import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { motion } from "framer-motion";
import Navbar from "../layout/Navbar";
import Badge from "../ui/Badge";
import { MOTION_DURATION, MOTION_EASE } from "../../lib/motion";
import {
  DSA_CATEGORIES,
  generateAlgorithmSteps,
  getAlgorithmById,
  getAlgorithmsByCategory,
} from "../visualizers/engine/catalog";

const StepStage = ({ step }) => {
  if (!step) return null;

  if (
    step.kind === "array" ||
    step.kind === "string" ||
    step.kind === "stack" ||
    step.kind === "queue"
  ) {
    const items = Array.isArray(step.data) ? step.data : [];
    return (
      <div className="flex flex-wrap gap-2.5 items-center justify-center py-6">
        {items.length === 0 ? (
          <p className="text-sm text-[var(--cx-text-muted)]">Empty structure</p>
        ) : (
          items.map((val, idx) => {
            const isSwapped = step.swappedIndices?.includes(idx);
            const isActive = step.activeIndices?.includes(idx);
            const isComparing = step.comparingIndices?.includes(idx);
            const isVisited = step.visitedIndices?.includes(idx);

            let style = {
              backgroundColor: "var(--cx-bg-elevated)",
              borderColor: "var(--cx-border-default)",
              color: "var(--cx-text-primary)",
            };
            if (isSwapped) {
              style = {
                backgroundColor: "var(--cx-accent-coral)",
                borderColor: "#0E0E10",
                color: "#0E0E10",
              };
            } else if (isActive) {
              style = {
                backgroundColor: "var(--cx-accent-sky)",
                borderColor: "#0E0E10",
                color: "#0E0E10",
              };
            } else if (isComparing) {
              style = {
                backgroundColor: "var(--cx-accent-amber)",
                borderColor: "#0E0E10",
                color: "#0E0E10",
              };
            } else if (isVisited) {
              style = {
                backgroundColor: "var(--cx-accent-lime)",
                borderColor: "#0E0E10",
                color: "#0E0E10",
              };
            }

            return (
              <motion.div
                key={idx}
                layout
                transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.snappy }}
                style={style}
                className="min-w-[52px] px-3 py-2.5 rounded-[12px] border text-center font-mono shadow-[var(--cx-shadow-xs)]"
              >
                <div className="text-sm font-bold">
                  {val === null ? "∅" : String(val)}
                </div>
                <div className="text-[10px] opacity-65 mt-0.5">{idx}</div>
              </motion.div>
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
          <p className="text-sm text-[var(--cx-text-muted)]">Empty Linked List</p>
        ) : (
          nodes.map((n, idx) => {
            const isActive = step.activeIndices?.includes(idx);
            return (
              <div key={n.id ?? idx} className="flex items-center gap-2">
                <div
                  className={`px-4 py-2 rounded-[10px] border font-mono text-sm font-bold transition-colors ${
                    isActive
                      ? "bg-[var(--cx-accent-sky)] text-black border-black/20"
                      : "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] border-[var(--cx-border-default)]"
                  }`}
                >
                  {n.value}
                </div>
                {idx < nodes.length - 1 && (
                  <span className="text-[var(--cx-text-muted)] font-mono">
                    {step.data?.doubly ? "⇄" : "→"}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    );
  }

  if (step.kind === "tree") {
    const nodes = Array.isArray(step.data) ? step.data : [];
    return (
      <div className="flex flex-wrap gap-2 justify-center py-6">
        {nodes.map((n, idx) => {
          const isActive = step.activeIndices?.includes(n.value);
          const isVisited = step.visitedIndices?.includes(n.value);
          return (
            <div
              key={idx}
              className={`px-3.5 py-2 rounded-full border font-mono text-xs font-bold transition-colors ${
                isActive
                  ? "bg-[var(--cx-accent-sky)] text-black border-black/20"
                  : isVisited
                    ? "bg-[var(--cx-accent-lime)] text-black border-black/20"
                    : "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] border-[var(--cx-border-default)]"
              }`}
            >
              {n.value} <span className="opacity-60">(d{n.depth})</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (step.kind === "graph") {
    const nodes = step.data?.nodes || [];
    const edges = step.data?.edges || [];
    return (
      <div className="space-y-4 py-4">
        <div className="flex flex-wrap gap-2.5 justify-center">
          {nodes.map((n) => {
            const isActive = step.activeIndices?.includes(n);
            const isVisited = step.visitedIndices?.includes(n);
            return (
              <div
                key={n}
                className={`w-10 h-10 rounded-full border flex items-center justify-center font-mono text-sm font-bold transition-colors ${
                  isActive
                    ? "bg-[var(--cx-accent-sky)] text-black border-black/20"
                    : isVisited
                      ? "bg-[var(--cx-accent-lime)] text-black border-black/20"
                      : "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] border-[var(--cx-border-default)]"
                }`}
              >
                {n}
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2 justify-center text-xs font-mono text-[var(--cx-text-secondary)]">
          {edges.map(([u, v, w], idx) => (
            <span
              key={idx}
              className="px-2.5 py-1 rounded-[8px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)]"
            >
              {u} — {v} {w !== undefined ? `(w:${w})` : ""}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="py-4 px-3 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] font-mono text-xs text-[var(--cx-text-primary)] overflow-x-auto">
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

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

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
    <div className="min-h-screen bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] transition-colors duration-200">
      <Navbar />
      <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[var(--cx-border-subtle)]">
          <div>
            <span className="font-script text-2xl text-[var(--cx-text-secondary)] block leading-none mb-1">
              interactive engine
            </span>
            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-[var(--cx-text-primary)]">
              Data Structures &amp; Algorithms Visualizer
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <Badge tone="sky">Active</Badge>
            <Badge tone="amber">Comparing</Badge>
            <Badge tone="coral">Swapped</Badge>
            <Badge tone="lime">Visited</Badge>
          </div>
        </header>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 bg-[var(--cx-bg-surface)] p-2 rounded-[14px] border border-[var(--cx-border-subtle)] shadow-[var(--cx-shadow-xs)]">
          {DSA_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => handleSelectCategory(cat.key)}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors cursor-pointer ${
                selectedCategory === cat.key
                  ? "bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)]"
                  : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-bg-nav-hover)] hover:text-[var(--cx-text-primary)]"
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
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                selectedAlgoId === item.id
                  ? "bg-[var(--cx-bg-nav-active)] border-[var(--cx-border-strong)] text-[var(--cx-text-primary)]"
                  : "border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-secondary)] hover:border-[var(--cx-border-strong)]"
              }`}
            >
              {item.title}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Visualization & Controls */}
          <div className="lg:col-span-8 space-y-4">
            {/* Input Bar */}
            <div className="p-4 rounded-[16px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] shadow-[var(--cx-shadow-card)] space-y-3">
              <div className="flex flex-wrap gap-3 items-end">
                {"array" in inputState && (
                  <label className="flex-1 min-w-[180px] text-xs space-y-1">
                    <span className="text-[var(--cx-text-secondary)] font-medium block">
                      Array (comma-separated)
                    </span>
                    <input
                      aria-label="Array input"
                      type="text"
                      value={inputState.array ?? ""}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, array: e.target.value }));
                      }}
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs font-mono text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                    />
                  </label>
                )}
                {"text" in inputState && (
                  <label className="flex-1 min-w-[160px] text-xs space-y-1">
                    <span className="text-[var(--cx-text-secondary)] font-medium block">
                      Text
                    </span>
                    <input
                      aria-label="Text input"
                      type="text"
                      value={inputState.text ?? ""}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, text: e.target.value }));
                      }}
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs font-mono text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                    />
                  </label>
                )}
                {"pattern" in inputState && (
                  <label className="w-40 text-xs space-y-1">
                    <span className="text-[var(--cx-text-secondary)] font-medium block">
                      Pattern / Compare
                    </span>
                    <input
                      aria-label="Pattern input"
                      type="text"
                      value={inputState.pattern ?? ""}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, pattern: e.target.value }));
                      }}
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs font-mono text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                    />
                  </label>
                )}
                {"target" in inputState && (
                  <label className="w-28 text-xs space-y-1">
                    <span className="text-[var(--cx-text-secondary)] font-medium block">
                      Target
                    </span>
                    <input
                      aria-label="Target input"
                      type="number"
                      value={inputState.target ?? 0}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, target: e.target.value }));
                      }}
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs font-mono text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                    />
                  </label>
                )}
                {"value" in inputState && (
                  <label className="w-28 text-xs space-y-1">
                    <span className="text-[var(--cx-text-secondary)] font-medium block">
                      Value
                    </span>
                    <input
                      aria-label="Value input"
                      type="number"
                      value={inputState.value ?? 0}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, value: e.target.value }));
                      }}
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs font-mono text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                    />
                  </label>
                )}
                {"index" in inputState && (
                  <label className="w-24 text-xs space-y-1">
                    <span className="text-[var(--cx-text-secondary)] font-medium block">
                      Index
                    </span>
                    <input
                      aria-label="Index input"
                      type="number"
                      value={inputState.index ?? 0}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, index: e.target.value }));
                      }}
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs font-mono text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                    />
                  </label>
                )}
                {"n" in inputState && (
                  <label className="w-24 text-xs space-y-1">
                    <span className="text-[var(--cx-text-secondary)] font-medium block">
                      N
                    </span>
                    <input
                      aria-label="N input"
                      type="number"
                      value={inputState.n ?? 4}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setInputState((p) => ({ ...p, n: e.target.value }));
                      }}
                      className="w-full h-9 px-3 rounded-[10px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs font-mono text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => handleRunWithInput()}
                  className="h-9 px-4 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium transition-colors cursor-pointer"
                >
                  Apply Input
                </button>
              </div>
              {inputError && (
                <p role="alert" className="text-xs text-[var(--cx-status-error)] font-medium">
                  {inputError}
                </p>
              )}
            </div>

            {/* Visualization Stage */}
            <div className="p-6 rounded-[18px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] shadow-[var(--cx-shadow-card)] min-h-[260px] flex flex-col justify-between">
              <StepStage step={activeStep} />

              <div className="pt-4 border-t border-[var(--cx-border-subtle)] space-y-2">
                <p className="text-sm text-[var(--cx-text-primary)] font-medium">
                  {activeStep?.explanation}
                </p>
                {activeStep?.result !== null && activeStep?.result !== undefined && (
                  <p className="text-xs font-mono text-[var(--cx-status-success)] font-medium">
                    Result: {JSON.stringify(activeStep.result)}
                  </p>
                )}
              </div>
            </div>

            {/* Playback Controls */}
            <div className="p-4 rounded-[16px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] shadow-[var(--cx-shadow-card)] space-y-3">
              <div className="w-full h-2 rounded-full bg-[var(--cx-bg-muted)] overflow-hidden">
                <div
                  className="h-full bg-[var(--cx-accent-lime)] transition-all duration-200"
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
                    className="p-2 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label={isPlaying ? "Pause" : "Play"}
                    onClick={() => setIsPlaying((p) => !p)}
                    className="h-9 px-4 rounded-full bg-[var(--cx-accent-lime)] text-black font-medium text-xs flex items-center gap-1.5 hover:brightness-95 transition-all cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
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
                    className="p-2 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label="Reset"
                    onClick={handleReset}
                    className="p-2 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-4 text-xs">
                  <span
                    data-testid="step-counter"
                    className="font-mono text-[var(--cx-text-secondary)]"
                  >
                    Step {currentStep + 1} / {steps.length}
                  </span>
                  <label className="flex items-center gap-2">
                    <span className="text-[var(--cx-text-muted)]">Speed</span>
                    <select
                      aria-label="Speed"
                      value={speed}
                      onChange={(e) => setSpeed(Number(e.target.value))}
                      className="h-8 px-2.5 rounded-[8px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-[var(--cx-text-primary)]"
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
          <aside className="lg:col-span-4 p-5 rounded-[18px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] shadow-[var(--cx-shadow-card)] space-y-4 text-xs">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                Algorithm Brief
              </span>
              <h2 className="text-lg font-medium tracking-[-0.02em] text-[var(--cx-text-primary)] mt-1">
                {algo.title}
              </h2>
              <p className="text-[var(--cx-text-secondary)] mt-1 leading-relaxed">
                {algo.whatItDoes}
              </p>
            </div>

            <div>
              <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                Why It Is Used
              </h3>
              <p className="text-[var(--cx-text-secondary)] mt-1 leading-relaxed">
                {algo.whyUsed}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 p-3 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] font-mono text-[11px]">
              <div>Best: {algo.timeComplexity.best}</div>
              <div>Avg: {algo.timeComplexity.average}</div>
              <div>Worst: {algo.timeComplexity.worst}</div>
              <div>Space: {algo.spaceComplexity}</div>
            </div>

            <div>
              <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                Example
              </h3>
              <p className="text-[var(--cx-text-primary)] font-mono mt-1">
                {algo.example}
              </p>
            </div>

            <div>
              <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                Edge Cases
              </h3>
              <p className="text-[var(--cx-text-secondary)] mt-1 leading-relaxed">
                {algo.edgeCases}
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default DSAVisualizer;
