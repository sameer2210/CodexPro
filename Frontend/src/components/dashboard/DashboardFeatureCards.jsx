import {
  AcademicCapIcon,
  ArrowRightIcon,
  TrophyIcon,
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import {
  cardHoverProps,
  fadeUpVariant,
  pillButtonMotion,
  staggerContainerVariant,
} from "../../lib/motion";
import Badge from "../ui/Badge";

const CardArchitecturalMotif = ({ type, isDarkMode }) => {
  const strokeColor = isDarkMode
    ? "rgba(255, 255, 255, 0.14)"
    : "rgba(0, 0, 0, 0.10)";
  const accentFill = isDarkMode
    ? "rgba(255, 255, 255, 0.08)"
    : "rgba(0, 0, 0, 0.06)";

  if (type === "study") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none select-none relative w-12 h-12 flex items-center justify-center"
      >
        <span
          className="w-11 h-11 rounded-full border-[5px] border-r-transparent"
          style={{ borderColor: strokeColor, borderRightColor: "transparent" }}
        />
        <span
          className="absolute w-4 h-4 rounded-full"
          style={{ backgroundColor: accentFill }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none flex items-center"
    >
      <span
        className="w-7 h-7 rounded-full border-[4px]"
        style={{ borderColor: strokeColor }}
      />
      <span
        className="w-7 h-7 rounded-full border-[4px] -ml-2"
        style={{ borderColor: strokeColor }}
      />
    </div>
  );
};

const DashboardFeatureCards = () => {
  const navigate = useNavigate();
  const { isDarkMode } = useTheme();

  const cardSurfaceStyles = {
    study: {
      background: isDarkMode
        ? "linear-gradient(145deg, rgba(119, 140, 150, 0.28) 0%, rgba(119, 140, 150, 0.10) 52%, var(--cx-bg-surface) 100%)"
        : "linear-gradient(145deg, var(--cx-accent-sky-soft) 0%, rgba(188, 230, 250, 0.38) 52%, var(--cx-bg-surface) 100%)",
      borderColor: isDarkMode
        ? "rgba(188, 230, 250, 0.24)"
        : "rgba(119, 140, 150, 0.30)",
      iconBg: "var(--cx-accent-sky)",
      ctaBg: "var(--cx-cta-bg)",
      ctaText: "var(--cx-cta-text)",
    },
    arena: {
      background: isDarkMode
        ? "linear-gradient(145deg, rgba(196, 240, 65, 0.18) 0%, rgba(196, 240, 65, 0.06) 52%, var(--cx-bg-surface) 100%)"
        : "linear-gradient(145deg, rgba(212, 243, 90, 0.32) 0%, rgba(224, 246, 97, 0.14) 52%, var(--cx-bg-surface) 100%)",
      borderColor: isDarkMode
        ? "rgba(196, 240, 65, 0.30)"
        : "rgba(138, 168, 142, 0.42)",
      iconBg: "var(--cx-accent-lime)",
      ctaBg: "var(--cx-accent-lime)",
      ctaText: "#0E0E10",
    },
  };

  return (
    <section
      aria-label="Study and Arena Workspaces"
      className="rounded-[20px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-5 sm:p-6 shadow-[var(--cx-shadow-card)] transition-colors duration-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
        <div>
          <span className="font-script text-2xl text-[var(--cx-text-secondary)] block leading-none mb-1">
            core workspaces
          </span>
          <h2 className="text-xl sm:text-2xl font-medium tracking-[-0.03em] text-[var(--cx-text-primary)]">
            Learn, practice, and compete
          </h2>
        </div>
        <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
          Study · Arena
        </span>
      </div>

      <motion.div
        variants={staggerContainerVariant}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch"
      >
        {/* 01 — Study Card */}
        <motion.article
          variants={fadeUpVariant}
          custom={0}
          {...cardHoverProps}
          style={{
            background: cardSurfaceStyles.study.background,
            borderColor: cardSurfaceStyles.study.borderColor,
          }}
          className="group relative rounded-[18px] border p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-[var(--cx-shadow-card)] transition-colors duration-200 overflow-hidden"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center text-black shrink-0 border border-black/10 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
                  style={{ backgroundColor: cardSurfaceStyles.study.iconBg }}
                >
                  <AcademicCapIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)] block">
                    01 · Learning
                  </span>
                  <h3 className="text-lg sm:text-xl font-medium tracking-[-0.02em] text-[var(--cx-text-primary)] truncate">
                    Study Dashboard
                  </h3>
                </div>
              </div>
              <Badge tone="sky">DSA · System Design</Badge>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-[var(--cx-text-secondary)]">
              Build deep problem-solving intuition with curated DSA practice sets, PrepHub roadmaps, System Design modules, Planly, and interactive visualizers.
            </p>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "DSA Practice", path: "/study/dsa" },
                { label: "Visualizers", path: "/study/visualizer" },
                { label: "System Design", path: "/study/system-design" },
              ].map((pill) => (
                <button
                  key={pill.path}
                  type="button"
                  onClick={() => navigate(pill.path)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--cx-border-default)] bg-[var(--cx-bg-canvas)]/80 text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)] transition-colors cursor-pointer"
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <CardArchitecturalMotif type="study" isDarkMode={isDarkMode} />
            <motion.button
              type="button"
              {...pillButtonMotion}
              onClick={() => navigate("/study")}
              style={{
                backgroundColor: cardSurfaceStyles.study.ctaBg,
                color: cardSurfaceStyles.study.ctaText,
              }}
              className="group/cta h-9 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-opacity hover:opacity-90 cursor-pointer shrink-0"
            >
              <span>Open Study</span>
              <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
            </motion.button>
          </div>
        </motion.article>

        {/* 02 — Arena Card */}
        <motion.article
          variants={fadeUpVariant}
          custom={0.06}
          {...cardHoverProps}
          style={{
            background: cardSurfaceStyles.arena.background,
            borderColor: cardSurfaceStyles.arena.borderColor,
          }}
          className="group relative rounded-[18px] border p-5 sm:p-6 flex flex-col justify-between gap-5 shadow-[var(--cx-shadow-card)] transition-colors duration-200 overflow-hidden"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center text-black shrink-0 border border-black/10 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
                  style={{ backgroundColor: cardSurfaceStyles.arena.iconBg }}
                >
                  <TrophyIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)] block">
                    02 · Competition
                  </span>
                  <h3 className="text-lg sm:text-xl font-medium tracking-[-0.02em] text-[var(--cx-text-primary)] truncate">
                    Arena Dashboard
                  </h3>
                </div>
              </div>
              <Badge tone="lime">Contests · POTD</Badge>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed text-[var(--cx-text-secondary)]">
              Compete in server-synchronized coding contests, solve the daily challenge, run code in isolated Judge0 sandboxes, and climb live leaderboards.
            </p>

            <div className="flex flex-wrap gap-1.5">
              {["Live Contests", "Judge0 Sandbox", "Leaderboards"].map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas)]/75 text-[var(--cx-text-secondary)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <CardArchitecturalMotif type="arena" isDarkMode={isDarkMode} />
            <motion.button
              type="button"
              {...pillButtonMotion}
              onClick={() => navigate("/arena")}
              style={{
                backgroundColor: cardSurfaceStyles.arena.ctaBg,
                color: cardSurfaceStyles.arena.ctaText,
              }}
              className="group/cta h-9 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 hover:brightness-95 transition-all cursor-pointer shrink-0"
            >
              <span>Enter Arena</span>
              <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
            </motion.button>
          </div>
        </motion.article>
      </motion.div>
    </section>
  );
};

export default DashboardFeatureCards;
