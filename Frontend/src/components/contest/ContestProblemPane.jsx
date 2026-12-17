import { CheckCircle2, FileText, History, Trophy } from "lucide-react";

const DIFF_PILL = {
  easy: "bg-[#00B8A3]/15 text-[#00B8A3]",
  medium: "bg-[#FFC01E]/15 text-[#FFC01E]",
  hard: "bg-[#FF375F]/15 text-[#FF375F]",
};

const ContestProblemPane = ({
  activeTab,
  onTabChange,
  problem,
  problemIndex = 0,
  submissions = [],
  leaderboard = [],
}) => {
  const isSolved = submissions.some((s) => s.status === "Accepted");
  const diffKey = String(problem?.difficulty || "easy").toLowerCase();

  return (
    <div className="h-full flex flex-col bg-[#262626] rounded-lg border border-white/10 overflow-hidden">
      {/* Tab Header */}
      <div className="flex items-center gap-1 px-3 py-2 bg-[#202020] border-b border-white/10 flex-shrink-0">
        {[
          { id: "description", label: "Description", icon: FileText },
          { id: "submissions", label: "Submissions", icon: History },
          { id: "leaderboard", label: "Leaderboard", icon: Trophy },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onTabChange(id)}
            className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === id
                ? "bg-white/15 text-white"
                : "text-white/55 hover:text-white"
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {activeTab === "description" && (
          <>
            {problem ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-xl font-bold text-white">
                    {problemIndex + 1}. {problem.title}
                  </h2>
                  {isSolved && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#00B8A3] flex-shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      Solved
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium capitalize ${
                      DIFF_PILL[diffKey] || "bg-white/10 text-white/75"
                    }`}
                  >
                    {problem.difficulty}
                  </span>
                  {(problem.tags || []).map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-0.5 rounded-full bg-white/10 text-white/70 text-xs capitalize"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="text-sm text-white/85 leading-relaxed whitespace-pre-wrap">
                  {problem.description}
                </div>

                {(problem.visibleTestCases || []).length > 0 && (
                  <div className="space-y-4 pt-2">
                    {problem.visibleTestCases.map((tc, idx) => (
                      <div key={idx} className="space-y-2">
                        <h3 className="text-xs font-bold text-white">
                          Example {idx + 1}:
                        </h3>
                        <div className="pl-3 border-l-2 border-white/15 space-y-1 font-mono text-xs text-white/80">
                          <div>
                            <span className="text-white/50 font-sans font-semibold">
                              Input:{" "}
                            </span>
                            <code className="bg-white/10 px-1.5 py-0.5 rounded">
                              {tc.input}
                            </code>
                          </div>
                          <div>
                            <span className="text-white/50 font-sans font-semibold">
                              Output:{" "}
                            </span>
                            <code className="bg-white/10 px-1.5 py-0.5 rounded">
                              {tc.output}
                            </code>
                          </div>
                          {tc.explanation && (
                            <div className="font-sans text-white/70 pt-0.5">
                              <span className="text-white/50 font-semibold">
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
            ) : (
              <p className="text-sm text-white/55">
                Select a contest problem to view its description.
              </p>
            )}
          </>
        )}

        {activeTab === "submissions" && (
          <div className="space-y-2">
            {submissions.map((s) => (
              <div
                key={s._id || s.id}
                className="p-3 rounded-lg bg-[#1A1A1A] border border-white/10 flex items-center justify-between text-xs"
              >
                <div className="space-y-0.5">
                  <div
                    className={`font-bold ${
                      s.status === "Accepted"
                        ? "text-[#00B8A3]"
                        : "text-[#FF375F]"
                    }`}
                  >
                    {s.status}
                  </div>
                  <div className="text-white/50">
                    {s.language} · {s.testCasesPassed ?? 0}/{s.totalTestCases ?? 0} cases
                  </div>
                </div>
                <div className="text-right font-mono text-white/65">
                  <div>{s.score ?? 0} pts</div>
                  <div className="text-[11px] text-white/45">
                    {s.submissionTime
                      ? new Date(s.submissionTime).toLocaleTimeString()
                      : ""}
                  </div>
                </div>
              </div>
            ))}
            {submissions.length === 0 && (
              <p className="text-xs text-white/55">
                No contest submissions for this problem yet.
              </p>
            )}
          </div>
        )}

        {activeTab === "leaderboard" && (
          <div className="space-y-2">
            {leaderboard.map((row, idx) => {
              const displayName =
                [row.userId?.firstName, row.userId?.lastName]
                  .filter(Boolean)
                  .join(" ")
                  .trim() ||
                row.userId?.name ||
                "Participant";
              return (
                <div
                  key={row.userId?._id || idx}
                  className="p-3 rounded-lg bg-[#1A1A1A] border border-white/10 flex items-center justify-between text-xs"
                >
                  <span className="font-semibold text-white">
                    #{row.teamRank || row.rank} {displayName}
                  </span>
                  <span className="text-white/60">
                    Solved: {row.problemsSolved}
                  </span>
                  <span className="font-bold text-[#00B8A3]">
                    {row.score} pts
                  </span>
                </div>
              );
            })}
            {leaderboard.length === 0 && (
              <p className="text-xs text-white/55">No leaderboard entries yet.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ContestProblemPane;
