import { StudyCard } from "../shared/StudyPrimitives";

const DSAProgressCard = ({
  stats = { total: 0, solved: 0, easy: 0, medium: 0, hard: 0 },
  solvedByDifficulty = { easy: 0, medium: 0, hard: 0 },
  loading = false,
}) => {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const total = Math.max(1, stats.total || 0);

  const basicRatio = (solvedByDifficulty.easy || 0) / total;
  const coreRatio = (solvedByDifficulty.medium || 0) / total;
  const proRatio = (solvedByDifficulty.hard || 0) / total;

  const basicLen = basicRatio * circumference;
  const coreLen = coreRatio * circumference;
  const proLen = proRatio * circumference;

  return (
    <StudyCard className="p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#F4F4F5]">DSA Progress</h3>
        <span className="text-[11px] text-[#71717A]">
          {stats.total > 0
            ? `${Math.round(((stats.solved || 0) / stats.total) * 100)}%`
            : "0%"}
        </span>
      </div>

      {loading ? (
        <div className="h-28 rounded-lg bg-[#1C1C1F] animate-pulse" />
      ) : (
        <div className="flex items-center justify-between gap-4">
          {/* Donut Chart */}
          <div className="relative w-28 h-28 flex-shrink-0 flex items-center justify-center">
            <svg className="w-28 h-28 -rotate-90" viewBox="0 0 110 110">
              <circle
                cx="55"
                cy="55"
                r={radius}
                fill="none"
                stroke="#232326"
                strokeWidth="8"
              />
              {basicLen > 0 && (
                <circle
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke="#22C55E"
                  strokeWidth="8"
                  strokeDasharray={`${basicLen} ${circumference}`}
                  strokeDashoffset={0}
                  strokeLinecap="round"
                />
              )}
              {coreLen > 0 && (
                <circle
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="8"
                  strokeDasharray={`${coreLen} ${circumference}`}
                  strokeDashoffset={-basicLen}
                  strokeLinecap="round"
                />
              )}
              {proLen > 0 && (
                <circle
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth="8"
                  strokeDasharray={`${proLen} ${circumference}`}
                  strokeDashoffset={-(basicLen + coreLen)}
                  strokeLinecap="round"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold text-[#F4F4F5] leading-none">
                {stats.solved}
              </span>
              <span className="text-[11px] text-[#71717A] mt-0.5">
                / {stats.total}
              </span>
            </div>
          </div>

          {/* Breakdown */}
          <div className="flex-1 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#A1A1AA]">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                Basic
              </span>
              <span className="font-mono text-[#F4F4F5]">
                {solvedByDifficulty.easy}
                <span className="text-[#71717A]"> / {stats.easy}</span>
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#A1A1AA]">
                <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                Core
              </span>
              <span className="font-mono text-[#F4F4F5]">
                {solvedByDifficulty.medium}
                <span className="text-[#71717A]"> / {stats.medium}</span>
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[#A1A1AA]">
                <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
                Pro
              </span>
              <span className="font-mono text-[#F4F4F5]">
                {solvedByDifficulty.hard}
                <span className="text-[#71717A]"> / {stats.hard}</span>
              </span>
            </div>
          </div>
        </div>
      )}
    </StudyCard>
  );
};

export default DSAProgressCard;
