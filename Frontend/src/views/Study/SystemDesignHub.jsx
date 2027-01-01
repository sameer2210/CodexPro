import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import StudyLayout from "../../components/study/layout/StudyLayout";
import {
  StudyCard,
  StudyEmptyState,
  StudyErrorState,
} from "../../components/study/shared/StudyPrimitives";
import Badge from "../../components/ui/Badge";
import { fadeUpVariant } from "../../lib/motion";
import { notify } from "../../lib/notify";
import studyApi from "../../services/studyApi";

const EXTRA_BUILDING_BLOCKS = [
  { id: "extra-cdn", label: "Edge CDN", role: "Static & edge caching" },
  { id: "extra-queue", label: "Message Queue", role: "Async event buffering" },
  { id: "extra-cache", label: "Redis Cache", role: "Low-latency reads" },
];

const SystemDesignHub = () => {
  const [modules, setModules] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState(null);
  const [activeModule, setActiveModule] = useState(null);
  const [answers, setAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Interactive Architecture Lab (local practice)
  const [selectedPipeline, setSelectedPipeline] = useState([]);
  const [labFeedback, setLabFeedback] = useState(null);

  const loadModules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await studyApi.getSystemDesignModules();
      const list = res.modules || [];
      setModules(list);
      if (list.length > 0) {
        setSelectedSlug((prev) => prev || list[0].slug);
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || "Failed to load System Design modules",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadModules();
  }, [loadModules]);

  useEffect(() => {
    if (!selectedSlug) return;
    let cancelled = false;
    setQuizResult(null);
    setAnswers({});
    setSelectedPipeline([]);
    setLabFeedback(null);
    studyApi
      .getSystemDesignModule(selectedSlug)
      .then((res) => {
        if (!cancelled) setActiveModule(res.module || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedSlug]);

  const availableComponents = useMemo(() => {
    const targetNodes = activeModule?.diagramNodes || [];
    const seen = new Set(targetNodes.map((n) => n.label.toLowerCase()));
    const extras = EXTRA_BUILDING_BLOCKS.filter(
      (b) => !seen.has(b.label.toLowerCase()),
    );
    return [...targetNodes, ...extras];
  }, [activeModule]);

  const handleAddToPipeline = (node) => {
    if (selectedPipeline.some((n) => n.id === node.id)) return;
    setSelectedPipeline((prev) => [...prev, node]);
    setLabFeedback(null);
  };

  const handleRemoveFromPipeline = (nodeId) => {
    setSelectedPipeline((prev) => prev.filter((n) => n.id !== nodeId));
    setLabFeedback(null);
  };

  const handleValidateArchitecture = () => {
    const targetNodes = activeModule?.diagramNodes || [];
    if (targetNodes.length === 0) return;

    const targetLabels = targetNodes.map((n) => n.label);
    const chosenLabels = selectedPipeline.map((n) => n.label);
    const missing = targetLabels.filter((l) => !chosenLabels.includes(l));
    const exactOrder =
      chosenLabels.length === targetLabels.length &&
      targetLabels.every((l, idx) => chosenLabels[idx] === l);

    if (exactOrder) {
      setLabFeedback({
        passed: true,
        message: "Architecture flow matches the target request lifecycle.",
        hints: [],
      });
      return;
    }

    const hints = [];
    if (missing.length > 0) {
      hints.push(`Missing core components: ${missing.join(", ")}.`);
    } else {
      hints.push(
        `All core components are present, but check the request order: ${targetLabels.join(" → ")}.`,
      );
    }

    setLabFeedback({
      passed: false,
      message: "Architecture needs adjustment.",
      hints,
    });
  };

  const handleResetLab = () => {
    setSelectedPipeline([]);
    setLabFeedback(null);
  };

  const handleQuizSubmit = async (e) => {
    e.preventDefault();
    if (!activeModule?.slug) return;
    try {
      const res = await studyApi.submitSystemDesignQuiz(
        activeModule.slug,
        answers,
      );
      setQuizResult(res);
      notify(`Quiz scored ${res.score}/${res.total}`, "success");
      await loadModules();
    } catch (err) {
      notify(err?.response?.data?.message || "Quiz submission failed", "error");
    }
  };

  const handleBookmark = async () => {
    if (!activeModule?.slug) return;
    try {
      const res = await studyApi.toggleSystemDesignBookmark(activeModule.slug);
      setActiveModule((prev) =>
        prev ? { ...prev, progress: res.progress } : prev,
      );
    } catch (err) {
      notify(err?.response?.data?.message || "Bookmark failed", "error");
    }
  };

  return (
    <StudyLayout>
      <div className="max-w-[1400px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <span className="font-script text-2xl text-[var(--cx-text-secondary)] block leading-none mb-1">
              architecture &amp; scale
            </span>
            <h1 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-[var(--cx-text-primary)] flex items-center gap-2.5">
              <Layers className="w-6 h-6 text-[var(--cx-status-success)]" />
              <span>System Design</span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--cx-text-secondary)] mt-1">
              Architecture concepts, interactive pipeline builder, and concept checks.
            </p>
          </div>
          <Badge tone="sage">{modules.length} Modules</Badge>
        </div>

        {error && <StudyErrorState message={error} onRetry={loadModules} />}

        {loading ? (
          <div className="h-48 rounded-[16px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] animate-pulse" />
        ) : modules.length === 0 ? (
          <StudyEmptyState title="No System Design modules available" />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Topic Navigation */}
            <StudyCard className="lg:col-span-4 p-3 space-y-1">
              <div className="px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                Topics
              </div>
              {modules.map((m) => (
                <button
                  key={m.slug}
                  type="button"
                  onClick={() => setSelectedSlug(m.slug)}
                  className={`w-full px-3 py-2.5 rounded-[10px] text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    selectedSlug === m.slug
                      ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] font-medium border border-[var(--cx-border-subtle)]"
                      : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-bg-nav-hover)] hover:text-[var(--cx-text-primary)]"
                  }`}
                >
                  <span className="truncate">{m.title}</span>
                  {m.progress?.completed && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--cx-status-success)] shrink-0" />
                  )}
                </button>
              ))}
            </StudyCard>

            {/* Module Detail */}
            <motion.div
              key={activeModule?.slug || "empty"}
              variants={fadeUpVariant}
              initial="hidden"
              animate="visible"
              className="lg:col-span-8 space-y-5"
            >
              {activeModule && (
                <>
                  <StudyCard className="p-5 sm:p-6 space-y-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-status-info)] font-semibold">
                          {activeModule.category}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[var(--cx-text-primary)] mt-1">
                          {activeModule.title}
                        </h2>
                        <p className="text-xs sm:text-sm text-[var(--cx-text-secondary)] mt-1 leading-relaxed">
                          {activeModule.summary}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleBookmark}
                        aria-label="Bookmark module"
                        className={`p-2 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] hover:border-[var(--cx-border-strong)] transition-colors cursor-pointer ${
                          activeModule.progress?.bookmarked
                            ? "text-[var(--cx-status-warning)]"
                            : "text-[var(--cx-text-muted)]"
                        }`}
                      >
                        <Bookmark
                          className="w-4 h-4"
                          fill={
                            activeModule.progress?.bookmarked
                              ? "currentColor"
                              : "none"
                          }
                        />
                      </button>
                    </div>

                    {/* Reference Architecture Diagram */}
                    {(activeModule.diagramNodes || []).length > 0 && (
                      <div className="p-4 rounded-[14px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] space-y-3">
                        <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                          Reference Architecture Flow
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {activeModule.diagramNodes.map((n, i) => (
                            <div key={n.id} className="flex items-center gap-2">
                              <div className="px-3 py-2 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs shadow-[var(--cx-shadow-xs)]">
                                <div className="font-semibold text-[var(--cx-text-primary)]">
                                  {n.label}
                                </div>
                                <div className="text-[10px] text-[var(--cx-text-muted)]">
                                  {n.role}
                                </div>
                              </div>
                              {i < activeModule.diagramNodes.length - 1 && (
                                <ArrowRight className="w-3.5 h-3.5 text-[var(--cx-text-muted)]" />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Concept Sections */}
                    <div className="space-y-4">
                      {(activeModule.sections || []).map((sec, idx) => (
                        <div key={idx} className="space-y-1">
                          <h3 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                            {sec.heading}
                          </h3>
                          <p className="text-xs sm:text-sm text-[var(--cx-text-secondary)] leading-relaxed">
                            {sec.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  </StudyCard>

                  {/* Interactive Architecture Lab (Client-side Practice) */}
                  {(activeModule.diagramNodes || []).length > 0 && (
                    <StudyCard className="p-5 sm:p-6 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-[var(--cx-accent-coral)]" />
                            <h3 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                              Interactive Architecture Lab
                            </h3>
                          </div>
                          <p className="text-xs text-[var(--cx-text-secondary)] mt-0.5">
                            Build the request pipeline in order from available components (local practice).
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleResetLab}
                          className="px-3 py-1.5 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reset
                        </button>
                      </div>

                      {/* Component Palette */}
                      <div className="flex flex-wrap gap-2">
                        {availableComponents.map((comp) => {
                          const used = selectedPipeline.some(
                            (p) => p.id === comp.id,
                          );
                          return (
                            <button
                              key={comp.id}
                              type="button"
                              disabled={used}
                              onClick={() => handleAddToPipeline(comp)}
                              className="px-3 py-1.5 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] hover:border-[var(--cx-border-strong)] disabled:opacity-40 text-xs font-medium text-[var(--cx-text-primary)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{comp.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Pipeline Canvas */}
                      <div className="p-4 rounded-[14px] border border-dashed border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] min-h-[76px] flex flex-wrap items-center gap-2">
                        {selectedPipeline.length === 0 ? (
                          <span className="text-xs text-[var(--cx-text-muted)]">
                            Click components above to assemble your architecture flow...
                          </span>
                        ) : (
                          selectedPipeline.map((node, idx) => (
                            <div key={node.id} className="flex items-center gap-2">
                              <span className="px-3 py-1.5 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs font-medium text-[var(--cx-text-primary)] inline-flex items-center gap-2">
                                {node.label}
                                <button
                                  type="button"
                                  aria-label={`Remove ${node.label}`}
                                  onClick={() =>
                                    handleRemoveFromPipeline(node.id)
                                  }
                                  className="text-[var(--cx-text-muted)] hover:text-[var(--cx-status-error)] cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                              {idx < selectedPipeline.length - 1 && (
                                <ArrowRight className="w-3.5 h-3.5 text-[var(--cx-text-muted)]" />
                              )}
                            </div>
                          ))
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={handleValidateArchitecture}
                          disabled={selectedPipeline.length === 0}
                          className="h-9 px-4 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          Validate Architecture
                        </button>
                      </div>

                      {labFeedback && (
                        <div
                          role="status"
                          className={`p-3.5 rounded-[12px] border text-xs space-y-1 ${
                            labFeedback.passed
                              ? "border-[var(--cx-status-success)]/35 bg-[var(--cx-status-success)]/10 text-[var(--cx-text-primary)]"
                              : "border-[var(--cx-status-warning)]/35 bg-[var(--cx-status-warning)]/10 text-[var(--cx-text-primary)]"
                          }`}
                        >
                          <div className="font-semibold">
                            {labFeedback.message}
                          </div>
                          {labFeedback.hints.map((h, idx) => (
                            <p key={idx} className="text-[var(--cx-text-secondary)]">
                              {h}
                            </p>
                          ))}
                        </div>
                      )}
                    </StudyCard>
                  )}

                  {/* Concept Quiz (Backend Persisted) */}
                  {(activeModule.quiz || []).length > 0 && (
                    <StudyCard className="p-5 sm:p-6 space-y-4">
                      <h3 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                        Concept Check
                      </h3>
                      <form onSubmit={handleQuizSubmit} className="space-y-4">
                        {activeModule.quiz.map((q) => (
                          <div key={q.questionId} className="space-y-2">
                            <p className="text-xs sm:text-sm font-medium text-[var(--cx-text-primary)]">
                              {q.prompt}
                            </p>
                            <div className="space-y-1.5">
                              {q.options.map((opt, oIdx) => (
                                <label
                                  key={oIdx}
                                  className="flex items-center gap-2.5 px-3 py-2 rounded-[10px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] hover:border-[var(--cx-border-default)] text-xs text-[var(--cx-text-secondary)] cursor-pointer"
                                >
                                  <input
                                    type="radio"
                                    name={q.questionId}
                                    checked={answers[q.questionId] === oIdx}
                                    onChange={() =>
                                      setAnswers((prev) => ({
                                        ...prev,
                                        [q.questionId]: oIdx,
                                      }))
                                    }
                                  />
                                  <span>{opt}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        ))}
                        <button
                          type="submit"
                          className="h-9 px-5 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium transition-colors cursor-pointer"
                        >
                          Check Answers
                        </button>
                      </form>

                      {quizResult && (
                        <div className="p-4 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-xs space-y-1.5">
                          <div className="font-semibold text-[var(--cx-status-success)]">
                            Score: {quizResult.score} / {quizResult.total}
                          </div>
                          {quizResult.results.map((r) => (
                            <div key={r.questionId} className="text-[var(--cx-text-secondary)]">
                              {r.correct ? "✓" : "✗"} {r.explanation}
                            </div>
                          ))}
                        </div>
                      )}
                    </StudyCard>
                  )}
                </>
              )}
            </motion.div>
          </div>
        )}
      </div>
    </StudyLayout>
  );
};

export default SystemDesignHub;
