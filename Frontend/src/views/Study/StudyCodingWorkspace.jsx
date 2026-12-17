import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Bookmark,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  History,
  Lightbulb,
  NotebookPen,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Wand2,
} from "lucide-react";
import StudyLayout from "../../components/study/layout/StudyLayout";
import {
  DifficultyBadge,
  StudyErrorState,
} from "../../components/study/shared/StudyPrimitives";
import CodeEditor from "../../components/project/CodeEditor";
import DoubtAi from "../../components/Ai/DoubtAi";
import api from "../../api/config";
import { notify } from "../../lib/notify";

const getStudyDraftKey = (userKey, problemId, language) =>
  `codex_study_draft_${userKey}_${problemId}_${language}`;

const StudyCodingWorkspace = () => {
  const { problemId } = useParams();
  const editorInstanceRef = useRef(null);

  const userKey = useMemo(() => {
    try {
      const academy = JSON.parse(localStorage.getItem("academy_user") || "null");
      if (academy?._id || academy?.id) return academy._id || academy.id;
      const rootPersist = JSON.parse(localStorage.getItem("persist:root") || "null");
      const auth = rootPersist?.auth ? JSON.parse(rootPersist.auth) : null;
      return auth?.user?._id || "anon";
    } catch {
      return "anon";
    }
  }, []);

  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [leftTab, setLeftTab] = useState("problem");
  const [submissions, setSubmissions] = useState([]);
  const [bookmarked, setBookmarked] = useState(false);
  const [noteSpaceOpen, setNoteSpaceOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [showHints, setShowHints] = useState(false);

  const [language, setLanguage] = useState("javascript");
  const [code, setCode] = useState("// Write your solution here\n");
  const [runLoading, setRunLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState("sample");
  const [selectedSampleIdx, setSelectedSampleIdx] = useState(0);
  const [executionResult, setExecutionResult] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  const loadProblem = useCallback(async () => {
    if (!problemId) return;
    setLoading(true);
    setError(null);
    try {
      const [probRes, subRes, bmRes] = await Promise.allSettled([
        api.get(`/problem/getProblemById/${problemId}`),
        api.get(`/problem/submittedProblem/${problemId}`),
        api.get("/problem/bookmarks"),
      ]);

      if (probRes.status === "fulfilled") {
        setProblem(probRes.value.data || null);
      } else {
        throw probRes.reason;
      }

      if (subRes.status === "fulfilled") {
        const list = Array.isArray(subRes.value.data) ? subRes.value.data : [];
        setSubmissions(list);
      }

      if (bmRes.status === "fulfilled") {
        const ids = bmRes.value.data?.bookmarks || [];
        setBookmarked(ids.some((id) => String(id) === String(problemId)));
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load problem");
    } finally {
      setLoading(false);
    }
  }, [problemId]);

  useEffect(() => {
    loadProblem();
  }, [loadProblem]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (!problem?._id) return;
    const draft = localStorage.getItem(
      getStudyDraftKey(userKey, problem._id, language),
    );
    if (draft !== null) {
      setCode(draft);
      return;
    }
    const starter = (problem.startCode || []).find(
      (s) => s.language?.toLowerCase() === language.toLowerCase(),
    );
    setCode(starter?.initialCode || "// Write your solution here\n");
  }, [problem, language, userKey]);

  const handleCodeChange = useCallback(
    (next) => {
      setCode(next);
      if (problem?._id) {
        localStorage.setItem(
          getStudyDraftKey(userKey, problem._id, language),
          next,
        );
      }
    },
    [language, problem?._id, userKey],
  );

  const handleReset = useCallback(() => {
    if (!problem?._id) return;
    const starter = (problem.startCode || []).find(
      (s) => s.language?.toLowerCase() === language.toLowerCase(),
    );
    const initial = starter?.initialCode || "// Write your solution here\n";
    setCode(initial);
    localStorage.removeItem(getStudyDraftKey(userKey, problem._id, language));
    notify("Editor reset to starter code", "info");
  }, [language, problem, userKey]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      notify("Code copied", "success");
    } catch {
      notify("Copy failed", "error");
    }
  };

  const handleFormat = () => {
    editorInstanceRef.current?.getAction("editor.action.formatDocument")?.run();
  };

  const handleRun = async (latest = code) => {
    if (!problem?._id || runLoading) return;
    setRunLoading(true);
    setDrawerTab("sample");
    try {
      const res = await api.post(`/submission/run/${problem._id}`, {
        code: latest,
        language,
      });
      setExecutionResult({ kind: "run", ...res.data });
      notify(
        res.data?.success ? "Sample tests passed" : "Sample tests failed",
        res.data?.success ? "success" : "error",
      );
    } catch (err) {
      const msg = err?.response?.data?.message || "Execution failed";
      setExecutionResult({ kind: "run", success: false, errorMessage: msg });
      notify(msg, "error");
    } finally {
      setRunLoading(false);
    }
  };

  const handleSubmit = async (latest = code) => {
    if (!problem?._id || submitLoading) return;
    setSubmitLoading(true);
    setDrawerTab("hidden");
    try {
      const res = await api.post(`/submission/submit/${problem._id}`, {
        code: latest,
        language,
      });
      setExecutionResult({ kind: "submit", ...res.data });
      notify(
        res.data?.accepted ? "Accepted!" : `Verdict: ${res.data?.status || "Processed"}`,
        res.data?.accepted ? "success" : "error",
      );
      const subRes = await api
        .get(`/problem/submittedProblem/${problem._id}`)
        .catch(() => null);
      if (subRes && Array.isArray(subRes.data)) {
        setSubmissions(subRes.data);
      }
    } catch (err) {
      const msg = err?.response?.data?.message || "Submission failed";
      setExecutionResult({ kind: "submit", accepted: false, errorMessage: msg });
      notify(msg, "error");
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!problem?._id) return;
    try {
      const res = await api.post(`/problem/${problem._id}/bookmark`);
      const ids = res.data?.bookmarks || [];
      setBookmarked(ids.some((id) => String(id) === String(problem._id)));
    } catch (err) {
      notify(err?.response?.data?.message || "Bookmark failed", "error");
    }
  };

  const visibleCases = problem?.visibleTestCases || [];
  const activeSample = visibleCases[selectedSampleIdx] || visibleCases[0] || null;
  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <StudyLayout
      hideSidebar={true}
      noteSpaceOpen={noteSpaceOpen}
      onNoteSpaceOpenChange={setNoteSpaceOpen}
    >
      <div className="h-[calc(100vh-56px)] p-2 bg-[#0A0A0B] flex flex-col gap-2 overflow-hidden">
        {error && <StudyErrorState message={error} onRetry={loadProblem} />}

        {loading ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[#71717A]">
            Loading coding workspace...
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0">
            {/* Left Problem Pane (50%) */}
            <div className="lg:col-span-6 bg-[#141416] border border-[#232326] rounded-xl flex flex-col min-h-0 overflow-hidden">
              {/* Sticky Tabs */}
              <div className="px-3 py-2 border-b border-[#232326] bg-[#0E0E10] flex items-center justify-between gap-2 flex-shrink-0">
                <div className="flex items-center gap-1">
                  {[
                    { id: "problem", label: "Problem", icon: FileText },
                    { id: "solution", label: "Solution", icon: CheckCircle2 },
                    { id: "submissions", label: "Submissions", icon: History },
                  ].map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLeftTab(id)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                        leftTab === id
                          ? "bg-[#1C1C1F] text-[#F4F4F5] border border-[#232326]"
                          : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleToggleBookmark}
                  aria-label="Bookmark problem"
                  className={`p-1.5 rounded-lg hover:bg-[#1C1C1F] cursor-pointer ${
                    bookmarked ? "text-[#EAB308]" : "text-[#71717A]"
                  }`}
                >
                  <Bookmark
                    className="w-4 h-4"
                    fill={bookmarked ? "currentColor" : "none"}
                  />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {leftTab === "problem" && problem && (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h1 className="text-lg font-bold text-[#F4F4F5]">
                          {problem.title}
                        </h1>
                        <DifficultyBadge difficulty={problem.difficulty} />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowHints((h) => !h)}
                          className="px-2.5 py-1 rounded-md bg-[#1C1C1F] border border-[#232326] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] flex items-center gap-1 cursor-pointer"
                        >
                          <Lightbulb className="w-3.5 h-3.5 text-[#EAB308]" />
                          <span>Hints</span>
                        </button>
                        {(problem.tags || []).map((t) => (
                          <span
                            key={t}
                            className="px-2.5 py-1 rounded-md bg-[#1C1C1F] border border-[#232326] text-xs text-[#A1A1AA] capitalize"
                          >
                            {t}
                          </span>
                        ))}
                      </div>

                      {showHints && (
                        <div className="p-3 rounded-lg bg-[#0E0E10] border border-[#232326] text-xs text-[#A1A1AA] space-y-1">
                          {Array.isArray(problem.hints) &&
                          problem.hints.length > 0 ? (
                            problem.hints.map((h, i) => <p key={i}>• {h}</p>)
                          ) : (
                            <p>
                              No pre-authored hints for this problem yet. Use{" "}
                              <strong>Guide Me</strong> for AI assistance.
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="text-sm text-[#F4F4F5]/90 leading-relaxed whitespace-pre-wrap">
                      {problem.description}
                    </div>

                    {Array.isArray(problem.constraints) &&
                      problem.constraints.length > 0 && (
                        <div className="space-y-1.5">
                          <h2 className="text-xs font-semibold text-[#F4F4F5]">
                            Constraints
                          </h2>
                          <ul className="space-y-1 text-xs font-mono text-[#A1A1AA]">
                            {problem.constraints.map((c, idx) => (
                              <li key={idx}>• {c}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                    {visibleCases.length > 0 && (
                      <div className="space-y-4">
                        {visibleCases.map((tc, idx) => (
                          <div key={idx} className="space-y-1.5">
                            <div className="text-xs font-semibold text-[#F4F4F5]">
                              Example {idx + 1}:
                            </div>
                            <div className="pl-3 border-l-2 border-[#232326] space-y-1 text-xs font-mono text-[#A1A1AA]">
                              <div>
                                <span className="text-[#71717A] font-sans">
                                  Input:{" "}
                                </span>
                                <span className="text-[#F4F4F5]">{tc.input}</span>
                              </div>
                              <div>
                                <span className="text-[#71717A] font-sans">
                                  Output:{" "}
                                </span>
                                <span className="text-[#F4F4F5]">{tc.output}</span>
                              </div>
                              {tc.explanation && (
                                <div className="font-sans text-[#A1A1AA]">
                                  <span className="text-[#71717A]">
                                    Explanation:{" "}
                                  </span>
                                  {tc.explanation}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {leftTab === "solution" && (
                  <div className="space-y-3 text-xs text-[#A1A1AA]">
                    {problem?.video?.secureUrl ? (
                      <video
                        controls
                        src={problem.video.secureUrl}
                        className="w-full rounded-lg border border-[#232326]"
                      />
                    ) : (
                      <p>
                        No editorial video attached to this problem yet.
                      </p>
                    )}
                  </div>
                )}

                {leftTab === "submissions" && (
                  <div className="space-y-2">
                    {submissions.map((s) => (
                      <div
                        key={s._id}
                        className="p-3 rounded-lg bg-[#0E0E10] border border-[#232326] flex items-center justify-between text-xs"
                      >
                        <div>
                          <div
                            className={`font-semibold ${
                              s.status === "Accepted"
                                ? "text-[#22C55E]"
                                : "text-[#EF4444]"
                            }`}
                          >
                            {s.status}
                          </div>
                          <div className="text-[#71717A]">
                            {s.language} · {s.testCasesPassed ?? 0}/
                            {s.totalTestCases ?? 0} cases
                          </div>
                        </div>
                        <div className="font-mono text-[#A1A1AA]">
                          {s.runtime ?? 0}s
                        </div>
                      </div>
                    ))}
                    {submissions.length === 0 && (
                      <p className="text-xs text-[#71717A]">
                        No submissions for this problem yet.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Bottom Action Bar */}
              <div className="px-4 py-2 border-t border-[#232326] bg-[#0E0E10] flex items-center justify-between text-xs text-[#A1A1AA] flex-shrink-0">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setNoteSpaceOpen(true)}
                    className="flex items-center gap-1.5 hover:text-[#F4F4F5] cursor-pointer"
                  >
                    <NotebookPen className="w-3.5 h-3.5" />
                    <span>Notes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className="flex items-center gap-1.5 hover:text-[#F4F4F5] font-mono cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>{formatTimer(elapsedSec)}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setGuideOpen(true)}
                  className="px-2.5 py-1 rounded-md bg-[#1C1C1F] border border-[#232326] text-[#F4F4F5] flex items-center gap-1.5 hover:border-[#323236] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#EAB308]" />
                  <span>Guide Me</span>
                </button>
              </div>
            </div>

            {/* Right Editor Pane (50%) */}
            <div className="lg:col-span-6 flex flex-col gap-2 min-h-0">
              <div className="bg-[#141416] border border-[#232326] rounded-xl flex-1 flex flex-col min-h-[260px] overflow-hidden relative">
                {/* Editor Top Action Bar */}
                <div className="px-3 py-2 border-b border-[#232326] bg-[#0E0E10] flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#F4F4F5] px-2 py-0.5 rounded bg-[#1C1C1F] border border-[#232326]">
                    Solution
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRun(code)}
                      disabled={runLoading}
                      className="px-3 py-1 rounded-lg bg-[#1C1C1F] border border-[#232326] hover:border-[#323236] text-xs font-medium text-[#F4F4F5] flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-[#22C55E]" />
                      <span>{runLoading ? "Running..." : "Run"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSubmit(code)}
                      disabled={submitLoading}
                      className="px-3.5 py-1 rounded-lg bg-[#22C55E] hover:bg-[#16a34a] text-xs font-semibold text-black flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitLoading ? "Submitting..." : "Submit"}</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0">
                  <CodeEditor
                    contestMode={true}
                    hideActionButtons={true}
                    compactHeader={true}
                    showMinimap={false}
                    title="Editor"
                    value={code}
                    onChange={handleCodeChange}
                    language={language}
                    onLanguageChange={setLanguage}
                    onRun={handleRun}
                    onSubmit={handleSubmit}
                    runLoading={runLoading}
                    submitLoading={submitLoading}
                    onEditorReady={(ed) => {
                      editorInstanceRef.current = ed;
                    }}
                  />
                </div>
              </div>

              {/* Bottom Test Case Drawer */}
              <div className="h-48 bg-[#141416] border border-[#232326] rounded-xl flex flex-col overflow-hidden">
                <div className="px-3 py-2 border-b border-[#232326] bg-[#0E0E10] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#F4F4F5]">Test Case</span>
                    <button
                      type="button"
                      onClick={() => setDrawerTab("sample")}
                      className={`px-2 py-0.5 rounded ${
                        drawerTab === "sample"
                          ? "bg-[#1C1C1F] text-[#F4F4F5]"
                          : "text-[#71717A]"
                      }`}
                    >
                      Sample
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerTab("hidden")}
                      className={`px-2 py-0.5 rounded ${
                        drawerTab === "hidden"
                          ? "bg-[#1C1C1F] text-[#F4F4F5]"
                          : "text-[#71717A]"
                      }`}
                    >
                      Hidden
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 text-[#71717A]">
                    <button
                      type="button"
                      onClick={handleReset}
                      aria-label="Reset code"
                      className="p-1 hover:text-[#F4F4F5] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCopy}
                      aria-label="Copy code"
                      className="p-1 hover:text-[#F4F4F5] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleFormat}
                      aria-label="Format code"
                      className="p-1 hover:text-[#F4F4F5] cursor-pointer"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 text-xs space-y-2">
                  {drawerTab === "sample" ? (
                    <>
                      {executionResult?.kind === "run" && (
                        <div
                          className={`font-semibold ${
                            executionResult.success
                              ? "text-[#22C55E]"
                              : "text-[#EF4444]"
                          }`}
                        >
                          {executionResult.success
                            ? "Sample Tests Passed"
                            : executionResult.errorMessage || "Sample Tests Failed"}
                        </div>
                      )}
                      {visibleCases.length > 0 ? (
                        <>
                          <div className="flex gap-1.5">
                            {visibleCases.map((_, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setSelectedSampleIdx(i)}
                                className={`px-2.5 py-0.5 rounded ${
                                  selectedSampleIdx === i
                                    ? "bg-[#1C1C1F] text-[#F4F4F5]"
                                    : "text-[#71717A]"
                                }`}
                              >
                                Case {i + 1}
                              </button>
                            ))}
                          </div>
                          {activeSample && (
                            <div className="grid grid-cols-2 gap-2 font-mono">
                              <pre className="p-2 rounded bg-[#0A0A0B] border border-[#232326] text-[#A1A1AA] overflow-x-auto">
                                {activeSample.input}
                              </pre>
                              <pre className="p-2 rounded bg-[#0A0A0B] border border-[#232326] text-[#A1A1AA] overflow-x-auto">
                                {activeSample.output}
                              </pre>
                            </div>
                          )}
                        </>
                      ) : (
                        <p className="text-[#71717A]">No sample testcases available.</p>
                      )}
                    </>
                  ) : executionResult?.kind === "submit" ? (
                    <div className="space-y-1.5">
                      <div
                        className={`font-semibold ${
                          executionResult.accepted
                            ? "text-[#22C55E]"
                            : "text-[#EF4444]"
                        }`}
                      >
                        {executionResult.status ||
                          (executionResult.accepted ? "Accepted" : "Failed")}
                      </div>
                      <div className="text-[#A1A1AA] font-mono">
                        Passed: {executionResult.passedTestCases ?? 0}/
                        {executionResult.totalTestCases ?? 0} · Runtime:{" "}
                        {executionResult.runtime ?? 0}s
                      </div>
                      {executionResult.errorMessage && (
                        <p className="text-[#EF4444]">
                          {executionResult.errorMessage}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[#71717A]">
                      Hidden testcases are evaluated securely on the server when
                      you click <strong>Submit</strong>.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Guide Me AI Modal */}
      {guideOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setGuideOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md h-full bg-[#0E0E10] border-l border-[#232326] flex flex-col">
            <div className="h-12 px-4 border-b border-[#232326] flex items-center justify-between text-xs font-semibold">
              <span>Guide Me — AI Assistant</span>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="text-[#A1A1AA] hover:text-[#F4F4F5]"
              >
                Close
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <DoubtAi problem={problem} />
            </div>
          </div>
        </div>
      )}
    </StudyLayout>
  );
};

export default StudyCodingWorkspace;
