import { useState } from "react";
import { Calendar, Trophy, Users } from "lucide-react";
import {
  formatArenaCountdown,
  resolveClientContestStatus,
} from "./ArenaContestBannerStrip";

const ArenaRightRail = ({
  selectedContest,
  serverNow,
  participants = [],
  participantMode = "individual",
  leaderboard = [],
  history = [],
  onRegister,
  onEnter,
  registeringId,
}) => {
  const [lbTab, setLbTab] = useState("leaderboard");

  const status = selectedContest
    ? resolveClientContestStatus(selectedContest, serverNow)
    : null;
  const targetMs =
    status === "live"
      ? new Date(selectedContest?.endTime || 0).getTime()
      : new Date(selectedContest?.startTime || 0).getTime();
  const remaining = Math.max(0, targetMs - serverNow);

  return (
    <aside className="space-y-4">
      {/* 1. Contest Schedule & Countdown Card */}
      <div className="rounded-xl bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cx-text-primary)]">
            <Calendar className="w-4 h-4 text-[#00B8A3]" />
            <span>{selectedContest ? selectedContest.name : "Contest Schedule"}</span>
          </div>
          {status && (
            <span className="text-[11px] font-mono text-[var(--cx-text-primary)]/60 uppercase">
              {status.replace("_", " ")}
            </span>
          )}
        </div>

        {selectedContest ? (
          <>
            <div className="rounded-lg bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] p-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-[var(--cx-text-primary)]/50">
                  {status === "live"
                    ? "Time Remaining"
                    : status === "completed"
                      ? "Contest Ended"
                      : status === "paused"
                        ? "Contest Paused"
                        : "Starts In"}
                </p>
                <p className="text-lg font-mono font-bold text-[#00B8A3]">
                  {status === "completed" || status === "cancelled"
                    ? "00:00:00"
                    : formatArenaCountdown(remaining)}
                </p>
              </div>
              {!selectedContest.isRegistered &&
              (status === "registration_open" || status === "live") ? (
                <button
                  type="button"
                  disabled={registeringId === selectedContest._id}
                  onClick={() => onRegister(selectedContest._id)}
                  className="px-3 py-1.5 rounded-lg bg-[#FFA116] text-black text-xs font-bold"
                >
                  {registeringId === selectedContest._id ? "Joining..." : "Register"}
                </button>
              ) : selectedContest.isRegistered && status === "live" ? (
                <button
                  type="button"
                  onClick={() => onEnter(selectedContest._id)}
                  className="px-3 py-1.5 rounded-lg bg-[#2CBB5D] text-black text-xs font-bold"
                >
                  Enter
                </button>
              ) : null}
            </div>
            <p className="text-[11px] text-[var(--cx-text-primary)]/50">
              {new Date(selectedContest.startTime).toLocaleString()} –{" "}
              {new Date(selectedContest.endTime).toLocaleTimeString()}
            </p>
          </>
        ) : (
          <p className="text-xs text-[var(--cx-text-primary)]/55">
            Select or wait for a scheduled contest to view countdown details.
          </p>
        )}
      </div>

      {/* 2. Participants Card (Global or Team-scoped) */}
      <div className="rounded-xl bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--cx-text-primary)] flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-[#FFA116]" />
            <span>
              {participantMode === "team"
                ? "Team Participants"
                : "Contest Participants"}
            </span>
          </h3>
          <span className="text-xs text-[var(--cx-text-primary)]/50 font-mono">
            {participants.length}
          </span>
        </div>

        <div className="space-y-1.5 max-h-48 overflow-y-auto">
          {participants.map((p, idx) => (
            <div
              key={p.userId || idx}
              className="px-3 py-2 rounded-lg bg-[var(--cx-bg-canvas)] flex items-center justify-between text-xs"
            >
              <span className="text-[var(--cx-text-primary)]/90 font-medium truncate">
                {p.username}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                  p.status === "Submitted"
                    ? "bg-[#00B8A3]/15 text-[#00B8A3]"
                    : "bg-white/10 text-[var(--cx-text-primary)]/70"
                }`}
              >
                {p.status}
              </span>
            </div>
          ))}
          {participants.length === 0 && (
            <p className="text-xs text-[var(--cx-text-primary)]/50">
              {selectedContest
                ? "No registered participants yet."
                : "Select a contest to view participants."}
            </p>
          )}
        </div>
      </div>

      {/* 3. Leaderboard & Personal History Card */}
      <div className="rounded-xl bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLbTab("leaderboard")}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                lbTab === "leaderboard"
                  ? "bg-white/15 text-[var(--cx-text-primary)]"
                  : "text-[var(--cx-text-primary)]/55 hover:text-[var(--cx-text-primary)]"
              }`}
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => setLbTab("history")}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                lbTab === "history"
                  ? "bg-white/15 text-[var(--cx-text-primary)]"
                  : "text-[var(--cx-text-primary)]/55 hover:text-[var(--cx-text-primary)]"
              }`}
            >
              My History
            </button>
          </div>
          <Trophy className="w-3.5 h-3.5 text-[#FFC01E]" />
        </div>

        {lbTab === "leaderboard" ? (
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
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
                  className="px-3 py-2 rounded-lg bg-[var(--cx-bg-canvas)] flex items-center justify-between text-xs gap-2"
                >
                  <span className="font-semibold text-[var(--cx-text-primary)] truncate">
                    #{row.teamRank || row.rank} {displayName}
                  </span>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="text-[var(--cx-text-primary)]/55">{row.problemsSolved} solved</span>
                    <span className="font-bold text-[#00B8A3]">{row.score} pts</span>
                  </div>
                </div>
              );
            })}
            {leaderboard.length === 0 && (
              <p className="text-xs text-[var(--cx-text-primary)]/50">No submissions ranked yet.</p>
            )}
          </div>
        ) : (
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {history.map((h, idx) => (
              <div
                key={h.contestId || idx}
                className="px-3 py-2 rounded-lg bg-[var(--cx-bg-canvas)] flex items-center justify-between text-xs"
              >
                <span className="text-[var(--cx-text-primary)] truncate">
                  {h.name || h.contestName || "Contest"}
                </span>
                <span className="text-[#FFC01E] font-mono">
                  #{h.rank || "-"} · {h.score ?? 0} pts
                </span>
              </div>
            ))}
            {history.length === 0 && (
              <p className="text-xs text-[var(--cx-text-primary)]/50">No past contest history yet.</p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

export default ArenaRightRail;
