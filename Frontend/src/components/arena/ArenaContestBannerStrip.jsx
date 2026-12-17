import { Clock, Trophy, Users } from "lucide-react";

const STATUS_STYLES = {
  live: "bg-[#00B8A3]/15 text-[#00B8A3] border-[#00B8A3]/30",
  registration_open: "bg-amber-500/15 text-[#FFC01E] border-[#FFC01E]/30",
  scheduled: "bg-slate-500/15 text-slate-300 border-white/10",
  registration_closed: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  paused: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  completed: "bg-white/10 text-white/60 border-white/10",
  cancelled: "bg-red-500/15 text-[#FF375F] border-[#FF375F]/30",
};

const STATUS_LABELS = {
  live: "Live",
  registration_open: "Registration Open",
  scheduled: "Scheduled",
  registration_closed: "Reg. Closed",
  paused: "Paused",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const formatArenaCountdown = (ms) => {
  if (ms <= 0) return "00:00:00";
  const sec = Math.floor(ms / 1000);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
};

export const resolveClientContestStatus = (contest, serverNow) => {
  if (!contest) return "scheduled";
  if (["draft", "paused", "cancelled"].includes(contest.status)) {
    return contest.status;
  }
  const startMs = new Date(contest.startTime).getTime();
  const endMs = new Date(contest.endTime).getTime();
  if (serverNow > endMs) return "completed";
  if (serverNow >= startMs) return "live";

  const regCloseMs = contest.registrationCloseAt
    ? new Date(contest.registrationCloseAt).getTime()
    : null;
  const regOpenMs = contest.registrationOpenAt
    ? new Date(contest.registrationOpenAt).getTime()
    : null;

  if (regCloseMs !== null && serverNow >= regCloseMs) {
    return "registration_closed";
  }
  if (regOpenMs === null || serverNow >= regOpenMs) {
    return "registration_open";
  }
  return "scheduled";
};

const ArenaContestBannerStrip = ({
  contests = [],
  selectedContestId,
  serverNow,
  registeringId,
  loading,
  onSelect,
  onRegister,
  onEnter,
}) => {
  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-label="Loading contests">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-36 rounded-xl bg-[#262626] border border-white/10 animate-pulse p-4"
          />
        ))}
      </div>
    );
  }

  if (!contests.length) {
    return (
      <div className="rounded-xl bg-[#262626] border border-white/10 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-500/15 flex items-center justify-center text-[#FFC01E]">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">No contests scheduled yet</p>
            <p className="text-xs text-white/60">
              Practice problems below while waiting for the next Arena contest.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const featured = contests.slice(0, 3);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {featured.map((contest, idx) => {
        const status = resolveClientContestStatus(contest, serverNow);
        const startMs = new Date(contest.startTime).getTime();
        const endMs = new Date(contest.endTime).getTime();
        const targetMs = status === "live" ? endMs : startMs;
        const remaining = Math.max(0, targetMs - serverNow);
        const isSelected = String(selectedContestId) === String(contest._id);
        const canRegister =
          !contest.isRegistered &&
          (status === "registration_open" || status === "live");

        const gradientAccents = [
          "from-[#1f2937] via-[#262626] to-[#1a1a1a]",
          "from-[#2d2417] via-[#262626] to-[#1a1a1a]",
          "from-[#162836] via-[#262626] to-[#1a1a1a]",
        ];

        return (
          <div
            key={contest._id}
            role="button"
            tabIndex={0}
            onClick={() => onSelect(contest._id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(contest._id);
              }
            }}
            className={`rounded-xl bg-gradient-to-br ${
              gradientAccents[idx % gradientAccents.length]
            } border p-4 flex flex-col justify-between gap-3 cursor-pointer transition-all ${
              isSelected
                ? "border-[#00B8A3] ring-1 ring-[#00B8A3]/40"
                : "border-white/10 hover:border-white/25"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-white line-clamp-1">
                  {contest.name}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                    STATUS_STYLES[status] || STATUS_STYLES.scheduled
                  }`}
                >
                  {STATUS_LABELS[status] || status}
                </span>
              </div>
              {contest.description && (
                <p className="text-xs text-white/60 line-clamp-1">
                  {contest.description}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-white/70 font-mono">
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#00B8A3]" />
                {status === "completed"
                  ? "Ended"
                  : status === "cancelled"
                    ? "Cancelled"
                    : status === "paused"
                      ? "Paused"
                      : `${status === "live" ? "Ends" : "Starts"} ${formatArenaCountdown(remaining)}`}
              </span>
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                {contest.participantCount ?? 0}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {canRegister ? (
                <button
                  type="button"
                  disabled={registeringId === contest._id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRegister(contest._id);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#FFA116] hover:bg-[#ffb340] text-black text-xs font-bold transition-colors disabled:opacity-50"
                >
                  {registeringId === contest._id ? "Joining..." : "Register"}
                </button>
              ) : contest.isRegistered && status === "live" ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEnter(contest._id);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#2CBB5D] hover:bg-[#34d068] text-black text-xs font-bold transition-colors"
                >
                  Enter Contest
                </button>
              ) : contest.isRegistered ? (
                <span className="text-xs font-semibold text-[#00B8A3]">
                  Registered
                </span>
              ) : (
                <span className="text-xs text-white/45">
                  {status === "completed" ? "View Rankings" : "Details"}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ArenaContestBannerStrip;
