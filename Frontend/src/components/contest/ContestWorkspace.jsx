import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../../api/config";
import ArenaLayout from "../arena/layout/ArenaLayout";
import CodeEditor from "../project/CodeEditor";
import ContestTopBar from "./ContestTopBar";
import ContestProblemPane from "./ContestProblemPane";
import ContestTestDrawer from "./ContestTestDrawer";
import { resolveClientContestStatus } from "../arena/ArenaContestBannerStrip";
import { notify } from "../../lib/notify";

const getDraftStorageKey = (userId, contestId, problemId, language) =>
  `codex_contest_draft_${userId || "anon"}_${contestId}_${problemId}_${language}`;

const ContestWorkspace = () => {
  const { contestId, problemId: routeProblemId } = useParams();
  const navigate = useNavigate();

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

  const [contest, setContest] = useState(null);
  const [problems, setProblems] = useState([]);
  const [selectedProblem, setSelectedProblem] = useState(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [isRegistered, setIsRegistered] = useState(false);

  const [language, setLanguage] = useState("javascript");
  const [code, setCode] = useState("// Write your contest solution here\n");
  const [runOutput, setRunOutput] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);

  const [leftTab, setLeftTab] = useState("description");
  const [drawerTab, setDrawerTab] = useState("testcase");
  const [mobilePane, setMobilePane] = useState("problem");
  const [runLoading, setRunLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadContest = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, statusRes, lbRes] = await Promise.allSettled([
        api.get("/contest/overview"),
        api.get(`/contest/${contestId}/status`),
        api.get(`/contest/${contestId}/leaderboard`),
      ]);

      if (overviewRes.status === "fulfilled") {
        const srvTime = Date.parse(overviewRes.value.data?.serverTime);
        if (!Number.isNaN(srvTime)) {
          setServerOffsetMs(srvTime - Date.now());
        }
        const found = (overviewRes.value.data?.contests || []).find(
          (c) => String(c._id) === String(contestId),
        );
        if (found) {
          setContest(found);
          setIsRegistered(Boolean(found.isRegistered));
        }
      }

      if (statusRes.status === "fulfilled") {
        setIsRegistered(Boolean(statusRes.value.data?.status?.isRegistered));
      }

      if (lbRes.status === "fulfilled") {
        setLeaderboard(lbRes.value.data?.leaderboard?.rankings || []);
      }

      const probsRes = await api.get(`/contest/${contestId}/problems`);
      const list = probsRes.data?.problems || [];
      setProblems(list);
      const initial =
        list.find((p) => String(p._id) === String(routeProblemId)) || list[0];
      if (initial) {
        setSelectedProblem(initial);
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || "Failed to load contest workspace",
      );
    } finally {
      setLoading(false);
    }
  }, [contestId, routeProblemId]);

  useEffect(() => {
    loadContest();
  }, [loadContest]);

  // Server-synchronized countdown timer + 60s resync + visibilitychange
  useEffect(() => {
    const tickId = setInterval(() => setNowTick(Date.now()), 1000);
    const resyncId = setInterval(() => {
      api
        .get("/contest/overview")
        .then((res) => {
          const srv = Date.parse(res.data?.serverTime);
          if (!Number.isNaN(srv)) setServerOffsetMs(srv - Date.now());
        })
        .catch(() => {});
    }, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") setNowTick(Date.now());
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(tickId);
      clearInterval(resyncId);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Load isolated draft or starter code + personal submissions when selectedProblem/language changes
  useEffect(() => {
    if (!selectedProblem?._id) return;
    const draftKey = getDraftStorageKey(
      userKey,
      contestId,
      selectedProblem._id,
      language,
    );
    const savedDraft = localStorage.getItem(draftKey);
    if (savedDraft !== null) {
      setCode(savedDraft);
    } else {
      const starter = (selectedProblem.startCode || []).find(
        (s) => s.language?.toLowerCase() === language.toLowerCase(),
      );
      setCode(starter?.initialCode || "// Write your contest solution here\n");
    }

    let cancelled = false;
    api
      .get(`/contest/${contestId}/problem/${selectedProblem._id}/submissions`)
      .then((res) => {
        if (!cancelled) setSubmissions(res.data?.submissions || []);
      })
      .catch(() => {
        if (!cancelled) setSubmissions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [contestId, selectedProblem, language, userKey]);

  const handleCodeChange = useCallback(
    (nextCode) => {
      setCode(nextCode);
      if (selectedProblem?._id) {
        localStorage.setItem(
          getDraftStorageKey(userKey, contestId, selectedProblem._id, language),
          nextCode,
        );
      }
    },
    [contestId, language, selectedProblem?._id, userKey],
  );

  const handleResetCode = useCallback(() => {
    if (!selectedProblem?._id) return;
    const starter = (selectedProblem.startCode || []).find(
      (s) => s.language?.toLowerCase() === language.toLowerCase(),
    );
    const resetValue =
      starter?.initialCode || "// Write your contest solution here\n";
    setCode(resetValue);
    localStorage.removeItem(
      getDraftStorageKey(userKey, contestId, selectedProblem._id, language),
    );
    notify("Code reset to starter template", "info");
  }, [contestId, language, selectedProblem, userKey]);

  const serverNow = nowTick + serverOffsetMs;
  const remainingMs = contest?.endTime
    ? Math.max(0, new Date(contest.endTime).getTime() - serverNow)
    : 0;
  const contestStatus = contest
    ? resolveClientContestStatus(contest, serverNow)
    : "live";
  const contestDisabled =
    contestStatus !== "live" || remainingMs <= 0 || !isRegistered;

  const selectedIndex = useMemo(
    () =>
      problems.findIndex((p) => String(p._id) === String(selectedProblem?._id)),
    [problems, selectedProblem?._id],
  );

  const handleRun = async (latestCode = code) => {
    if (!selectedProblem?._id) return;
    setRunLoading(true);
    setDrawerTab("result");
    try {
      const res = await api.post(
        `/contest/${contestId}/problem/${selectedProblem._id}/run`,
        { code: latestCode, language },
      );
      setRunOutput(res.data);
      notify(
        res.data?.success ? "Sample tests passed" : "Sample tests failed",
        res.data?.success ? "success" : "error",
      );
    } catch (err) {
      const msg = err?.response?.data?.message || "Run failed";
      setRunOutput({ success: false, message: msg });
      notify(msg, "error");
    } finally {
      setRunLoading(false);
    }
  };

  const handleSubmit = async (latestCode = code) => {
    if (!selectedProblem?._id) return;
    setSubmitLoading(true);
    setDrawerTab("result");
    try {
      const res = await api.post(
        `/contest/${contestId}/problem/${selectedProblem._id}/submit`,
        { code: latestCode, language },
      );
      setRunOutput(res.data);
      notify(
        res.data?.submission?.status === "Accepted"
          ? "Accepted!"
          : `Verdict: ${res.data?.submission?.status || "Processed"}`,
        res.data?.submission?.status === "Accepted" ? "success" : "error",
      );
      const [subRes, lbRes] = await Promise.allSettled([
        api.get(
          `/contest/${contestId}/problem/${selectedProblem._id}/submissions`,
        ),
        api.get(`/contest/${contestId}/leaderboard`),
      ]);
      if (subRes.status === "fulfilled") {
        setSubmissions(subRes.value.data?.submissions || []);
      }
      if (lbRes.status === "fulfilled") {
        setLeaderboard(lbRes.value.data?.leaderboard?.rankings || []);
      }
    } catch (err) {
      const msg = err?.response?.data?.message || "Submission failed";
      setRunOutput({ success: false, message: msg });
      notify(msg, "error");
    } finally {
      setSubmitLoading(false);
    }
  };

  const selectProblemAndSync = useCallback(
    (p) => {
      if (!p?._id) return;
      setSelectedProblem(p);
      setRunOutput(null);
      navigate(`/contest/${contestId}/problem/${p._id}`, { replace: true });
    },
    [contestId, navigate],
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#1A1A1A] text-white/75 text-sm">
        Loading Contest Workspace...
      </div>
    );
  }

  return (
    <ArenaLayout>
      <div className="h-screen flex flex-col bg-[#1A1A1A] text-white overflow-hidden">
      <ContestTopBar
        contestName={contest?.name || "Contest Workspace"}
        problems={problems}
        selectedProblemId={selectedProblem?._id}
        onSelectProblem={selectProblemAndSync}
        onPrevProblem={() => {
          if (selectedIndex > 0) {
            selectProblemAndSync(problems[selectedIndex - 1]);
          }
        }}
        onNextProblem={() => {
          if (selectedIndex >= 0 && selectedIndex < problems.length - 1) {
            selectProblemAndSync(problems[selectedIndex + 1]);
          }
        }}
        hasPrev={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < problems.length - 1}
        onBack={() => navigate("/arena")}
        onResetCode={handleResetCode}
        onRun={() => handleRun(code)}
        onSubmit={() => handleSubmit(code)}
        runLoading={runLoading}
        submitLoading={submitLoading}
        disabled={contestDisabled}
        remainingMs={remainingMs}
        contestStatus={contestStatus}
        isRegistered={isRegistered}
        onOpenLeaderboard={() => {
          setLeftTab("leaderboard");
          setMobilePane("problem");
        }}
      />

      {error && (
        <div className="mx-3 mt-2 p-3 rounded-lg border border-[#FF375F]/30 bg-[#FF375F]/10 text-xs text-[#FF375F] flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadContest}
            className="px-2.5 py-1 rounded bg-[#FF375F]/20 font-semibold hover:bg-[#FF375F]/30"
          >
            Retry
          </button>
        </div>
      )}

      {/* Mobile Pane Switcher */}
      <div className="flex lg:hidden border-b border-white/10 bg-[#202020] px-3 py-1.5 gap-2">
        <button
          type="button"
          onClick={() => setMobilePane("problem")}
          className={`flex-1 py-1 rounded text-xs font-semibold ${
            mobilePane === "problem" ? "bg-white/15 text-white" : "text-white/55"
          }`}
        >
          Problem & Standings
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("code")}
          className={`flex-1 py-1 rounded text-xs font-semibold ${
            mobilePane === "code" ? "bg-white/15 text-white" : "text-white/55"
          }`}
        >
          Code & Tests
        </button>
      </div>

      {/* Screenshot 2 Split-Pane Grid */}
      <div className="flex-1 p-2 grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0">
        <div
          className={`lg:col-span-5 min-h-0 ${
            mobilePane === "problem" ? "flex flex-col" : "hidden lg:flex lg:flex-col"
          }`}
        >
          <ContestProblemPane
            activeTab={leftTab}
            onTabChange={setLeftTab}
            problem={selectedProblem}
            problemIndex={Math.max(0, selectedIndex)}
            submissions={submissions}
            leaderboard={leaderboard}
          />
        </div>

        <div
          className={`lg:col-span-7 flex flex-col gap-2 min-h-0 ${
            mobilePane === "code" ? "flex" : "hidden lg:flex"
          }`}
        >
          <div className="flex-[3] min-h-[260px] rounded-lg overflow-hidden border border-white/10">
            <CodeEditor
              contestMode={true}
              hideActionButtons={true}
              compactHeader={true}
              title="Code"
              value={code}
              onChange={handleCodeChange}
              language={language}
              onLanguageChange={setLanguage}
              onRun={handleRun}
              onSubmit={handleSubmit}
              runLoading={runLoading}
              submitLoading={submitLoading}
              disabled={contestDisabled}
            />
          </div>

          <div className="flex-[2] min-h-[180px]">
            <ContestTestDrawer
              activeTab={drawerTab}
              onTabChange={setDrawerTab}
              visibleTestCases={selectedProblem?.visibleTestCases || []}
              runOutput={runOutput}
            />
          </div>
        </div>
      </div>
    </div>
    </ArenaLayout>
  );
};

export default ContestWorkspace;
