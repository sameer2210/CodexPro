import { useCallback, useEffect, useState } from "react";
import { Bookmark, CheckCircle2, Layers } from "lucide-react";
import StudyLayout from "../../components/study/layout/StudyLayout";
import {
  StudyCard,
  StudyEmptyState,
  StudyErrorState,
} from "../../components/study/shared/StudyPrimitives";
import studyApi from "../../services/studyApi";
import { notify } from "../../lib/notify";

const SystemDesignHub = () => {
  const [modules, setModules] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState(null);
  const [activeModule, setActiveModule] = useState(null);
  const [answers, setAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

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
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#F4F4F5] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#22C55E]" />
              <span>System Design</span>
            </h1>
            <p className="text-xs text-[#A1A1AA]">
              Architecture concepts, interactive node diagrams, and concept checks.
            </p>
          </div>
        </div>

        {error && <StudyErrorState message={error} onRetry={loadModules} />}

        {loading ? (
          <div className="h-48 rounded-xl bg-[#141416] border border-[#232326] animate-pulse" />
        ) : modules.length === 0 ? (
          <StudyEmptyState title="No System Design modules available" />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Topic Navigation */}
            <StudyCard className="lg:col-span-4 p-3 space-y-1">
              {modules.map((m) => (
                <button
                  key={m.slug}
                  type="button"
                  onClick={() => setSelectedSlug(m.slug)}
                  className={`w-full px-3 py-2.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                    selectedSlug === m.slug
                      ? "bg-[#1C1C1F] text-[#F4F4F5] border border-[#232326]"
                      : "text-[#A1A1AA] hover:bg-[#0E0E10]"
                  }`}
                >
                  <span className="truncate font-medium">{m.title}</span>
                  {m.progress?.completed && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E] flex-shrink-0" />
                  )}
                </button>
              ))}
            </StudyCard>

            {/* Module Detail */}
            <div className="lg:col-span-8 space-y-5">
              {activeModule && (
                <>
                  <StudyCard className="p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-[#2563EB] font-semibold">
                          {activeModule.category}
                        </span>
                        <h2 className="text-xl font-bold text-[#F4F4F5] mt-0.5">
                          {activeModule.title}
                        </h2>
                        <p className="text-xs text-[#A1A1AA] mt-1">
                          {activeModule.summary}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleBookmark}
                        aria-label="Bookmark module"
                        className={`p-2 rounded-lg border border-[#232326] cursor-pointer ${
                          activeModule.progress?.bookmarked
                            ? "text-[#EAB308]"
                            : "text-[#71717A]"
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

                    {/* Architecture Diagram */}
                    {(activeModule.diagramNodes || []).length > 0 && (
                      <div className="p-4 rounded-xl bg-[#0A0A0B] border border-[#232326] space-y-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                          Architecture Flow
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {activeModule.diagramNodes.map((n, i) => (
                            <div key={n.id} className="flex items-center gap-2">
                              <div className="px-3 py-2 rounded-lg bg-[#141416] border border-[#232326] text-xs">
                                <div className="font-semibold text-[#F4F4F5]">
                                  {n.label}
                                </div>
                                <div className="text-[10px] text-[#71717A]">
                                  {n.role}
                                </div>
                              </div>
                              {i < activeModule.diagramNodes.length - 1 && (
                                <span className="text-[#2563EB] font-mono text-xs">
                                  →
                                </span>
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
                          <h3 className="text-sm font-semibold text-[#F4F4F5]">
                            {sec.heading}
                          </h3>
                          <p className="text-xs text-[#A1A1AA] leading-relaxed">
                            {sec.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  </StudyCard>

                  {/* Concept Quiz */}
                  {(activeModule.quiz || []).length > 0 && (
                    <StudyCard className="p-6 space-y-4">
                      <h3 className="text-sm font-semibold text-[#F4F4F5]">
                        Concept Check
                      </h3>
                      <form onSubmit={handleQuizSubmit} className="space-y-4">
                        {activeModule.quiz.map((q) => (
                          <div key={q.questionId} className="space-y-2">
                            <p className="text-xs font-medium text-[#F4F4F5]">
                              {q.prompt}
                            </p>
                            <div className="space-y-1.5">
                              {q.options.map((opt, oIdx) => (
                                <label
                                  key={oIdx}
                                  className="flex items-center gap-2 text-xs text-[#A1A1AA] cursor-pointer"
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
                          className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium cursor-pointer"
                        >
                          Check Answers
                        </button>
                      </form>

                      {quizResult && (
                        <div className="p-3 rounded-lg bg-[#0E0E10] border border-[#232326] text-xs space-y-1">
                          <div className="font-semibold text-[#22C55E]">
                            Score: {quizResult.score} / {quizResult.total}
                          </div>
                          {quizResult.results.map((r) => (
                            <div key={r.questionId} className="text-[#A1A1AA]">
                              {r.correct ? "✓" : "✗"} {r.explanation}
                            </div>
                          ))}
                        </div>
                      )}
                    </StudyCard>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </StudyLayout>
  );
};

export default SystemDesignHub;
