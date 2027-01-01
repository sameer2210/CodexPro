import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  Clock,
  Flame,
  Layers,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  TrendingUp,
  Upload,
  User,
} from "lucide-react";
import AppShell from "../layout/AppShell";
import Card from "../ui/Card";
import Button from "../ui/Button";
import Badge from "../ui/Badge";
import Tabs from "../ui/Tabs";
import axiosClient from "../../utils/axiosClient";
import computeDsaProgress from "../../utils/dsaProgress";
import {
  useInterviewAPI,
  handleAPIError,
} from "../../utils/interviewAPI";
import { speakText, stopSpeaking } from "../../utils/Ai/speakText";
import { fadeUpVariant, staggerContainerVariant } from "../../lib/motion";

const SESSION_HISTORY_KEY = "codex_interview_session_history";

const readSessionHistory = () => {
  try {
    const raw = sessionStorage.getItem(SESSION_HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const Interview = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");

  // Preparation data from existing backend APIs
  const [prepLoading, setPrepLoading] = useState(true);
  const [prepError, setPrepError] = useState(null);
  const [problems, setProblems] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [streaks, setStreaks] = useState({ currentStreak: 0, maxStreak: 0 });
  const [mockHistory, setMockHistory] = useState(() => readSessionHistory());

  // Live AI Mock Interview state
  const [stage, setStage] = useState("setup"); // setup | interview | results
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isRecording, setIsRecording] = useState(false);
  const [timeLeft, setTimeLeft] = useState(120);
  const [isInterviewActive, setIsInterviewActive] = useState(false);
  const [interviewLoading, setInterviewLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [questionCount, setQuestionCount] = useState(0);
  const [keySkills, setKeySkills] = useState([]);
  const [textInput, setTextInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [sessionStats, setSessionStats] = useState(null);
  const [interviewError, setInterviewError] = useState(null);
  const [responseStartTime, setResponseStartTime] = useState(null);
  const [isEnding, setIsEnding] = useState(false);

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const timerRef = useRef(null);

  const { continueInterview, endInterview, getFeedback, generateFeedback } =
    useInterviewAPI();

  const loadPreparationData = useCallback(async () => {
    try {
      setPrepLoading(true);
      setPrepError(null);
      const [allProblemsRes, submissionsRes, streaksRes] =
        await Promise.allSettled([
          axiosClient.get("/problem/profile/allProblems"),
          axiosClient.get("/user/submissions"),
          axiosClient.get("/user/streaks"),
        ]);

      if (
        allProblemsRes.status === "rejected" &&
        submissionsRes.status === "rejected"
      ) {
        setPrepError("Failed to load interview preparation progress.");
      }

      if (allProblemsRes.status === "fulfilled") {
        setProblems(
          Array.isArray(allProblemsRes.value?.data?.problems)
            ? allProblemsRes.value.data.problems
            : [],
        );
      }
      if (submissionsRes.status === "fulfilled") {
        setSubmissions(
          Array.isArray(submissionsRes.value?.data?.submissions)
            ? submissionsRes.value.data.submissions
            : [],
        );
      }
      if (streaksRes.status === "fulfilled" && streaksRes.value?.data) {
        setStreaks({
          currentStreak: streaksRes.value.data.currentStreak || 0,
          maxStreak: streaksRes.value.data.maxStreak || 0,
        });
      }
    } finally {
      setPrepLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPreparationData();
  }, [loadPreparationData]);

  const progress = useMemo(
    () =>
      computeDsaProgress({
        problems,
        submissions,
        streaks,
      }),
    [problems, submissions, streaks],
  );

  // Readiness indicator derived strictly from actual DSA completion & accuracy
  const readinessScore = useMemo(() => {
    if (progress.overall.total === 0) return 0;
    const completionPart = progress.overall.completionPct * 0.7;
    const accuracyPart = (progress.overall.accuracyPct ?? 0) * 0.3;
    return Math.min(100, Math.round(completionPart + accuracyPart));
  }, [progress]);

  const readinessLabel = useMemo(() => {
    if (progress.overall.solved === 0) return "Getting Started";
    if (readinessScore >= 75) return "Interview Ready";
    if (readinessScore >= 40) return "Building Momentum";
    return "Foundation Stage";
  }, [progress.overall.solved, readinessScore]);

  // Interview timer
  const handleEndInterview = useCallback(async () => {
    if (isEnding || !sessionId) return;
    setIsEnding(true);
    setIsInterviewActive(false);
    stopSpeaking();

    try {
      setInterviewLoading(true);
      await endInterview(sessionId);
      let feedbackData = await getFeedback(sessionId);
      if (!feedbackData) {
        feedbackData = await generateFeedback(sessionId);
      }
      const resolvedData = feedbackData?.data || feedbackData || {
        feedback: "Interview completed. Review your transcript below.",
      };
      setResult(resolvedData);
      setSessionStats(resolvedData.sessionStats || null);
      setStage("results");

      const entry = {
        sessionId,
        completedAt: new Date().toISOString(),
        questionsAnswered:
          resolvedData.sessionStats?.questionsAnswered ?? questionCount,
        keySkills: keySkills.slice(0, 5),
      };
      setMockHistory((prev) => {
        const next = [entry, ...prev].slice(0, 5);
        try {
          sessionStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(next));
        } catch {
          // ignore storage limits
        }
        return next;
      });
    } catch (err) {
      setInterviewError(handleAPIError(err));
    } finally {
      setInterviewLoading(false);
      setIsEnding(false);
    }
  }, [
    endInterview,
    generateFeedback,
    getFeedback,
    isEnding,
    keySkills,
    questionCount,
    sessionId,
  ]);

  useEffect(() => {
    if (isInterviewActive && timeLeft > 0) {
      timerRef.current = setTimeout(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (timeLeft === 0 && isInterviewActive) {
      handleEndInterview();
    }
    return () => clearTimeout(timerRef.current);
  }, [timeLeft, isInterviewActive, handleEndInterview]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = "en-US";

      let finalTranscript = "";
      recognitionRef.current.onresult = (event) => {
        let interimTranscript = "";
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) {
            finalTranscript += `${item[0].transcript} `;
          } else {
            interimTranscript += item[0].transcript;
          }
        }
        setTextInput(finalTranscript + interimTranscript);
      };
      recognitionRef.current.onerror = () => setIsRecording(false);
      recognitionRef.current.onend = () => setIsRecording(false);
    }
    return () => {
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (currentQuestion && !responseStartTime) {
      setResponseStartTime(Date.now());
    }
  }, [currentQuestion, responseStartTime]);

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const validTypes = [
      "application/pdf",
      "text/plain",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!validTypes.includes(file.type)) {
      setInterviewError("Please upload a PDF, TXT, DOC, or DOCX resume.");
      return;
    }

    setInterviewLoading(true);
    setInterviewError(null);

    try {
      const formData = new FormData();
      formData.append("resume", file);
      const res = await axiosClient.post("/ai/upload-resume", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const sessionData = res.data?.data || res.data;
      if (!sessionData?.sessionId) {
        throw new Error("Unable to initialize mock interview session.");
      }

      setSessionId(sessionData.sessionId);
      setCurrentQuestion(sessionData.question);
      setKeySkills(sessionData.keySkills || []);
      setMessages([
        {
          role: "ai",
          content: sessionData.question,
          timestamp: Date.now(),
        },
      ]);
      setStage("interview");
      setIsInterviewActive(true);
      setQuestionCount(1);
      setTimeLeft(sessionData.timeLimit || 120);
      setResponseStartTime(Date.now());
      speakText(sessionData.question);
    } catch (err) {
      setInterviewError(handleAPIError(err));
    } finally {
      setInterviewLoading(false);
    }
  };

  const handleUserAnswer = async (answer) => {
    if (!answer.trim() || answer.trim().length < 5) {
      setInterviewError("Please provide a more detailed answer (at least 5 characters).");
      return;
    }

    const responseTime = responseStartTime
      ? Math.round((Date.now() - responseStartTime) / 1000)
      : 0;

    setMessages((prev) => [
      ...prev,
      { role: "user", content: answer.trim(), timestamp: Date.now() },
    ]);
    setTextInput("");
    setIsTyping(true);
    setInterviewError(null);

    try {
      setInterviewLoading(true);
      const response = await continueInterview(sessionId, answer, responseTime);
      setIsTyping(false);

      if (response.question) {
        setMessages((prev) => [
          ...prev,
          { role: "ai", content: response.question, timestamp: Date.now() },
        ]);
        setCurrentQuestion(response.question);
        setQuestionCount((prev) => prev + 1);
        setResponseStartTime(Date.now());
        if (response.timeRemaining !== undefined) {
          setTimeLeft(response.timeRemaining);
        }
        if (response.isComplete || response.isLastQuestion) {
          setTimeout(() => handleEndInterview(), 800);
        } else {
          speakText(response.question);
        }
      } else if (response.isComplete) {
        handleEndInterview();
      }
    } catch (err) {
      setIsTyping(false);
      setInterviewError(handleAPIError(err));
    } finally {
      setInterviewLoading(false);
    }
  };

  const toggleRecording = () => {
    if (!recognitionRef.current) {
      setInterviewError("Speech recognition is not supported in this browser.");
      return;
    }
    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      setInterviewError(null);
      recognitionRef.current.start();
      setIsRecording(true);
    }
  };

  const resetInterview = () => {
    stopSpeaking();
    setStage("setup");
    setSessionId(null);
    setMessages([]);
    setResult(null);
    setCurrentQuestion("");
    setQuestionCount(0);
    setKeySkills([]);
    setTextInput("");
    setSessionStats(null);
    setInterviewError(null);
    setTimeLeft(120);
    setIsInterviewActive(false);
  };

  const tabs = [
    { id: "overview", label: "Overview & Prep", icon: Target },
    { id: "mock", label: "AI Mock Interview", icon: Bot },
    { id: "dsa", label: "DSA Readiness", icon: Brain },
  ];

  const interviewProgressPct = Math.min(100, Math.round((questionCount / 5) * 100));

  return (
    <AppShell
      eyebrow="Interview Preparation"
      title="Interview Workspace"
      subtitle="Track technical readiness, strengthen weak DSA topics, and run live AI mock interviews"
      maxWidthClass="max-w-6xl"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/dsa-progress")}
          >
            <BookOpen className="w-3.5 h-3.5 mr-1.5" />
            DSA Progress
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setActiveTab("mock")}
          >
            <Play className="w-3.5 h-3.5 mr-1.5" />
            AI Mock Interview
          </Button>
        </div>
      }
    >
      <motion.div
        variants={staggerContainerVariant}
        initial="hidden"
        animate="visible"
        className="space-y-6"
      >
        {prepError && (
          <div
            role="alert"
            className="rounded-[15px] border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 flex items-center justify-between gap-4"
          >
            <p className="text-xs text-[var(--cx-status-error)]">{prepError}</p>
            <Button variant="outline" size="sm" onClick={loadPreparationData}>
              Retry
            </Button>
          </div>
        )}

        <Tabs items={tabs} activeId={activeTab} onChange={setActiveTab} />

        {/* TAB 1: OVERVIEW & PREP */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Preparation Overview Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Interview Readiness
                  </span>
                  <Target className="w-4 h-4 text-[var(--cx-accent-lime)]" />
                </div>
                {prepLoading ? (
                  <div className="h-8 w-20 rounded bg-[var(--cx-bg-surface)] animate-pulse" />
                ) : (
                  <>
                    <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
                      {readinessScore}%
                    </div>
                    <p className="text-[11px] text-[var(--cx-text-muted)] mt-1">
                      {readinessLabel}
                    </p>
                  </>
                )}
              </Card>

              <Card>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    DSA Coverage
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-[var(--cx-status-success)]" />
                </div>
                {prepLoading ? (
                  <div className="h-8 w-20 rounded bg-[var(--cx-bg-surface)] animate-pulse" />
                ) : (
                  <>
                    <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
                      {progress.overall.solved} / {progress.overall.total}
                    </div>
                    <p className="text-[11px] text-[var(--cx-text-muted)] mt-1">
                      {progress.overall.completionPct}% completed
                    </p>
                  </>
                )}
              </Card>

              <Card>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Submission Accuracy
                  </span>
                  <TrendingUp className="w-4 h-4 text-[var(--cx-accent-sky)]" />
                </div>
                {prepLoading ? (
                  <div className="h-8 w-20 rounded bg-[var(--cx-bg-surface)] animate-pulse" />
                ) : (
                  <>
                    <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
                      {progress.overall.accuracyPct !== null
                        ? `${progress.overall.accuracyPct}%`
                        : "—"}
                    </div>
                    <p className="text-[11px] text-[var(--cx-text-muted)] mt-1">
                      {progress.overall.totalSubmissions > 0
                        ? `${progress.overall.acceptedSubmissions} / ${progress.overall.totalSubmissions} accepted`
                        : "No submissions yet"}
                    </p>
                  </>
                )}
              </Card>

              <Card>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Prep Streak
                  </span>
                  <Flame className="w-4 h-4 text-[var(--cx-accent-coral)]" />
                </div>
                {prepLoading ? (
                  <div className="h-8 w-20 rounded bg-[var(--cx-bg-surface)] animate-pulse" />
                ) : (
                  <>
                    <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
                      {progress.activity.streaks.currentStreak} day
                      {progress.activity.streaks.currentStreak === 1 ? "" : "s"}
                    </div>
                    <p className="text-[11px] text-[var(--cx-text-muted)] mt-1">
                      Best: {progress.activity.streaks.maxStreak} day
                      {progress.activity.streaks.maxStreak === 1 ? "" : "s"}
                    </p>
                  </>
                )}
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Topic-wise Interview Progress */}
              <motion.div variants={fadeUpVariant} className="lg:col-span-7">
                <Card>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                        Technical Interview Topics
                      </h2>
                      <p className="text-xs text-[var(--cx-text-secondary)]">
                        Topic completion derived from your solved DSA problems.
                      </p>
                    </div>
                    <NavLink
                      to="/dsa-progress"
                      className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4"
                    >
                      Full Breakdown →
                    </NavLink>
                  </div>

                  {prepLoading ? (
                    <div className="space-y-3">
                      {[1, 2, 3, 4].map((i) => (
                        <div
                          key={i}
                          className="h-10 rounded-xl bg-[var(--cx-bg-surface)] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : progress.topics.length === 0 ? (
                    <p className="text-xs text-[var(--cx-text-secondary)]">
                      No problem topics available yet.
                    </p>
                  ) : (
                    <div className="space-y-3.5">
                      {progress.topics.slice(0, 6).map((item) => (
                        <div key={item.topic} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[var(--cx-text-primary)] capitalize">
                              {item.topic}
                            </span>
                            <span className="text-[var(--cx-text-secondary)]">
                              {item.solved}/{item.total} solved ({item.pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[var(--cx-bg-surface)] overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${item.pct}%` }}
                              transition={{ duration: 0.45 }}
                              className="h-full rounded-full bg-[var(--cx-accent-lime)]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </motion.div>

              {/* Recommended Next Activities */}
              <motion.div variants={fadeUpVariant} className="lg:col-span-5 space-y-6">
                <Card>
                  <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2 mb-3">
                    <Sparkles className="w-4 h-4 text-[var(--cx-accent-lime)]" />
                    Recommended Next Steps
                  </h2>

                  <div className="space-y-3">
                    {progress.roadmap.recommendedTopic && (
                      <div className="rounded-xl border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--cx-text-primary)] capitalize">
                            Focus Topic: {progress.roadmap.recommendedTopic.topic}
                          </span>
                          <Badge variant="amber" size="sm">
                            {progress.roadmap.recommendedTopic.remaining} left
                          </Badge>
                        </div>
                        <p className="text-[11px] text-[var(--cx-text-secondary)] mt-1">
                          {progress.roadmap.recommendedTopic.failedAttempts > 0
                            ? "Recent failed attempts detected in this topic—review and retry."
                            : "Continue building coverage in this core interview topic."}
                        </p>
                      </div>
                    )}

                    {progress.roadmap.recommendedProblems.slice(0, 3).map((prob) => (
                      <NavLink
                        key={prob._id}
                        to={`/problem/${prob._id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] p-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--cx-text-primary)] truncate">
                            {prob.title}
                          </p>
                          <p className="text-[11px] text-[var(--cx-text-secondary)] capitalize">
                            {prob.difficulty}
                            {prob.isAttempting ? " · In Progress" : ""}
                          </p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[var(--cx-text-secondary)] shrink-0" />
                      </NavLink>
                    ))}

                    <button
                      type="button"
                      onClick={() => navigate("/study/system-design")}
                      className="w-full flex items-center justify-between gap-3 rounded-xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] p-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <Layers className="w-4 h-4 text-[var(--cx-accent-sky)]" />
                        <div>
                          <p className="text-xs font-semibold text-[var(--cx-text-primary)]">
                            System Design Practice
                          </p>
                          <p className="text-[11px] text-[var(--cx-text-secondary)]">
                            Review architecture modules & quizzes
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[var(--cx-text-secondary)]" />
                    </button>
                  </div>
                </Card>

                {/* Practice History */}
                <Card>
                  <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] mb-3">
                    Recent Practice History
                  </h2>
                  {mockHistory.length === 0 &&
                  progress.activity.recentSubmissions.length === 0 ? (
                    <p className="text-xs text-[var(--cx-text-secondary)]">
                      Complete a mock interview or solve a DSA problem to see your practice history here.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {mockHistory.map((item) => (
                        <div
                          key={item.sessionId}
                          className="rounded-xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--cx-text-primary)]">
                              AI Mock Interview
                            </span>
                            <Badge variant="sky" size="sm">
                              {item.questionsAnswered} Qs
                            </Badge>
                          </div>
                          <p className="text-[11px] text-[var(--cx-text-secondary)] mt-1">
                            {new Date(item.completedAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                      {progress.activity.recentSubmissions.slice(0, 3).map((sub) => (
                        <div
                          key={sub._id}
                          className="rounded-xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-3 text-xs flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[var(--cx-text-primary)] truncate">
                              {sub.title}
                            </p>
                            <p className="text-[11px] text-[var(--cx-text-secondary)] capitalize">
                              {sub.difficulty} · {sub.status}
                            </p>
                          </div>
                          <NavLink
                            to={`/problem/${sub.problemId?._id || sub.problemId}`}
                            className="text-[11px] font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline shrink-0"
                          >
                            Open
                          </NavLink>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </motion.div>
            </div>
          </div>
        )}

        {/* TAB 2: AI MOCK INTERVIEW */}
        {activeTab === "mock" && (
          <div className="space-y-6">
            {interviewError && (
              <div
                role="alert"
                className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-4 py-3 text-xs text-[var(--cx-status-error)] flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{interviewError}</span>
              </div>
            )}

            {stage === "setup" && (
              <Card>
                <div className="max-w-xl mx-auto py-8 text-center space-y-5">
                  <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] flex items-center justify-center">
                    <Bot className="w-7 h-7 text-[var(--cx-text-primary)]" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-semibold text-[var(--cx-text-primary)]">
                      Resume-Based AI Mock Interview
                    </h2>
                    <p className="text-xs text-[var(--cx-text-secondary)]">
                      Upload your resume (PDF, TXT, DOC, or DOCX) to start a timed 5-question technical interview tailored to your skills.
                    </p>
                  </div>

                  <label className="block rounded-2xl border border-dashed border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] p-8 transition-colors cursor-pointer">
                    <input
                      type="file"
                      accept=".pdf,.txt,.doc,.docx"
                      onChange={handleFileUpload}
                      disabled={interviewLoading}
                      className="hidden"
                    />
                    {interviewLoading ? (
                      <div className="flex flex-col items-center gap-2 text-xs text-[var(--cx-text-secondary)]">
                        <Loader2 className="w-6 h-6 animate-spin text-[var(--cx-text-primary)]" />
                        <span>Analyzing resume & preparing first question...</span>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-xs text-[var(--cx-text-secondary)]">
                        <Upload className="w-6 h-6 text-[var(--cx-text-primary)]" />
                        <span className="font-semibold text-[var(--cx-text-primary)]">
                          Click to upload resume
                        </span>
                        <span>PDF, TXT, DOC, or DOCX up to 10MB</span>
                      </div>
                    )}
                  </label>
                </div>
              </Card>
            )}

            {stage === "interview" && (
              <div className="space-y-4">
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <Badge variant="lime" size="sm">
                        Question {questionCount} / 5
                      </Badge>
                      <div className="w-32 h-2 rounded-full bg-[var(--cx-bg-surface)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--cx-accent-lime)] transition-all"
                          style={{ width: `${interviewProgressPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--cx-text-primary)]">
                        <Clock className="w-3.5 h-3.5" />
                        {Math.floor(timeLeft / 60)}:
                        {String(timeLeft % 60).padStart(2, "0")}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleEndInterview}
                        disabled={isEnding}
                      >
                        End Interview
                      </Button>
                    </div>
                  </div>

                  {keySkills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-[var(--cx-border-subtle)]">
                      {keySkills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </Card>

                <Card>
                  <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
                    {messages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`flex items-start gap-3 ${
                          msg.role === "user" ? "flex-row-reverse" : ""
                        }`}
                      >
                        <div className="w-8 h-8 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] flex items-center justify-center shrink-0">
                          {msg.role === "user" ? (
                            <User className="w-4 h-4 text-[var(--cx-text-primary)]" />
                          ) : (
                            <Bot className="w-4 h-4 text-[var(--cx-accent-sky)]" />
                          )}
                        </div>
                        <div
                          className={`rounded-2xl px-4 py-3 text-xs leading-relaxed max-w-[80%] border ${
                            msg.role === "user"
                              ? "bg-[var(--cx-bg-elevated)] border-[var(--cx-border-strong)] text-[var(--cx-text-primary)]"
                              : "bg-[var(--cx-bg-surface)] border-[var(--cx-border-subtle)] text-[var(--cx-text-primary)]"
                          }`}
                        >
                          {msg.content}
                        </div>
                      </div>
                    ))}
                    {isTyping && (
                      <div className="flex items-center gap-2 text-xs text-[var(--cx-text-secondary)]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Interviewer is thinking...
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  <div className="mt-4 pt-4 border-t border-[var(--cx-border-subtle)] flex items-end gap-2">
                    <button
                      type="button"
                      onClick={toggleRecording}
                      aria-label={isRecording ? "Stop recording" : "Start voice input"}
                      className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                        isRecording
                          ? "border-[#EF4444]/40 bg-[#EF4444]/15 text-[var(--cx-status-error)]"
                          : "border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)]"
                      }`}
                    >
                      {isRecording ? (
                        <MicOff className="w-4 h-4" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>

                    <textarea
                      rows={2}
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleUserAnswer(textInput);
                        }
                      }}
                      placeholder="Type your response or use the microphone..."
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)] resize-none"
                    />

                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleUserAnswer(textInput)}
                      disabled={interviewLoading || !textInput.trim()}
                    >
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      Send
                    </Button>
                  </div>
                </Card>
              </div>
            )}

            {stage === "results" && (
              <Card>
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold text-[var(--cx-text-primary)] flex items-center gap-2">
                        <Award className="w-4 h-4 text-[var(--cx-accent-lime)]" />
                        Mock Interview Feedback
                      </h2>
                      <p className="text-xs text-[var(--cx-text-secondary)]">
                        Summary and AI evaluation from your completed session.
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={resetInterview}>
                      <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                      New Interview
                    </Button>
                  </div>

                  {sessionStats && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] p-3">
                        <div className="text-[11px] text-[var(--cx-text-secondary)]">
                          Questions Answered
                        </div>
                        <div className="text-lg font-bold text-[var(--cx-text-primary)]">
                          {sessionStats.questionsAnswered ?? questionCount}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] p-3">
                        <div className="text-[11px] text-[var(--cx-text-secondary)]">
                          Completion
                        </div>
                        <div className="text-lg font-bold text-[var(--cx-text-primary)]">
                          {sessionStats.completionRate ?? 100}%
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] p-3">
                        <div className="text-[11px] text-[var(--cx-text-secondary)]">
                          Duration
                        </div>
                        <div className="text-lg font-bold text-[var(--cx-text-primary)]">
                          {sessionStats.duration ?? 0}s
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] p-3">
                        <div className="text-[11px] text-[var(--cx-text-secondary)]">
                          Avg Response
                        </div>
                        <div className="text-lg font-bold text-[var(--cx-text-primary)]">
                          {sessionStats.averageResponseTime ?? 0}s
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="rounded-xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-4 text-xs text-[var(--cx-text-primary)] whitespace-pre-wrap leading-relaxed">
                    {typeof result?.feedback === "string"
                      ? result.feedback
                      : JSON.stringify(result?.feedback || result, null, 2)}
                  </div>
                </div>
              </Card>
            )}
          </div>
        )}

        {/* TAB 3: DSA READINESS */}
        {activeTab === "dsa" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-5">
              <h2 className="text-sm font-semibold text-[var(--cx-text-primary)] mb-4">
                Difficulty Readiness Breakdown
              </h2>
              <div className="space-y-4">
                {["easy", "medium", "hard"].map((diff) => {
                  const stat = progress.difficultyBreakdown[diff];
                  return (
                    <div key={diff} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="capitalize font-medium text-[var(--cx-text-primary)]">
                          {diff}
                        </span>
                        <span className="text-[var(--cx-text-secondary)]">
                          {stat.solved} / {stat.total} ({stat.pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--cx-bg-surface)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--cx-accent-sky)] transition-all"
                          style={{ width: `${stat.pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="lg:col-span-7">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                  Recommended Interview Problems
                </h2>
                <NavLink
                  to="/dsa-progress"
                  className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4"
                >
                  Open DSA Progress →
                </NavLink>
              </div>
              {progress.roadmap.recommendedProblems.length === 0 ? (
                <p className="text-xs text-[var(--cx-text-secondary)]">
                  All available problems solved! Explore Arena contests for timed practice.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {progress.roadmap.recommendedProblems.map((prob) => (
                    <NavLink
                      key={prob._id}
                      to={`/problem/${prob._id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] hover:border-[var(--cx-border-strong)] p-3.5 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--cx-text-primary)] truncate">
                          {prob.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--cx-text-secondary)]">
                          <span className="capitalize">{prob.difficulty}</span>
                          {(Array.isArray(prob.tags) ? prob.tags : [])
                            .slice(0, 3)
                            .map((tag) => (
                              <span key={tag}>· {tag}</span>
                            ))}
                        </div>
                      </div>
                      <Button variant="outline" size="sm">
                        Solve
                      </Button>
                    </NavLink>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </motion.div>
    </AppShell>
  );
};

export default Interview;
