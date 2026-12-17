import {
  AcademicCapIcon,
  ArrowRightIcon,
  Bars3Icon,
  CodeBracketSquareIcon,
  MoonIcon,
  SunIcon,
  TrophyIcon,
} from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";
import { getTeamToken } from "../api/config";
import { useTheme } from "../context/ThemeContext";
import { useAppSelector } from "../store/hooks";

const EASE = [0.22, 1, 0.36, 1];

const DASHBOARD_CONTAINERS = [
  {
    key: "study",
    title: "Study Dashboard",
    subtitle: "Structured Learning Workspace",
    description:
      "Organize Coding Languages, DSA, and System Design notes in persistent folders with AI-guided roadmaps and topic progress.",
    route: "/study",
    cta: "Open Study",
    icon: AcademicCapIcon,
    accent: "from-[#17E1FF]/20 to-cyan-500/5 border-[#17E1FF]/30",
    badge: "Languages · DSA · System Design",
  },
  {
    key: "practice",
    title: "Practice Dashboard",
    subtitle: "Projects & Collaborative IDE",
    description:
      "Manage your coding projects, initialize new workspaces, collaborate with team members, and code in the IDE.",
    route: "/practice",
    cta: "Open Practice",
    icon: CodeBracketSquareIcon,
    accent: "from-emerald-400/20 to-teal-500/5 border-emerald-400/30",
    badge: "Projects · Team IDE",
  },
  {
    key: "arena",
    title: "Arena Dashboard",
    subtitle: "Problem of the Day & Contests",
    description:
      "Solve the daily DSA challenge, run sample test cases, submit solutions, and track weak topics and progress.",
    route: "/arena",
    cta: "Enter Arena",
    icon: TrophyIcon,
    accent: "from-amber-400/20 to-orange-500/5 border-amber-400/30",
    badge: "Daily Challenge · Submissions",
  },
];

const MainDashboard = () => {
  const { user, isAuthenticated: reduxIsAuth } = useAppSelector(
    (state) => state.auth,
  );
  const hasTeamSession = !!getTeamToken() || reduxIsAuth;
  const { isDarkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [isLargeScreen, setIsLargeScreen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(isLargeScreen);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const listener = () => setIsLargeScreen(media.matches);
    media.addListener(listener);
    return () => media.removeListener(listener);
  }, []);

  useEffect(() => {
    if (isLargeScreen && isMobileSidebarOpen) {
      setIsMobileSidebarOpen(false);
    }
  }, [isLargeScreen, isMobileSidebarOpen]);

  return (
    <div
      className={`min-h-screen relative overflow-hidden transition-colors duration-500 ${
        isDarkMode ? "bg-[#0B0E11] text-[#E6E8E5]" : "bg-[#E6E8E5] text-[#0B0E11]"
      }`}
    >
      {isMobileSidebarOpen && !isLargeScreen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {!isLargeScreen && (
        <div className="fixed inset-y-0 left-0 z-50 lg:hidden">
          <Sidebar
            isCollapsed={false}
            isMobile={true}
            isOpen={isMobileSidebarOpen}
            onClose={() => setIsMobileSidebarOpen(false)}
          />
        </div>
      )}

      <div className="hidden lg:block fixed inset-y-0 left-0 z-40">
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onHoverExpand={() => setIsSidebarCollapsed(false)}
          onHoverCollapse={() => setIsSidebarCollapsed(true)}
        />
      </div>

      <motion.main
        animate={{ marginLeft: isLargeScreen ? 80 : 0 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="relative z-10 p-4 sm:p-6 lg:p-12 min-h-screen min-w-0 flex flex-col justify-between"
      >
        <div>
          <header className="flex items-center justify-between gap-4 mb-12">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                className={`lg:hidden p-3 rounded-2xl border ${
                  isDarkMode ? "border-white/10" : "border-[#0B0E11]/15"
                }`}
                aria-label="Open sidebar"
              >
                <Bars3Icon className="w-6 h-6" />
              </button>
              <div>
                <p className="text-xs font-mono uppercase tracking-widest text-[#17E1FF]">
                  {hasTeamSession
                    ? `Team Workspace${user?.teamName ? ` · ${user.teamName}` : ""}`
                    : "Individual Workspace"}
                </p>
                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight uppercase mt-1">
                  Dashboard
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className={`p-3 rounded-full border-2 transition-all ${
                isDarkMode
                  ? "hover:bg-white/5 border-white/10"
                  : "hover:bg-white border-[#0B0E11]/15"
              }`}
            >
              {isDarkMode ? (
                <SunIcon className="w-6 h-6" />
              ) : (
                <MoonIcon className="w-6 h-6" />
              )}
            </button>
          </header>

          <section
            aria-label="Primary Dashboards"
            className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8"
          >
            {DASHBOARD_CONTAINERS.map((item) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.key}
                  whileHover={{ y: -6, transition: { duration: 0.25, ease: EASE } }}
                  onClick={() => navigate(item.route)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      navigate(item.route);
                    }
                  }}
                  className={`rounded-3xl p-8 border bg-gradient-to-br ${item.accent} backdrop-blur-xl cursor-pointer flex flex-col justify-between min-h-[300px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#17E1FF] ${
                    isDarkMode ? "bg-white/5" : "bg-white/80"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-6">
                      <div
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
                          isDarkMode ? "bg-white/10" : "bg-[#0B0E11]/10"
                        }`}
                      >
                        <Icon className="w-7 h-7 text-[#17E1FF]" />
                      </div>
                      <span className="text-[11px] font-mono uppercase tracking-wider opacity-70">
                        {item.badge}
                      </span>
                    </div>

                    <p className="text-xs font-mono uppercase tracking-widest opacity-60 mb-1">
                      {item.subtitle}
                    </p>
                    <h2 className="text-2xl font-black tracking-tight mb-3">
                      {item.title}
                    </h2>
                    <p
                      className={`text-sm leading-relaxed ${
                        isDarkMode ? "text-[#E6E8E5]/70" : "text-[#0B0E11]/75"
                      }`}
                    >
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-8 flex items-center justify-between pt-4 border-t border-current/10">
                    <span className="text-sm font-bold uppercase tracking-wider">
                      {item.cta}
                    </span>
                    <ArrowRightIcon className="w-5 h-5 text-[#17E1FF]" />
                  </div>
                </motion.div>
              );
            })}
          </section>
        </div>
      </motion.main>
    </div>
  );
};

export default MainDashboard;
