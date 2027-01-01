import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Code2,
  Edit,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
  Users,
  Video,
} from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import AdminStatCard from "../../components/admin/AdminStatCard";
import AppShell from "../../components/layout/AppShell";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import { useTheme } from "../../context/ThemeContext";
import {
  cardHoverProps,
  fadeUpVariant,
  staggerContainerVariant,
} from "../../lib/motion";
import axiosClient from "../../utils/axiosClient";

const CONTENT_ACTIONS = [
  {
    id: "create",
    title: "Create Problem",
    description: "Author new DSA challenges with test cases and starter templates.",
    icon: Plus,
    tone: "var(--cx-accent-lime)",
    badgeTone: "lime",
    badge: "Problems",
    route: "/admin/create",
  },
  {
    id: "update",
    title: "Update Problem",
    description: "Refine problem statements, constraints, and hidden test cases.",
    icon: Edit,
    tone: "var(--cx-accent-amber)",
    badgeTone: "amber",
    badge: "Editor",
    route: "/admin/update",
  },
  {
    id: "delete",
    title: "Delete Problem",
    description: "Archive or remove outdated or duplicate coding problems safely.",
    icon: Trash2,
    tone: "var(--cx-accent-coral)",
    badgeTone: "coral",
    badge: "Cleanup",
    route: "/admin/delete",
  },
  {
    id: "video",
    title: "Video Content",
    description: "Upload and manage editorial walkthroughs and solution videos.",
    icon: Video,
    tone: "var(--cx-accent-sky)",
    badgeTone: "sky",
    badge: "Media",
    route: "/admin/video",
  },
];

const PLATFORM_ACTIONS = [
  {
    id: "users",
    title: "User Management",
    description: "Inspect registered accounts, verification status, and roles.",
    icon: Users,
    tone: "var(--cx-accent-sage)",
    badgeTone: "sage",
    badge: "Directory",
    route: "/admin/users",
  },
  {
    id: "contests",
    title: "Contest Management",
    description: "Schedule, pause, resume, or finalize competitive Arena contests.",
    icon: Trophy,
    tone: "var(--cx-accent-lime-soft)",
    badgeTone: "lime",
    badge: "Arena",
    route: "/admin/contest",
  },
  {
    id: "analytics",
    title: "Platform Analytics",
    description: "Track platform-wide submission volume, problems, and growth.",
    icon: BarChart3,
    tone: "var(--cx-accent-sky-soft)",
    badgeTone: "sky",
    badge: "Metrics",
    route: "/admin/analytics",
  },
  {
    id: "user-analytics",
    title: "User Analytics",
    description: "Review individual learner engagement and problem-solving trends.",
    icon: Activity,
    tone: "var(--cx-accent-amber)",
    badgeTone: "amber",
    badge: "Insights",
    route: "/admin/user-analytics",
  },
];

function AdminPage() {
  const navigate = useNavigate();
  const { isDarkMode } = useTheme();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [platformStats, setPlatformStats] = useState(null);
  const [activeUserCount, setActiveUserCount] = useState(null);
  const [users, setUsers] = useState([]);

  const loadAdminOverview = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const [statsRes, countRes, usersRes] = await Promise.allSettled([
        axiosClient.get("/user/platform-stats"),
        axiosClient.get("/user/activeuser"),
        axiosClient.get("/user/users"),
      ]);

      const rejected = [statsRes, countRes, usersRes].filter(
        (r) => r.status === "rejected",
      );

      if (rejected.length === 3) {
        const firstErr = rejected[0].reason;
        const status = firstErr?.response?.status;
        if (status === 401 || status === 403) {
          setError("Admin authorization required. Please sign in with an admin account.");
        } else {
          setError(
            firstErr?.response?.data?.message ||
              "Failed to load admin platform metrics.",
          );
        }
      }

      if (statsRes.status === "fulfilled") {
        setPlatformStats(statsRes.value?.data?.stats || null);
      }

      if (countRes.status === "fulfilled") {
        const count = countRes.value?.data?.count;
        setActiveUserCount(typeof count === "number" ? count : null);
      }

      if (usersRes.status === "fulfilled") {
        const list = usersRes.value?.data?.users;
        setUsers(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || "Failed to load admin platform metrics.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminOverview();
  }, [loadAdminOverview]);

  const totalUsersValue =
    platformStats?.totalUsers ?? activeUserCount ?? (users.length > 0 ? users.length : null);

  const statCards = [
    {
      label: "Total Users",
      value: totalUsersValue,
      meta:
        activeUserCount !== null
          ? `${activeUserCount} registered accounts`
          : "Academy directory",
      icon: Users,
      accentTone: "var(--cx-accent-sky)",
    },
    {
      label: "Problems",
      value: platformStats?.totalProblems ?? null,
      meta: "Curated DSA catalog",
      icon: Code2,
      accentTone: "var(--cx-accent-lime)",
    },
    {
      label: "Submissions",
      value: platformStats?.totalSubmissions ?? null,
      meta: "Judge0 evaluated runs",
      icon: CheckCircle2,
      accentTone: "var(--cx-accent-amber)",
    },
    {
      label: "Contests",
      value: platformStats?.totalContests ?? null,
      meta: "Arena competitions",
      icon: Trophy,
      accentTone: "var(--cx-accent-coral)",
    },
  ];

  const renderActionSection = (eyebrow, title, actions) => (
    <section
      aria-label={title}
      className="rounded-[20px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-5 sm:p-6 shadow-[var(--cx-shadow-card)] transition-colors duration-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
        <div>
          <span className="font-script text-2xl text-[var(--cx-text-secondary)] block leading-none mb-1">
            {eyebrow}
          </span>
          <h2 className="text-lg sm:text-xl font-medium tracking-[-0.03em] text-[var(--cx-text-primary)]">
            {title}
          </h2>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
          {actions.length} modules
        </span>
      </div>

      <motion.div
        variants={staggerContainerVariant}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
      >
        {actions.map((option, idx) => {
          const IconComponent = option.icon;
          const cardBg = isDarkMode
            ? "linear-gradient(145deg, rgba(255, 255, 255, 0.04) 0%, var(--cx-bg-elevated) 100%)"
            : "linear-gradient(145deg, var(--cx-bg-canvas-muted) 0%, var(--cx-bg-surface) 100%)";

          return (
            <motion.button
              key={option.id}
              type="button"
              variants={fadeUpVariant}
              custom={idx * 0.04}
              {...cardHoverProps}
              onClick={() => navigate(option.route)}
              style={{ background: cardBg }}
              className="group text-left rounded-[16px] border border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-strong)] p-4 flex flex-col justify-between gap-4 shadow-[var(--cx-shadow-xs)] transition-colors cursor-pointer"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-black border border-black/10 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3"
                    style={{ backgroundColor: option.tone }}
                  >
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <Badge tone={option.badgeTone}>{option.badge}</Badge>
                </div>

                <div>
                  <h3 className="text-sm sm:text-base font-medium tracking-[-0.02em] text-[var(--cx-text-primary)]">
                    {option.title}
                  </h3>
                  <p className="text-xs text-[var(--cx-text-secondary)] mt-1 leading-relaxed">
                    {option.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--cx-border-subtle)] text-xs font-medium text-[var(--cx-text-primary)]">
                <span>Open</span>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--cx-text-muted)] group-hover:text-[var(--cx-text-primary)] group-hover:translate-x-0.5 transition-all" />
              </div>
            </motion.button>
          );
        })}
      </motion.div>
    </section>
  );

  return (
    <AppShell
      eyebrow="Administration"
      title="Admin Console"
      subtitle="Monitor live platform metrics, manage users, curate problems, and oversee Arena contests."
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadAdminOverview}
            disabled={loading}
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/dashboard")}
          >
            Back to Workspace
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-[15px] border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 flex items-center justify-between gap-4"
          >
            <p className="text-xs text-[var(--cx-status-error)]">{error}</p>
            <button
              type="button"
              onClick={loadAdminOverview}
              className="px-3 py-1.5 rounded-full bg-[#EF4444]/15 text-[var(--cx-status-error)] text-xs font-semibold cursor-pointer shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Overview Statistics */}
        <motion.section
          aria-label="Platform Overview"
          variants={staggerContainerVariant}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          {statCards.map((stat, index) => (
            <AdminStatCard
              key={stat.label}
              label={stat.label}
              value={stat.value}
              meta={stat.meta}
              icon={stat.icon}
              accentTone={stat.accentTone}
              loading={loading}
              index={index}
            />
          ))}
        </motion.section>

        {/* Content & Problem Operations */}
        {renderActionSection(
          "curriculum & media",
          "Content & Problem Operations",
          CONTENT_ACTIONS,
        )}

        {/* Users, Contests & Analytics */}
        {renderActionSection(
          "platform governance",
          "Users, Contests & Analytics",
          PLATFORM_ACTIONS,
        )}

        {/* Recent Users Directory Preview */}
        <section
          aria-label="Recent Users"
          className="rounded-[20px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-5 sm:p-6 shadow-[var(--cx-shadow-card)]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <span className="font-script text-2xl text-[var(--cx-text-secondary)] block leading-none mb-1">
                directory
              </span>
              <h2 className="text-lg font-medium tracking-[-0.02em] text-[var(--cx-text-primary)]">
                Registered Users
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate("/admin/users")}
              className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4 cursor-pointer self-start sm:self-auto"
            >
              Manage All Users →
            </button>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-12 rounded-[10px] bg-[var(--cx-bg-muted)] animate-pulse"
                />
              ))}
            </div>
          ) : users.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[var(--cx-border-default)] p-6 text-center">
              <p className="text-xs text-[var(--cx-text-secondary)]">
                No registered users found or directory unavailable.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[540px]">
                <thead>
                  <tr className="border-b border-[var(--cx-border-subtle)] text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                    <th className="py-2.5 pr-4 font-medium">User</th>
                    <th className="py-2.5 px-4 font-medium">Email / Contact</th>
                    <th className="py-2.5 px-4 font-medium">Role</th>
                    <th className="py-2.5 pl-4 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--cx-border-subtle)] text-xs">
                  {users.slice(0, 5).map((u) => (
                    <tr
                      key={u._id || u.emailId}
                      className="hover:bg-[var(--cx-bg-nav-hover)] transition-colors"
                    >
                      <td className="py-3 pr-4 font-medium text-[var(--cx-text-primary)]">
                        {[u.firstName, u.lastName].filter(Boolean).join(" ") ||
                          "CodeX User"}
                      </td>
                      <td className="py-3 px-4 text-[var(--cx-text-secondary)] truncate max-w-[220px]">
                        {u.emailId || u.phoneNumber || "—"}
                      </td>
                      <td className="py-3 px-4">
                        <Badge tone={u.role === "admin" ? "lime" : "subtle"}>
                          {u.role || "user"}
                        </Badge>
                      </td>
                      <td className="py-3 pl-4 text-right">
                        <Badge tone={u.emailVerified ? "sky" : "outline"}>
                          {u.emailVerified ? "Verified" : "Unverified"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default AdminPage;
