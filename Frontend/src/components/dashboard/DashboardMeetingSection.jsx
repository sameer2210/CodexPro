import {
  ArrowRightIcon,
  ChatBubbleLeftRightIcon,
  SparklesIcon,
  VideoCameraIcon,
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

const DashboardMeetingSection = ({ projects = [], loading = false }) => {
  const navigate = useNavigate();
  const { isDarkMode } = useTheme();

  const meetingProjects = Array.isArray(projects) ? projects.slice(0, 2) : [];
  const primaryMeetingProject = meetingProjects[0] || null;
  const meetingTargetRoute = primaryMeetingProject?._id
    ? `/meeting/${primaryMeetingProject._id}`
    : "/meeting";

  const cardStyles = {
    meeting: {
      background: isDarkMode
        ? "linear-gradient(145deg, rgba(250, 142, 102, 0.14) 0%, rgba(244, 191, 118, 0.06) 50%, var(--cx-bg-surface) 100%)"
        : "linear-gradient(145deg, rgba(250, 142, 102, 0.14) 0%, rgba(244, 191, 118, 0.10) 50%, var(--cx-bg-surface) 100%)",
      borderColor: isDarkMode
        ? "rgba(250, 142, 102, 0.28)"
        : "rgba(250, 142, 102, 0.34)",
      iconBg: "var(--cx-accent-coral)",
    },
    interview: {
      background: isDarkMode
        ? "linear-gradient(145deg, rgba(244, 191, 118, 0.14) 0%, rgba(119, 140, 150, 0.08) 50%, var(--cx-bg-surface) 100%)"
        : "linear-gradient(145deg, rgba(244, 191, 118, 0.20) 0%, rgba(220, 242, 253, 0.35) 50%, var(--cx-bg-surface) 100%)",
      borderColor: isDarkMode
        ? "rgba(244, 191, 118, 0.28)"
        : "rgba(244, 191, 118, 0.40)",
      iconBg: "var(--cx-accent-amber)",
    },
    chat: {
      background: isDarkMode
        ? "linear-gradient(145deg, rgba(178, 197, 174, 0.16) 0%, rgba(196, 240, 65, 0.06) 50%, var(--cx-bg-surface) 100%)"
        : "linear-gradient(145deg, rgba(178, 197, 174, 0.26) 0%, rgba(224, 246, 97, 0.12) 50%, var(--cx-bg-surface) 100%)",
      borderColor: isDarkMode
        ? "rgba(178, 197, 174, 0.28)"
        : "rgba(138, 168, 142, 0.38)",
      iconBg: "var(--cx-accent-sage)",
    },
  };

  return (
    <section
      aria-label="Collaboration and Practice"
      className="rounded-[20px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-5 sm:p-6 shadow-[var(--cx-shadow-card)] transition-colors duration-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
        <div>
          <span className="font-script text-2xl text-[var(--cx-text-secondary)] block leading-none mb-1">
            connect &amp; prepare
          </span>
          <h2 className="text-lg sm:text-xl font-medium tracking-[-0.03em] text-[var(--cx-text-primary)]">
            Meetings, Interview Prep &amp; Friends Chat
          </h2>
        </div>
        <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
          Meeting · Interview · Chat
        </span>
      </div>

      <motion.div
        variants={staggerContainerVariant}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch"
      >
        {/* 1. Meeting Card */}
        <motion.article
          aria-label="Meetings"
          variants={fadeUpVariant}
          custom={0}
          {...cardHoverProps}
          style={{
            background: cardStyles.meeting.background,
            borderColor: cardStyles.meeting.borderColor,
          }}
          className="group rounded-[18px] border p-5 flex flex-col justify-between gap-4 shadow-[var(--cx-shadow-xs)] transition-colors duration-200"
        >
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-black shrink-0 border border-black/10 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
                  style={{ backgroundColor: cardStyles.meeting.iconBg }}
                >
                  <VideoCameraIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)] block">
                    Real-Time Sync
                  </span>
                  <h3 className="text-base sm:text-lg font-medium tracking-[-0.02em] text-[var(--cx-text-primary)] truncate">
                    Meetings
                  </h3>
                </div>
              </div>
              <Badge tone="coral">WebRTC · Chat</Badge>
            </div>

            <p className="text-xs leading-relaxed text-[var(--cx-text-secondary)]">
              Host project meetings with live team presence, synchronized project chat, and peer-to-peer WebRTC calls.
            </p>

            <div className="rounded-[12px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas)]/80 px-3 py-2.5">
              {loading ? (
                <div className="h-6 rounded-[6px] bg-[var(--cx-bg-muted)] animate-pulse" />
              ) : meetingProjects.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[var(--cx-text-secondary)] mr-0.5">
                    {projects.length} {projects.length === 1 ? "room" : "rooms"}:
                  </span>
                  {meetingProjects.map((proj) => (
                    <button
                      key={proj._id}
                      type="button"
                      onClick={() => navigate(`/meeting/${proj._id}`)}
                      className="max-w-[130px] truncate px-2 py-0.5 rounded-full text-[11px] font-medium border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)] transition-colors cursor-pointer"
                    >
                      {proj.name}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--cx-text-secondary)]">
                  <span>No project rooms yet.</span>
                  <button
                    type="button"
                    onClick={() => navigate("/create-project")}
                    className="font-medium text-[var(--cx-text-primary)] underline underline-offset-4 cursor-pointer shrink-0"
                  >
                    Create Project
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end pt-1">
            <motion.button
              type="button"
              {...pillButtonMotion}
              onClick={() => navigate(meetingTargetRoute)}
              className="group/cta h-9 px-4 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>{primaryMeetingProject ? "Join Meeting" : "Open Meetings"}</span>
              <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
            </motion.button>
          </div>
        </motion.article>

        {/* 2. Interview Card */}
        <motion.article
          aria-label="Interview"
          variants={fadeUpVariant}
          custom={0.05}
          {...cardHoverProps}
          style={{
            background: cardStyles.interview.background,
            borderColor: cardStyles.interview.borderColor,
          }}
          className="group rounded-[18px] border p-5 flex flex-col justify-between gap-4 shadow-[var(--cx-shadow-xs)] transition-colors duration-200"
        >
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-black shrink-0 border border-black/10 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
                  style={{ backgroundColor: cardStyles.interview.iconBg }}
                >
                  <SparklesIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)] block">
                    AI Mock Practice
                  </span>
                  <h3 className="text-base sm:text-lg font-medium tracking-[-0.02em] text-[var(--cx-text-primary)] truncate">
                    Interview
                  </h3>
                </div>
              </div>
              <Badge tone="amber">Voice · Resume</Badge>
            </div>

            <p className="text-xs leading-relaxed text-[var(--cx-text-secondary)]">
              Practice resume-grounded technical interviews with timed AI questioning, voice or text responses, and structured feedback.
            </p>
          </div>

          <div className="flex items-center justify-end pt-1">
            <motion.button
              type="button"
              {...pillButtonMotion}
              onClick={() => navigate("/interview")}
              className="group/cta h-9 px-4 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Start Interview</span>
              <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
            </motion.button>
          </div>
        </motion.article>

        {/* 3. Chat with Friends Card */}
        <motion.article
          aria-label="Chat with Friends"
          variants={fadeUpVariant}
          custom={0.1}
          {...cardHoverProps}
          style={{
            background: cardStyles.chat.background,
            borderColor: cardStyles.chat.borderColor,
          }}
          className="group rounded-[18px] border p-5 flex flex-col justify-between gap-4 shadow-[var(--cx-shadow-xs)] transition-colors duration-200 md:col-span-2 xl:col-span-1"
        >
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-full flex items-center justify-center text-black shrink-0 border border-black/10 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
                  style={{ backgroundColor: cardStyles.chat.iconBg }}
                >
                  <ChatBubbleLeftRightIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)] block">
                    Messaging
                  </span>
                  <h3 className="text-base sm:text-lg font-medium tracking-[-0.02em] text-[var(--cx-text-primary)] truncate">
                    Chat with Friends
                  </h3>
                </div>
              </div>
              <Badge tone="sage">DMs · Groups</Badge>
            </div>

            <p className="text-xs leading-relaxed text-[var(--cx-text-secondary)]">
              Connect with friends and teammates through persistent direct messages, group channels, typing indicators, and read receipts.
            </p>
          </div>

          <div className="flex items-center justify-end pt-1">
            <motion.button
              type="button"
              {...pillButtonMotion}
              onClick={() => navigate("/chat")}
              className="group/cta h-9 px-4 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Open Chat</span>
              <ArrowRightIcon className="w-3.5 h-3.5 transition-transform duration-200 group-hover/cta:translate-x-0.5" />
            </motion.button>
          </div>
        </motion.article>
      </motion.div>
    </section>
  );
};

export default DashboardMeetingSection;
