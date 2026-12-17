import {
  ArrowUpRightIcon,
  Bars3Icon,
  BellIcon,
  ChatBubbleOvalLeftEllipsisIcon,
  FolderIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SunIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import Sidebar from "../../components/layout/Sidebar";
import TeamInvitationsModal from "../../components/project/TeamInvitationsModal";
import ActiveMember from "../../components/user/ActiveMember";
import { getAcademyToken, getTeamToken } from "../../api/config";
import { useTheme } from "../../context/ThemeContext";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { fetchDashboardData } from "../../store/slices/projectSlice";
import logger from "../../utils/logger";

const EASE = [0.22, 1, 0.36, 1];

const PracticeDashboard = () => {
  const { user, isAuthenticated: reduxIsAuth } = useAppSelector(
    (state) => state.auth,
  );
  const { stats, projects, teamMembers, isLoading, error } = useAppSelector(
    (state) => state.projects,
  );
  const socketConnected = useAppSelector((state) => state.socket.connected);
  const hasTeamSession = !!getTeamToken() || reduxIsAuth;
  const hasAnyAuthSession = hasTeamSession || !!getAcademyToken();
  const activeMemberCount = useMemo(
    () =>
      (Array.isArray(teamMembers) ? teamMembers : []).filter(
        (member) => member?.isOnline || member?.isActive,
      ).length,
    [teamMembers],
  );
  const dispatch = useAppDispatch();
  const { isDarkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [isLargeScreen, setIsLargeScreen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(isLargeScreen);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [timerActive, setTimerActive] = useState(false);
  const [time, setTime] = useState(5048);
  const [searchQuery, setSearchQuery] = useState("");
  const [chartsReady, setChartsReady] = useState(false);
  const [showInvitationsModal, setShowInvitationsModal] = useState(false);
  const recentProjectsRef = useRef(null);
  const activeTeamRef = useRef(null);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = Array.isArray(projects) ? projects : [];
    if (!q) return list;
    return list.filter((p) => (p?.name || "").toLowerCase().includes(q));
  }, [projects, searchQuery]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const media = window.matchMedia("(min-width: 1024px)");
    const listener = () => setIsLargeScreen(media.matches);
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    }
    media.addListener(listener);
    return () => media.removeListener(listener);
  }, []);

  useEffect(() => {
    if (isLargeScreen && isMobileSidebarOpen) {
      setIsMobileSidebarOpen(false);
    }
  }, [isLargeScreen, isMobileSidebarOpen]);

  useEffect(() => {
    if (!hasAnyAuthSession) return;
    logger.debug("Practice", "Fetching dashboard projects", {
      hasTeamSession,
    });
    dispatch(fetchDashboardData());
  }, [dispatch, hasAnyAuthSession, hasTeamSession]);

  useEffect(() => {
    if (!hasTeamSession || !socketConnected) return;
    dispatch(fetchDashboardData());
  }, [dispatch, hasTeamSession, socketConnected]);

  useEffect(() => {
    if (hasTeamSession) {
      dispatch({ type: "socket/init" });
    }
  }, [hasTeamSession, dispatch]);

  useEffect(() => {
    let interval;
    if (timerActive) {
      interval = setInterval(() => {
        setTime((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerActive]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setChartsReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const weeklyData = [
    { name: "Sun", value: 30 },
    { name: "Mon", value: 45 },
    { name: "Tue", value: 38 },
    { name: "Wed", value: 65 },
    { name: "Thu", value: 40 },
    { name: "Fri", value: 35 },
    { name: "Sat", value: 42 },
  ];

  const pieData = [
    { name: "Completed", value: 41, color: "#17E1FF" },
    { name: "In Progress", value: 35, color: "#0B0E11" },
    { name: "Pending", value: 24, color: isDarkMode ? "#E6E8E5" : "#0B0E11" },
  ];

  const expandSidebar = () => setIsSidebarCollapsed(false);
  const collapseSidebar = () => setIsSidebarCollapsed(true);
  const openMobileSidebar = () => setIsMobileSidebarOpen(true);
  const closeMobileSidebar = () => setIsMobileSidebarOpen(false);

  useEffect(() => {
    if (isLargeScreen) {
      setIsSidebarCollapsed(true);
    } else {
      setIsSidebarCollapsed(false);
    }
  }, [isLargeScreen]);

  const scrollToSection = (sectionRef) => {
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      return (
        <div
          className={`px-3 py-1.5 rounded-full text-xs font-bold shadow-xl backdrop-blur-xl ${
            isDarkMode ? "bg-[#E6E8E5] text-[#0B0E11]" : "bg-[#0B0E11] text-[#E6E8E5]"
          }`}
        >
          {payload[0].value}h
        </div>
      );
    }
    return null;
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.08, delayChildren: 0.1 },
    },
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: { duration: 0.6, ease: EASE },
    },
  };

  return (
    <div
      className={`min-h-screen relative overflow-hidden transition-colors duration-700 ${
        isDarkMode ? "bg-[#0B0E11] text-[#E6E8E5]" : "bg-[#E6E8E5] text-[#0B0E11]"
      }`}
    >
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div
          className={`absolute -top-1/2 -right-1/4 w-[800px] h-[800px] rounded-full blur-3xl opacity-20 ${
            isDarkMode ? "bg-[#17E1FF]" : "bg-[#17E1FF]/40"
          }`}
        />
        <div
          className={`absolute -bottom-1/2 -left-1/4 w-[600px] h-[600px] rounded-full blur-3xl opacity-10 ${
            isDarkMode ? "bg-[#E6E8E5]" : "bg-[#0B0E11]"
          }`}
        />
      </div>

      {isMobileSidebarOpen && !isLargeScreen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={closeMobileSidebar}
        />
      )}

      {!isLargeScreen && (
        <div className="fixed inset-y-0 left-0 z-50 lg:hidden">
          <Sidebar
            isCollapsed={false}
            isMobile={true}
            isOpen={isMobileSidebarOpen}
            onClose={closeMobileSidebar}
          />
        </div>
      )}

      <div className="hidden lg:block fixed inset-y-0 left-0 z-40">
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onHoverExpand={expandSidebar}
          onHoverCollapse={collapseSidebar}
        />
      </div>

      <motion.main
        animate={{ marginLeft: isLargeScreen ? 80 : 0 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="relative z-10 p-4 sm:p-6 lg:p-12 min-h-screen min-w-0"
      >
        {!hasTeamSession && (
          <div
            className={`mb-6 rounded-2xl border px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isDarkMode
                ? "border-[#17E1FF]/25 bg-[#17E1FF]/5 text-[#E6E8E5]"
                : "border-[#0B0E11]/15 bg-white text-[#0B0E11]"
            }`}
          >
            <p className="text-xs sm:text-sm opacity-80">
              Signed in with an Individual account. Connect a Team Workspace to
              sync collaborative projects.
            </p>
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="shrink-0 px-4 py-2 rounded-full bg-[#17E1FF] text-black font-semibold text-xs hover:opacity-90 transition-opacity"
            >
              Connect Team Workspace
            </button>
          </div>
        )}

        <header className="mb-12 lg:mb-16">
          <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-6 mb-8 lg:mb-12">
            <div className="flex items-center gap-3 flex-1 max-w-xl">
              <motion.button
                onClick={openMobileSidebar}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className={`lg:hidden p-3 rounded-2xl transition-all backdrop-blur-xl border ${
                  isDarkMode
                    ? "hover:bg-white/5 border-white/5"
                    : "hover:bg-white/95 border-[#0B0E11]/15"
                }`}
                aria-label="Open sidebar"
              >
                <Bars3Icon className="w-6 h-6" />
              </motion.button>

              <div className="relative flex-1 group">
                <MagnifyingGlassIcon
                  className={`absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 transition-colors ${
                    isDarkMode
                      ? "text-[#E6E8E5]/40 group-focus-within:text-[#17E1FF]"
                      : "text-[#0B0E11]/80 group-focus-within:text-[#17E1FF]"
                  }`}
                />
                <input
                  type="text"
                  placeholder="Search projects..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full pl-14 pr-6 py-4 rounded-3xl text-sm font-medium outline-none transition-all backdrop-blur-xl border ${
                    isDarkMode
                      ? "bg-white/5 text-[#E6E8E5] placeholder-[#E6E8E5]/30 border-white/10 focus:border-[#17E1FF]/30 focus:bg-white/10"
                      : "bg-white/90 text-[#0B0E11] placeholder-[#0B0E11]/30 border-[#0B0E11]/15 focus:border-[#17E1FF]/30 focus:bg-white"
                  }`}
                />
              </div>
            </div>

            <div className="flex items-center gap-4">
              <motion.button
                onClick={() => navigate("/notifications")}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className={`relative p-3 rounded-full transition-all backdrop-blur-xl border-2 ${
                  isDarkMode
                    ? "hover:bg-white/5 border-white/5"
                    : "hover:bg-white/95 border-[#0B0E11]/15"
                }`}
              >
                <BellIcon className="w-6 h-6" />
                <span className="absolute top-2 right-2 w-2 h-2 bg-[#17E1FF] rounded-full animate-pulse" />
              </motion.button>

              <motion.button
                onClick={toggleTheme}
                whileHover={{ scale: 1.05, rotate: 180 }}
                whileTap={{ scale: 0.95 }}
                transition={{ duration: 0.3 }}
                className={`p-3 rounded-full transition-all backdrop-blur-xl border-2 ${
                  isDarkMode
                    ? "hover:bg-white/5 border-white/5"
                    : "hover:bg-white/95 border-[#0B0E11]/15"
                }`}
              >
                {isDarkMode ? (
                  <SunIcon className="w-6 h-6" />
                ) : (
                  <MoonIcon className="w-6 h-6" />
                )}
              </motion.button>

              <motion.button
                onClick={() => navigate("/meeting")}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className={`relative p-3 rounded-full transition-all backdrop-blur-xl border-2 ${
                  isDarkMode
                    ? "hover:bg-white/5 border-white/5"
                    : "hover:bg-white/95 border-[#0B0E11]/15"
                }`}
                aria-label="Open meeting chat"
              >
                <ChatBubbleOvalLeftEllipsisIcon className="w-6 h-6" />
              </motion.button>

              <div
                onClick={() => navigate("/settings")}
                className={`flex items-center gap-3 pl-4 ml-4 border-l cursor-pointer ${
                  isDarkMode ? "border-white/10" : "border-[#0B0E11]/15"
                }`}
              >
                <img
                  src={
                    user?.avatar ||
                    (isDarkMode
                      ? "https://img.icons8.com/?size=100&id=Wfmeg9dVsvca&format=png&color=FFFFFF"
                      : "https://img.icons8.com/?size=100&id=Wfmeg9dVsvca&format=png&color=000000")
                  }
                  alt="Profile"
                  className="w-11 h-11 rounded-full object-cover ring-2 ring-[#17E1FF]/30"
                />
                <div className="block">
                  <p className="text-sm font-bold">
                    {user?.username || "Guest User"}
                  </p>
                  <p
                    className={`text-xs hidden sm:block ${
                      isDarkMode ? "text-[#E6E8E5]/50" : "text-[#0B0E11]/70"
                    }`}
                  >
                    {user?.email || "Workspace"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
            <div>
              <motion.h1
                initial={{ opacity: 0, letterSpacing: "0.2em" }}
                animate={{ opacity: 1, letterSpacing: "-0.04em" }}
                transition={{ duration: 0.8, ease: EASE }}
                className="text-5xl sm:text-6xl lg:text-7xl font-black mb-4 tracking-tighter leading-none uppercase"
              >
                Practice
              </motion.h1>
              <motion.p
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.15, duration: 0.6 }}
                className={`text-base sm:text-lg lg:text-xl font-light ${
                  isDarkMode ? "text-[#E6E8E5]/40" : "text-[#0B0E11]/80"
                }`}
              >
                Build projects, collaborate with teams, and launch your IDE
              </motion.p>
            </div>
            <motion.button
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              onClick={() => navigate("/create-project")}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="px-8 py-4 bg-[#E6E8E5] text-[#0B0E11] rounded-2xl border font-black uppercase tracking-wide flex items-center gap-2 text-sm shadow-[0_0_40px_rgba(23,225,255,0.3)] transition-all"
            >
              <PlusIcon className="w-5 h-5" /> Initialize Project
            </motion.button>
          </div>
        </header>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="space-y-6 lg:space-y-8"
        >
          {error && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-400 flex items-center justify-between gap-4">
              <span>{typeof error === "string" ? error : "Failed to load projects."}</span>
              <button
                type="button"
                onClick={() => dispatch(fetchDashboardData())}
                className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-xs font-bold uppercase"
              >
                Retry
              </button>
            </div>
          )}

          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
            <motion.div
              variants={itemVariants}
              whileHover={{ y: -8, transition: { duration: 0.3, ease: EASE } }}
              onClick={() => scrollToSection(recentProjectsRef)}
              role="button"
              tabIndex={0}
              className={`rounded-3xl p-8 relative overflow-hidden group backdrop-blur-2xl border cursor-pointer ${
                isDarkMode
                  ? "bg-[#17E1FF]/10 border-[#17E1FF]/20"
                  : "bg-[#17E1FF]/5 border-[#17E1FF]/10"
              }`}
            >
              <div className="relative z-10">
                <p
                  className={`text-xs font-mono uppercase tracking-widest mb-2 ${
                    isDarkMode ? "text-[#E6E8E5]/50" : "text-[#0B0E11]/70"
                  }`}
                >
                  Total Projects
                </p>
                <h2 className="text-6xl font-black mb-6">
                  {stats?.totalProjects || 0}
                </h2>
                <span className="text-xs font-bold text-[#17E1FF]">Workspace</span>
              </div>
            </motion.div>

            {[
              {
                label: "Completed",
                value: stats?.endedProjects || 0,
                trend: "Archived",
                onClick: () => scrollToSection(recentProjectsRef),
              },
              {
                label: "Active Team",
                value: activeMemberCount,
                trend: `${activeMemberCount} Online`,
                onClick: () => scrollToSection(activeTeamRef),
              },
              {
                label: "Pending",
                value: stats?.pendingProjects || 0,
                trend: "In Progress",
              },
            ].map((card, idx) => (
              <motion.div
                key={idx}
                variants={itemVariants}
                whileHover={{ y: -8, transition: { duration: 0.3, ease: EASE } }}
                onClick={card.onClick}
                className={`rounded-3xl p-8 relative group backdrop-blur-2xl border transition-all ${
                  isDarkMode
                    ? "bg-white/5 border-white/10 hover:border-white/20"
                    : "bg-white/90 border-[#0B0E11]/15 hover:border-[#0B0E11]/20"
                } ${card.onClick ? "cursor-pointer" : ""}`}
              >
                <div className="relative z-10">
                  <p
                    className={`text-xs font-mono uppercase tracking-widest mb-2 ${
                      isDarkMode ? "text-[#E6E8E5]/50" : "text-[#0B0E11]/70"
                    }`}
                  >
                    {card.label}
                  </p>
                  <h2 className="text-5xl font-black mb-6">{card.value}</h2>
                  <span
                    className={`text-xs font-medium ${
                      isDarkMode ? "text-[#E6E8E5]/60" : "text-[#0B0E11]/80"
                    }`}
                  >
                    {card.trend}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Recent Projects */}
            <motion.div
              variants={itemVariants}
              ref={recentProjectsRef}
              className={`lg:col-span-8 lg:h-[520px] rounded-3xl p-10 backdrop-blur-2xl border flex flex-col min-h-0 ${
                isDarkMode
                  ? "bg-white/5 border-white/10"
                  : "bg-white/90 border-[#0B0E11]/15"
              }`}
            >
              <div className="flex justify-between items-center mb-6 shrink-0">
                <h3 className="text-3xl font-black uppercase tracking-tighter">
                  Recent Projects
                </h3>
                <button
                  type="button"
                  onClick={() => navigate("/create-project")}
                  className={`px-5 py-2 rounded-2xl font-bold text-xs uppercase tracking-wide transition-all ${
                    isDarkMode
                      ? "bg-white/5 text-[#E6E8E5] hover:bg-white/10"
                      : "bg-[#0B0E11]/10 text-[#0B0E11] hover:bg-[#0B0E11]/15"
                  }`}
                >
                  New Project
                </button>
              </div>
              <div className="space-y-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
                {isLoading && filteredProjects.length === 0 ? (
                  <p className="text-sm opacity-60 py-8 text-center">
                    Loading projects...
                  </p>
                ) : filteredProjects.length === 0 ? (
                  <div className="py-12 text-center space-y-3">
                    <p className="text-sm opacity-70">
                      {searchQuery
                        ? "No projects match your search."
                        : "No projects yet. Initialize your first project to start coding."}
                    </p>
                    {!searchQuery && (
                      <button
                        type="button"
                        onClick={() => navigate("/create-project")}
                        className="px-4 py-2 rounded-xl bg-[#17E1FF] text-black text-xs font-bold uppercase"
                      >
                        Initialize Project
                      </button>
                    )}
                  </div>
                ) : (
                  filteredProjects.map((proj, i) => (
                    <motion.div
                      key={proj._id || i}
                      initial={{ x: -20, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ delay: i * 0.05, ease: EASE }}
                      onClick={() => navigate(`/project/${proj._id}`)}
                      whileHover={{ x: 8 }}
                      className={`group flex items-center justify-between p-2 sm:p-3 rounded-xl transition-all cursor-pointer border ${
                        isDarkMode
                          ? "hover:bg-white/5 border-[#17E1FF]/30 hover:border-[#17E1FF]/20"
                          : "hover:bg-white border-[#0B0E11]/30 hover:border-[#0B0E11]/15"
                      }`}
                    >
                      <div className="flex items-center gap-5">
                        <div
                          className={`w-14 h-14 rounded-xl flex items-center justify-center transition-all ${
                            isDarkMode
                              ? "bg-[#17E1FF]/10 group-hover:bg-[#17E1FF]/20"
                              : "bg-[#0B0E11]/10 group-hover:bg-[#0B0E11]/15"
                          }`}
                        >
                          <FolderIcon className="w-7 h-7 text-[#17E1FF]" />
                        </div>
                        <div>
                          <h4 className="text-lg font-bold mb-1">
                            {proj.name || "Untitled Project"}
                          </h4>
                          <p
                            className={`text-sm ${
                              isDarkMode
                                ? "text-[#E6E8E5]/50"
                                : "text-[#0B0E11]/70"
                            }`}
                          >
                            Created:{" "}
                            {proj.createdAt
                              ? new Date(proj.createdAt).toLocaleDateString(
                                  "en-US",
                                  { month: "short", day: "numeric" },
                                )
                              : "N/A"}
                          </p>
                        </div>
                      </div>
                      <ArrowUpRightIcon className="w-6 h-6 opacity-0 group-hover:opacity-100 text-[#17E1FF] transition-all" />
                    </motion.div>
                  ))
                )}
              </div>
            </motion.div>

            {/* Active Team */}
            <motion.div
              variants={itemVariants}
              ref={activeTeamRef}
              className="lg:col-span-4 lg:h-[520px] flex flex-col gap-3"
            >
              <button
                type="button"
                onClick={() => setShowInvitationsModal(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#17E1FF]/15 border border-[#17E1FF]/30 text-[#17E1FF] hover:bg-[#17E1FF] hover:text-black transition-colors text-xs font-mono uppercase tracking-wider font-bold"
              >
                + Invite Workspace Members
              </button>
              <ActiveMember
                className="flex-1 min-h-0"
                onClick={() => navigate("/active-members")}
              />
            </motion.div>
          </div>

          {/* Analytics & Timer */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <motion.div
              variants={itemVariants}
              className={`lg:col-span-2 rounded-3xl p-10 backdrop-blur-2xl border ${
                isDarkMode
                  ? "bg-white/5 border-white/10"
                  : "bg-white/90 border-[#0B0E11]/15"
              }`}
            >
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-black uppercase tracking-tighter">
                  Weekly Analytics
                </h3>
                <div className="w-24 h-24">
                  {chartsReady && (
                    <ResponsiveContainer width="100%" height="100%" minHeight={1} minWidth={1}>
                      <PieChart>
                        <Pie
                          data={pieData}
                          innerRadius={28}
                          outerRadius={38}
                          dataKey="value"
                          stroke="none"
                        >
                          {pieData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
              <div className="h-72">
                {chartsReady && (
                  <ResponsiveContainer width="100%" height="100%" minHeight={1} minWidth={1}>
                    <BarChart data={weeklyData} barSize={50}>
                      <Tooltip content={<CustomTooltip />} cursor={false} />
                      <Bar dataKey="value" radius={[20, 20, 0, 0]} fill="#17E1FF" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </motion.div>

            <motion.div
              variants={itemVariants}
              className="rounded-[2rem] lg:rounded-[2.5rem] p-6 lg:p-10 flex flex-col justify-between bg-[#10120F] text-[#C2CABB]"
            >
              <div>
                <h3 className="text-sm lg:text-lg font-light mb-6 opacity-60 uppercase tracking-widest">
                  Focus Timer
                </h3>
                <div className="text-center mb-8">
                  <h2 className="text-4xl lg:text-5xl font-mono font-bold tracking-wider">
                    {formatTime(time)}
                  </h2>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setTimerActive(!timerActive)}
                    className="w-14 h-14 rounded-full bg-[#C2CABB] text-[#10120F] flex items-center justify-center hover:scale-110 transition-transform"
                  >
                    {timerActive ? (
                      <PauseIcon className="w-5 h-5" />
                    ) : (
                      <PlayIcon className="w-5 h-5 ml-1" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerActive(false);
                      setTime(0);
                    }}
                    className="w-14 h-14 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center hover:scale-110 transition-transform"
                  >
                    <div className="w-4 h-4 bg-current rounded-sm" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/meeting")}
                  className="w-full py-3 bg-white/10 text-[#C2CABB] rounded-2xl font-bold flex items-center justify-center gap-2 text-sm hover:bg-white/15"
                >
                  <VideoCameraIcon className="w-5 h-5" /> Join Meeting
                </button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      </motion.main>

      <TeamInvitationsModal
        teamName={user?.teamName}
        isOpen={showInvitationsModal}
        onClose={() => setShowInvitationsModal(false)}
        isDarkMode={isDarkMode}
      />
    </div>
  );
};

export default PracticeDashboard;
