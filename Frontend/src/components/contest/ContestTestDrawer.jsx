import { useState } from "react";
import { CheckSquare, Terminal } from "lucide-react";

const ContestTestDrawer = ({
  activeTab = "testcase",
  onTabChange,
  visibleTestCases = [],
  runOutput = null,
}) => {
  const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
  const safeIdx =
    selectedCaseIdx < visibleTestCases.length ? selectedCaseIdx : 0;
  const activeCase = visibleTestCases[safeIdx] || null;

  return (
    <div className="h-full flex flex-col bg-[#262626] rounded-lg border border-white/10 overflow-hidden">
      {/* Drawer Header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-[#202020] border-b border-white/10 flex-shrink-0">
        <button
          type="button"
          onClick={() => onTabChange("testcase")}
          className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
            activeTab === "testcase"
              ? "bg-white/15 text-white"
              : "text-white/55 hover:text-white"
          }`}
        >
          <CheckSquare className="w-3.5 h-3.5 text-[#00B8A3]" />
          <span>Testcase</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("result")}
          className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
            activeTab === "result"
              ? "bg-white/15 text-white"
              : "text-white/55 hover:text-white"
          }`}
        >
          <Terminal className="w-3.5 h-3.5 text-white/70" />
          <span>Test Result</span>
        </button>
      </div>

      {/* Drawer Content */}
      <div className="flex-1 overflow-y-auto p-3 text-xs space-y-3">
        {activeTab === "testcase" && (
          <>
            {visibleTestCases.length > 0 ? (
              <>
                <div className="flex flex-wrap gap-2">
                  {visibleTestCases.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedCaseIdx(idx)}
                      className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                        safeIdx === idx
                          ? "bg-white/15 text-white"
                          : "bg-[#1A1A1A] text-white/60 hover:text-white"
                      }`}
                    >
                      Case {idx + 1}
                    </button>
                  ))}
                </div>

                {activeCase && (
                  <div className="space-y-2 font-mono">
                    <div>
                      <div className="text-[11px] font-sans text-white/50 mb-1">
                        Input
                      </div>
                      <pre className="p-2.5 rounded-lg bg-[#1A1A1A] text-white/90 overflow-x-auto">
                        {activeCase.input}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[11px] font-sans text-white/50 mb-1">
                        Expected Output
                      </div>
                      <pre className="p-2.5 rounded-lg bg-[#1A1A1A] text-white/90 overflow-x-auto">
                        {activeCase.output}
                      </pre>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-white/50">No sample testcases available.</p>
            )}
          </>
        )}

        {activeTab === "result" && (
          <>
            {!runOutput ? (
              <p className="text-white/50">
                Run or Submit your code to view test results.
              </p>
            ) : runOutput.submission ? (
              <div className="space-y-2">
                <div
                  className={`text-sm font-bold ${
                    runOutput.submission.status === "Accepted"
                      ? "text-[#00B8A3]"
                      : "text-[#FF375F]"
                  }`}
                >
                  {runOutput.submission.status}
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div className="p-2 rounded bg-[#1A1A1A]">
                    <div className="text-[10px] text-white/50 font-sans">Passed</div>
                    <div className="text-white">
                      {runOutput.submission.testCasesPassed}/
                      {runOutput.submission.totalTestCases}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#1A1A1A]">
                    <div className="text-[10px] text-white/50 font-sans">Score</div>
                    <div className="text-[#00B8A3]">
                      {runOutput.submission.score ?? 0} pts
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#1A1A1A]">
                    <div className="text-[10px] text-white/50 font-sans">Runtime</div>
                    <div className="text-white">
                      {runOutput.submission.runtime ?? 0}s
                    </div>
                  </div>
                </div>
                {runOutput.submission.errorMessage && (
                  <pre className="p-2.5 rounded-lg bg-[#FF375F]/10 border border-[#FF375F]/30 text-[#FF375F] font-mono whitespace-pre-wrap">
                    {runOutput.submission.errorMessage}
                  </pre>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div
                  className={`text-sm font-bold ${
                    runOutput.success ? "text-[#00B8A3]" : "text-[#FF375F]"
                  }`}
                >
                  {runOutput.success ? "Sample Tests Passed" : runOutput.errorMessage || runOutput.message || "Sample Tests Failed"}
                </div>
                {Array.isArray(runOutput.testCases) &&
                  runOutput.testCases.map((tc, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-[#1A1A1A] border border-white/10 space-y-1 font-mono"
                    >
                      <div
                        className={`font-sans font-semibold ${
                          tc.passed ? "text-[#00B8A3]" : "text-[#FF375F]"
                        }`}
                      >
                        Case {idx + 1}: {tc.passed ? "Passed" : "Failed"}
                      </div>
                      <div className="text-white/75">Input: {tc.input}</div>
                      <div className="text-white/75">Expected: {tc.expectedOutput}</div>
                      <div className="text-white/90">Output: {tc.actualOutput}</div>
                      {tc.error && <div className="text-[#FF375F]">{tc.error}</div>}
                    </div>
                  ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ContestTestDrawer;
