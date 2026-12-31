import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Badge from "../components/ui/Badge";
import Button from "../components/ui/Button";
import {
  fadeUpVariant,
  MOTION_DURATION,
  MOTION_EASE,
  staggerContainerVariant,
  VIEWPORT_CONFIG,
} from "../lib/motion";

const BAUHAUS_TILES = [
  { bg: "var(--cx-accent-sky)", shape: "square" },
  { bg: "var(--cx-accent-sage)", shape: "square" },
  { bg: "var(--cx-accent-coral)", shape: "triangle-tl" },
  { bg: "transparent", shape: "empty" },
  { bg: "var(--cx-accent-lime)", shape: "square" },
  { bg: "var(--cx-accent-sage)", shape: "square" },
  { bg: "var(--cx-accent-lime)", shape: "square" },
  { bg: "var(--cx-accent-coral)", shape: "diamond" },
  { bg: "var(--cx-accent-amber)", shape: "square" },
  { bg: "transparent", shape: "empty" },

  { bg: "transparent", shape: "empty" },
  { bg: "var(--cx-accent-lime)", shape: "circle" },
  { bg: "var(--cx-accent-amber)", shape: "square" },
  { bg: "var(--cx-accent-coral)", shape: "triangle-br" },
  { bg: "var(--cx-accent-sky)", shape: "square" },
  { bg: "var(--cx-accent-coral)", shape: "center-dot" },
  { bg: "var(--cx-accent-sky)", shape: "square" },
  { bg: "var(--cx-accent-sage)", shape: "quarter-br" },
  { bg: "var(--cx-accent-sage)", shape: "quarter-br" },
  { bg: "var(--cx-accent-lime)", shape: "square" },

  { bg: "var(--cx-accent-sage)", shape: "square" },
  { bg: "var(--cx-accent-lime)", shape: "square" },
  { bg: "transparent", shape: "empty" },
  { bg: "var(--cx-accent-sage)", shape: "square" },
  { bg: "var(--cx-accent-coral)", shape: "square" },
  { bg: "var(--cx-accent-sage)", shape: "arch" },
  { bg: "var(--cx-accent-lime)", shape: "square" },
  { bg: "var(--cx-accent-sky)", shape: "square" },
  { bg: "var(--cx-accent-lime)", shape: "square" },
  { bg: "var(--cx-accent-lime)", shape: "square" },
];

const BauhausTile = ({ tile, index }) => {
  if (tile.shape === "empty") {
    return <div className="aspect-square" />;
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        duration: MOTION_DURATION.normal,
        delay: 0.15 + (index % 10) * 0.03,
        ease: MOTION_EASE.primary,
      }}
      whileHover={{ scale: 1.04, transition: { duration: 0.2 } }}
      className="aspect-square relative overflow-hidden flex items-center justify-center"
    >
      {tile.shape === "square" && (
        <div className="w-full h-full" style={{ backgroundColor: tile.bg }} />
      )}
      {tile.shape === "circle" && (
        <div
          className="w-full h-full rounded-full"
          style={{ backgroundColor: tile.bg }}
        />
      )}
      {tile.shape === "center-dot" && (
        <div
          className="w-full h-full rounded-full flex items-center justify-center"
          style={{ backgroundColor: tile.bg }}
        >
          <span className="w-3.5 h-3.5 rounded-full border-[2.5px] border-black" />
        </div>
      )}
      {tile.shape === "diamond" && (
        <div
          className="w-[72%] h-[72%] rotate-45"
          style={{ backgroundColor: tile.bg }}
        />
      )}
      {tile.shape === "triangle-tl" && (
        <div
          className="w-full h-full"
          style={{
            backgroundColor: tile.bg,
            clipPath: "polygon(0 100%, 100% 0, 100% 100%)",
          }}
        />
      )}
      {tile.shape === "triangle-br" && (
        <div
          className="w-full h-full"
          style={{
            backgroundColor: tile.bg,
            clipPath: "polygon(0 0, 100% 0, 0 100%)",
          }}
        />
      )}
      {tile.shape === "quarter-br" && (
        <div
          className="w-full h-full rounded-br-full"
          style={{ backgroundColor: tile.bg }}
        />
      )}
      {tile.shape === "arch" && (
        <div
          className="w-full h-full rounded-t-full"
          style={{ backgroundColor: tile.bg }}
        />
      )}
    </motion.div>
  );
};

const STACKED_SHOWCASE = [
  {
    index: "1/3",
    title: "Code together in real time",
    description:
      "Spin up isolated team workspaces or individual rooms with live operational-transform editing, chat, and WebRTC calls.",
    tone: "var(--cx-accent-lime)",
    bullets: [
      "Operational-transform sync in Monaco Editor",
      "Real-time Socket.IO rooms & presence",
      "Peer-to-peer WebRTC audio & video",
      "Role-aware team & invite permissions",
    ],
    previewTitle: "Collab Room",
    previewItems: [
      { tag: "Active", tagBg: "var(--cx-accent-sky)", label: "OT Document Sync" },
      { tag: "Live", tagBg: "var(--cx-accent-coral)", label: "Socket.IO Presence" },
      { tag: "Ready", tagBg: "var(--cx-accent-sage)", label: "WebRTC Mesh Call" },
    ],
  },
  {
    index: "2/3",
    title: "Master DSA & System Design",
    description:
      "Follow structured learning tracks with interactive algorithm visualizers, daily tasks, and guided Gemini AI hints.",
    tone: "var(--cx-accent-sky)",
    bullets: [
      "Curated DSA practice sets & difficulty tiers",
      "Interactive Tree, Graph, DP & Array visualizers",
      "System Design & Planly study modules",
      "Progressive AI mentor without spoilers",
    ],
    previewTitle: "Study Track",
    previewItems: [
      { tag: "Basic", tagBg: "var(--cx-accent-lime)", label: "Arrays & Two Pointers" },
      { tag: "Core", tagBg: "var(--cx-accent-amber)", label: "Graphs & Shortest Path" },
      { tag: "Pro", tagBg: "var(--cx-accent-coral)", label: "Dynamic Programming" },
    ],
  },
  {
    index: "3/3",
    title: "Compete in live Arena contests",
    description:
      "Test your speed and accuracy with server-synchronized countdowns, sandboxed Judge0 execution, and live leaderboards.",
    tone: "var(--cx-accent-coral)",
    bullets: [
      "Sandboxed Judge0 execution across 11 languages",
      "Server-synchronized contest countdowns",
      "Automated contest ranking & history",
      "Problem of the Day (POTD) challenges",
    ],
    previewTitle: "Arena Hub",
    previewItems: [
      { tag: "Judge0", tagBg: "var(--cx-accent-lime)", label: "Sandboxed Runner" },
      { tag: "Synced", tagBg: "var(--cx-accent-sky)", label: "Authoritative Timer" },
      { tag: "Ranked", tagBg: "var(--cx-accent-amber)", label: "Live Leaderboard" },
    ],
  },
];

const FEATURE_GROUPS = [
  {
    category: "Collaborate",
    heading: "Keep every project moving",
    cards: [
      {
        title: "Real-Time Code Editor",
        description: "Monaco-powered editor with multi-cursor OT sync and instant output.",
        tone: "var(--cx-accent-sky)",
        motif: "ring",
      },
      {
        title: "AI Code Review",
        description: "Structured Gemini AI feedback on complexity, edge cases, and clarity.",
        tone: "var(--cx-accent-coral)",
        motif: "bars",
      },
      {
        title: "Team Chat & Calls",
        description: "Persistent DM/group messaging with sequence ordering and WebRTC calls.",
        tone: "var(--cx-accent-amber)",
        motif: "arc",
      },
    ],
  },
  {
    category: "Learn & Compete",
    heading: "Practice, visualize, and ship",
    cards: [
      {
        title: "DSA Visualizers",
        description: "Step-by-step playback for arrays, trees, graphs, stacks, and queues.",
        tone: "var(--cx-accent-lime-soft)",
        motif: "dots",
      },
      {
        title: "Judge0 Execution",
        description: "Isolated sandbox execution with test-case verification and runtime metrics.",
        tone: "var(--cx-accent-sky-muted)",
        motif: "burst",
      },
      {
        title: "Contest Leaderboards",
        description: "Timed contests with authoritative server clocks and submission history.",
        tone: "var(--cx-accent-sage)",
        motif: "infinity",
      },
    ],
  },
];

const WORKFLOW_STEPS = [
  {
    num: "01",
    badge: "Live",
    tone: "var(--cx-accent-sky)",
    title: "Choose your workspace",
    items: [
      "Individual Academy account or Team Workspace",
      "Email OTP, Mobile OTP, or Google Sign-In",
      "Strict token isolation between domains",
    ],
  },
  {
    num: "02",
    badge: "Live",
    tone: "var(--cx-accent-amber)",
    title: "Build, study & collaborate",
    items: [
      "Create projects or join live Collab rooms",
      "Follow Study roadmaps and DSA visualizers",
      "Get progressive AI mentor guidance",
    ],
  },
  {
    num: "03",
    badge: "Live",
    tone: "var(--cx-accent-sage)",
    title: "Execute & compete",
    items: [
      "Run & submit code via Judge0 sandbox",
      "Enter Arena contests and POTD challenges",
      "Track streaks, stats, and leaderboard rank",
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: "What is the difference between Individual and Team accounts?",
    a: "Individual Academy accounts power your personal Study, DSA, and Arena progress, while Team Workspaces manage shared projects, team invitations, and group collaboration. Both sessions stay strictly isolated.",
  },
  {
    q: "How does CodeX execute submitted code safely?",
    a: "All code runs through an isolated Judge0 execution service supporting 11 languages—never inside the Node/Express host process.",
  },
  {
    q: "Does the AI mentor give away full solutions?",
    a: "No. CodeX's AI mentor is designed for progressive hints, complexity analysis, and code review so you build real problem-solving intuition.",
  },
  {
    q: "Can I use CodeX on tablet and mobile?",
    a: "Yes. Navigation, Study dashboards, Arena tables, and Chat adapt cleanly down to 320px viewports, while split-pane coding views stack for smaller screens.",
  },
];

const CardMotif = ({ motif }) => {
  switch (motif) {
    case "ring":
      return (
        <div className="w-16 h-16 rounded-full border-[10px] border-black border-r-transparent" />
      );
    case "bars":
      return (
        <div className="flex items-end gap-1.5 h-14">
          {[40, 56, 48, 56, 36, 52].map((h, i) => (
            <span
              key={i}
              className="w-2 bg-black rounded-sm"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      );
    case "arc":
      return <div className="w-20 h-10 bg-black rounded-tr-full" />;
    case "dots":
      return (
        <div className="flex items-center gap-1.5">
          {[16, 28, 20, 14].map((h, i) => (
            <span
              key={i}
              className="w-2.5 bg-black rounded-full"
              style={{ height: `${h}px` }}
            />
          ))}
        </div>
      );
    case "burst":
      return (
        <div className="w-14 h-14 rounded-full border-[6px] border-dashed border-black" />
      );
    default:
      return (
        <div className="flex items-center">
          <span className="w-9 h-9 rounded-full border-[6px] border-black" />
          <span className="w-9 h-9 rounded-full border-[6px] border-black -ml-2" />
        </div>
      );
  }
};

const Landing = () => {
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState(0);
  const { scrollY } = useScroll();
  const heroGridY = useTransform(scrollY, [0, 600], [0, 40]);

  return (
    <div className="min-h-screen bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] overflow-x-hidden">
      {/* 1. HERO SECTION */}
      <section className="relative pt-28 sm:pt-36 pb-12 px-4 sm:px-8">
        <div className="max-w-[1280px] mx-auto border-x border-[var(--cx-grid-line)] relative">
          {/* Top Grid Header */}
          <div className="px-4 sm:px-10 pb-12 sm:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end border-b border-[var(--cx-grid-line)] relative">
            <div className="lg:col-span-7">
              <motion.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: MOTION_DURATION.slow, ease: MOTION_EASE.primary }}
                className="text-4xl sm:text-6xl lg:text-[76px] font-medium tracking-[-0.04em] leading-[0.98]"
              >
                One workspace for
                <br />
                all your code
              </motion.h1>
            </div>
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: MOTION_DURATION.slow,
                delay: 0.12,
                ease: MOTION_EASE.primary,
              }}
              className="lg:col-span-5 space-y-5"
            >
              <p className="text-base sm:text-lg leading-[1.4] tracking-[-0.02em] text-[var(--cx-text-secondary)]">
                The all-in-one engineering platform for students and teams. Keep
                projects, DSA practice, AI mentorship, and live contests
                connected.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="dual"
                  onClick={() => navigate("/register")}
                >
                  Start coding free
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate("/login")}
                >
                  Sign in
                </Button>
              </div>
            </motion.div>

            {/* Intersection node markers */}
            <span className="loopsii-node absolute -bottom-[2.5px] -left-[2.5px]" />
            <span className="loopsii-node absolute -bottom-[2.5px] -right-[2.5px]" />
          </div>

          {/* Architectural labels */}
          <div className="flex items-center justify-between px-4 sm:px-6 py-2 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
            <span>Collaboration</span>
            <span>Judge0 Execution</span>
          </div>

          {/* Bauhaus Geometric Tile Matrix */}
          <motion.div
            style={{ y: heroGridY }}
            className="px-4 sm:px-6 py-4 loopsii-microgrid border-y border-[var(--cx-grid-line)] relative"
          >
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1 sm:gap-1.5 max-w-[1120px] mx-auto">
              {BAUHAUS_TILES.map((tile, idx) => (
                <BauhausTile key={idx} tile={tile} index={idx} />
              ))}
            </div>
            <span className="loopsii-node absolute -bottom-[2.5px] -left-[2.5px]" />
            <span className="loopsii-node absolute -bottom-[2.5px] -right-[2.5px]" />
          </motion.div>

          <div className="flex items-center justify-between px-4 sm:px-6 py-2 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
            <span>DSA & Study</span>
            <span>Arena Contests</span>
          </div>
        </div>
      </section>

      {/* 2. EDITORIAL NARRATIVE BREAK */}
      <section
        id="why-codex"
        className="py-24 sm:py-32 px-4 sm:px-8 text-center"
      >
        <motion.div
          variants={fadeUpVariant}
          initial="hidden"
          whileInView="visible"
          viewport={VIEWPORT_CONFIG}
          className="max-w-3xl mx-auto space-y-3"
        >
          <p className="font-script text-2xl sm:text-3xl text-[var(--cx-text-secondary)]">
            the fragmented stack
          </p>
          <h2 className="text-3xl sm:text-5xl lg:text-[56px] font-medium tracking-[-0.04em] leading-[1.05]">
            Your learning shouldn&apos;t live in five tabs
          </h2>
        </motion.div>
      </section>

      {/* 3. STACKED STICKY SHOWCASE CARDS */}
      <section className="pb-24 px-4 sm:px-8">
        <div className="max-w-[1120px] mx-auto space-y-8">
          <motion.div
            variants={fadeUpVariant}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_CONFIG}
            className="text-center mb-12"
          >
            <h2 className="text-3xl sm:text-5xl font-medium tracking-[-0.04em] leading-[1.05]">
              Everything around
              <br />
              your code, handled
            </h2>
          </motion.div>

          {STACKED_SHOWCASE.map((item, idx) => (
            <motion.div
              key={item.index}
              variants={fadeUpVariant}
              custom={idx * 0.06}
              initial="hidden"
              whileInView="visible"
              viewport={VIEWPORT_CONFIG}
              className="rounded-[24px] overflow-hidden border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] shadow-[var(--cx-shadow-card)] grid grid-cols-1 lg:grid-cols-2"
            >
              {/* Left 50%: White info + hairline bullets */}
              <div className="p-7 sm:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-3">
                  <span className="font-script text-2xl text-[var(--cx-text-secondary)] block">
                    {item.index}
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-medium tracking-[-0.03em]">
                    {item.title}
                  </h3>
                  <p className="text-sm sm:text-base text-[var(--cx-text-secondary)] leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <ul className="divide-y divide-[var(--cx-border-subtle)] border-t border-[var(--cx-border-subtle)]">
                  {item.bullets.map((bullet) => (
                    <li
                      key={bullet}
                      className="py-3 text-sm flex items-center gap-3 text-[var(--cx-text-primary)]"
                    >
                      <span className="w-1.5 h-1.5 bg-[var(--cx-text-primary)] flex-shrink-0" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Right 50%: Pastel canvas + clean UI preview */}
              <div
                className="p-7 sm:p-10 flex items-center justify-center"
                style={{ backgroundColor: item.tone }}
              >
                <div className="w-full max-w-md rounded-[16px] bg-white text-black p-5 shadow-md space-y-4">
                  <div className="flex items-center justify-between border-b border-black/10 pb-3">
                    <span className="text-sm font-medium tracking-tight">
                      {item.previewTitle}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-black/50">
                      CodeX OS
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {item.previewItems.map((pi) => (
                      <div
                        key={pi.label}
                        className="flex items-center justify-between rounded-xl border border-black/10 px-3.5 py-2.5 bg-[#FAFAFA]"
                      >
                        <span className="text-xs font-medium">{pi.label}</span>
                        <span
                          className="text-[10px] font-medium px-2 py-0.5 rounded-full text-black"
                          style={{ backgroundColor: pi.tagBg }}
                        >
                          {pi.tag}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 4. STICKY CATEGORY BENTO (#features) */}
      <section id="features" className="py-20 sm:py-28 px-4 sm:px-8">
        <div className="max-w-[1200px] mx-auto space-y-20">
          {FEATURE_GROUPS.map((group) => (
            <div
              key={group.category}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
            >
              <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-3">
                <Badge tone="outline">{group.category}</Badge>
                <h2 className="text-2xl sm:text-4xl font-medium tracking-[-0.03em] leading-[1.08]">
                  {group.heading}
                </h2>
              </div>

              <motion.div
                variants={staggerContainerVariant}
                initial="hidden"
                whileInView="visible"
                viewport={VIEWPORT_CONFIG}
                className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                {group.cards.map((card) => (
                  <motion.div
                    key={card.title}
                    variants={fadeUpVariant}
                    whileHover={{ y: -4, transition: { duration: 0.2 } }}
                    className="rounded-[15px] p-5 text-black min-h-[240px] flex flex-col justify-between"
                    style={{ backgroundColor: card.tone }}
                  >
                    <div className="space-y-2">
                      <h3 className="text-lg font-medium tracking-[-0.02em]">
                        {card.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-black/75">
                        {card.description}
                      </p>
                    </div>
                    <div className="pt-6">
                      <CardMotif motif={card.motif} />
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. WORKFLOW ARC (#workflow) */}
      <section
        id="workflow"
        className="py-24 px-4 sm:px-8 loopsii-microgrid border-y border-[var(--cx-grid-line)]"
      >
        <div className="max-w-[1200px] mx-auto">
          <motion.div
            variants={fadeUpVariant}
            initial="hidden"
            whileInView="visible"
            viewport={VIEWPORT_CONFIG}
            className="text-center mb-14 space-y-2"
          >
            <p className="font-script text-2xl sm:text-3xl text-[var(--cx-text-secondary)]">
              The workflow
            </p>
            <h2 className="text-3xl sm:text-5xl font-medium tracking-[-0.04em]">
              From idea to verified solution.
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {WORKFLOW_STEPS.map((step, i) => (
              <motion.div
                key={step.num}
                variants={fadeUpVariant}
                custom={i * 0.08}
                initial="hidden"
                whileInView="visible"
                viewport={VIEWPORT_CONFIG}
                className="rounded-[20px] overflow-hidden border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] shadow-[var(--cx-shadow-card)] flex flex-col"
              >
                <div
                  className="px-6 pt-5 pb-3 flex items-center justify-between text-black"
                  style={{ backgroundColor: step.tone }}
                >
                  <span className="text-6xl font-bold tracking-[-0.05em] text-white/95 leading-none">
                    {step.num}
                  </span>
                  <span className="font-script text-lg px-3 py-0.5 rounded-full bg-white text-black">
                    {step.badge}
                  </span>
                </div>
                <div className="p-6 space-y-4 flex-1">
                  <h3 className="text-lg font-medium tracking-[-0.02em]">
                    {step.title}
                  </h3>
                  <ul className="divide-y divide-[var(--cx-border-subtle)] border-t border-[var(--cx-border-subtle)]">
                    {step.items.map((item) => (
                      <li
                        key={item}
                        className="py-2.5 text-xs sm:text-sm text-[var(--cx-text-secondary)] flex items-center gap-2.5"
                      >
                        <span className="w-1.5 h-1.5 bg-[var(--cx-text-primary)] flex-shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. FAQ ACCORDION */}
      <section id="faq" className="py-24 px-4 sm:px-8">
        <div className="max-w-[1120px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-2">
            <p className="font-script text-2xl sm:text-3xl text-[var(--cx-text-secondary)]">
              FAQ
            </p>
            <h2 className="text-3xl sm:text-5xl font-medium tracking-[-0.04em] leading-[1.05]">
              Good questions,
              <br />
              straight answers.
            </h2>
          </div>

          <div className="lg:col-span-7 divide-y divide-[var(--cx-border-default)] border-y border-[var(--cx-border-default)]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-4">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left py-1 cursor-pointer"
                  >
                    <span className="text-base sm:text-lg font-medium tracking-[-0.02em]">
                      {item.q}
                    </span>
                    <span className="flex-shrink-0 text-[var(--cx-text-primary)]">
                      {isOpen ? (
                        <Minus className="w-4 h-4" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25, ease: MOTION_EASE.primary }}
                        className="overflow-hidden"
                      >
                        <p className="pt-2 pb-1 text-sm text-[var(--cx-text-secondary)] leading-relaxed">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. EDITORIAL FOOTER */}
      <footer className="pt-16 pb-10 px-4 sm:px-8 border-t border-[var(--cx-border-subtle)]">
        <div className="max-w-[1200px] mx-auto space-y-14">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1">
              <p className="text-2xl sm:text-3xl font-medium tracking-[-0.03em]">
                Ready to build together?
              </p>
              <p className="text-sm text-[var(--cx-text-secondary)]">
                Launch your Team Workspace or Individual Academy account.
              </p>
            </div>
            <Button variant="dual" onClick={() => navigate("/register")}>
              Launch CodeX
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-[var(--cx-border-subtle)] text-xs text-[var(--cx-text-muted)]">
            <span>© {new Date().getFullYear()} CodeX OS</span>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="hover:text-[var(--cx-text-primary)] cursor-pointer inline-flex items-center gap-1"
              >
                Sign in <ArrowUpRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => navigate("/register")}
                className="hover:text-[var(--cx-text-primary)] cursor-pointer inline-flex items-center gap-1"
              >
                Register <ArrowUpRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
