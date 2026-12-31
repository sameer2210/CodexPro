import {
  ArrowRightOnRectangleIcon,
  AcademicCapIcon,
  BellIcon,
  BoltIcon,
  ChatBubbleLeftRightIcon,
  CodeBracketIcon,
  Cog6ToothIcon,
  CpuChipIcon,
  MagnifyingGlassIcon,
  PlusCircleIcon,
  QuestionMarkCircleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Squares2X2Icon,
  TrophyIcon,
  UserGroupIcon,
  UserIcon,
  VideoCameraIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { resolveActiveAuthContext } from "../../api/authTokens";
import { useAuth } from "../../context/AuthContext";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { logout } from "../../store/slices/authSlice";

const Sidebar = ({
  isCollapsed = false,
  onHoverExpand,
  onHoverCollapse,
  isMobile = false,
  isOpen = true,
  onClose,
}) => {
  const dispatch = useAppDispatch();
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const location = useLocation();
  const navigate = useNavigate();
  const { logout: logoutAcademy, isAuthenticated: academyAuthenticated } =
    useAuth();
  const expandedWidth = 256;
  const collapsedWidth = 80;
  const sidebarWidth = isMobile
    ? expandedWidth
    : isCollapsed
      ? collapsedWidth
      : expandedWidth;

  const handleLogout = async (redirectTo = "/") => {
    const activeContext = resolveActiveAuthContext(location.pathname, {
      teamAuthenticated: reduxIsAuth,
      academyAuthenticated,
    });
    if (activeContext === "team") {
      dispatch(logout());
    } else if (activeContext === "academy") {
      await logoutAcademy();
    }
    navigate(redirectTo, { replace: true });
    if (isMobile && onClose) {
      onClose();
    }
  };

  const handleNavClick = () => {
    if (isMobile && onClose) {
      onClose();
    }
  };

  const handleHoverExpand = () => {
    if (!isMobile && onHoverExpand) {
      onHoverExpand();
    }
  };

  const handleHoverCollapse = () => {
    if (!isMobile && onHoverCollapse) {
      onHoverCollapse();
    }
  };

  const navSections = [
    {
      label: "Main Workspace",
      items: [
        { name: "Dashboard", path: "/dashboard", icon: Squares2X2Icon },
        { name: "Chat", path: "/chat", icon: ChatBubbleLeftRightIcon },
        { name: "Collab", path: "/collab", icon: UserGroupIcon },
        { name: "Meetings", path: "/meeting", icon: VideoCameraIcon },
        { name: "Create Project", path: "/create-project", icon: PlusCircleIcon },
        { name: "Team", path: "/team", icon: UserGroupIcon },
        { name: "Activity", path: "/activity", icon: BoltIcon },
      ],
    },
    {
      label: "Learning",
      items: [
        { name: "Study", path: "/study", icon: AcademicCapIcon },
        { name: "DSA", path: "/study/dsa", icon: CpuChipIcon },
        { name: "Problems", path: "/problems", icon: CodeBracketIcon },
        { name: "AI Mock", path: "/interview", icon: SparklesIcon },
      ],
    },
    {
      label: "Competition",
      items: [
        { name: "Arena", path: "/arena", icon: TrophyIcon },
        { name: "Discuss", path: "/discuss", icon: ChatBubbleLeftRightIcon },
      ],
    },
    {
      label: "Account",
      items: [
        { name: "Notifications", path: "/notifications", icon: BellIcon },
        { name: "Premium", path: "/premium", icon: SparklesIcon },
        { name: "Profile", path: "/profile", icon: UserIcon },
        { name: "Admin", path: "/admin", icon: ShieldCheckIcon },
      ],
    },
  ];

  const bottomItems = [
    { name: "Settings", path: "/settings", icon: Cog6ToothIcon },
    { name: "Help", path: "/help", icon: QuestionMarkCircleIcon },
  ];

  const isCollapsedView = !isMobile && isCollapsed;
  const navLinkClass = (isActive) => {
    const base =
      "group/item relative flex items-center rounded-[8px] transition-colors duration-150";
    const layout = isCollapsedView ? "justify-center p-1.5" : "gap-2.5 px-2.5 py-2";
    const state = isActive
      ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] font-medium"
      : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-hover-bg)] hover:text-[var(--cx-text-primary)]";
    return `${base} ${layout} ${state}`;
  };

  const iconShellClass = isCollapsedView
    ? "flex items-center justify-center w-8 h-8 rounded-[8px]"
    : "flex items-center justify-center";

  return (
    <motion.aside
      initial={false}
      animate={{
        width: sidebarWidth,
        x: isMobile ? (isOpen ? 0 : -expandedWidth - 32) : 0,
      }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={handleHoverExpand}
      onMouseLeave={handleHoverCollapse}
      aria-hidden={isMobile && !isOpen}
      className={`fixed left-0 top-0 h-screen z-50 group flex flex-col overflow-hidden bg-[var(--cx-bg-shell)] ${isMobile && !isOpen ? "pointer-events-none" : ""}`}
    >

      <div
        className={`h-full min-h-0 flex flex-col relative z-10 ${isCollapsedView ? "px-3 py-4" : "p-4"}`}
      >
        {/* Brand Header */}
        <div
          className={`shrink-0 mb-6 ${
            isCollapsedView
              ? "flex flex-col items-center gap-4"
              : "flex items-center justify-between"
          }`}
        >
          <motion.button
            initial={false}
            animate={{
              opacity: 1,
              x: 0,
              scale: isCollapsedView ? 0.95 : 1,
            }}
            onClick={() => {
              navigate("/dashboard");
              handleNavClick();
            }}
            className={`flex items-center justify-center rounded-full bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-default)] transition-all cursor-pointer ${
              isCollapsedView ? "w-11 h-11" : "w-10 h-10"
            }`}
            aria-label="Go to Main Dashboard"
          >
            <img
              src="/logo.png"
              alt="CodeX logo"
              className="w-10 h-10 rounded-full object-contain"
            />
          </motion.button>
          {isMobile ? (
            <button
              onClick={onClose}
              className="p-2 rounded-[8px] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)] transition-colors cursor-pointer"
              aria-label="Close sidebar"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          ) : (
            <div className="w-10" />
          )}
        </div>

        {/* Loopsii Search Trigger (Search ⌘K) */}
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent("codex:open-search"));
            handleNavClick();
          }}
          aria-label="Search CodeX"
          title={isCollapsedView ? "Search (⌘K)" : undefined}
          className={`shrink-0 mb-4 h-[34px] rounded-[8px] border border-[var(--cx-border-default)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)] transition-colors flex items-center cursor-pointer ${
            isCollapsedView ? "justify-center px-1.5" : "justify-between px-2.5"
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <MagnifyingGlassIcon className="w-4 h-4 shrink-0" />
            {!isCollapsedView && (
              <span className="text-[13px] font-medium truncate">Search</span>
            )}
          </span>
          {!isCollapsedView && (
            <kbd className="text-[11px] font-sans text-[var(--cx-text-muted)]">
              ⌘K
            </kbd>
          )}
        </button>

        {/* Main Navigation */}
        <nav className="flex-1 min-h-0 space-y-4 overflow-y-auto scrollbar-hide">
          {navSections.map((section) => (
            <div key={section.label} className="space-y-1">
              {!isCollapsedView && (
                <p className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-[var(--cx-text-muted)]">
                  {section.label}
                </p>
              )}
              {section.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === "/study" || item.path === "/dashboard"}
                  className={({ isActive }) => navLinkClass(isActive)}
                  title={isCollapsedView ? item.name : undefined}
                  onClick={handleNavClick}
                >

                  <span
                    className={`relative z-10 flex items-center ${
                      isCollapsedView ? "justify-center w-full" : "gap-3"
                    }`}
                  >
                    <span className={iconShellClass}>
                      <item.icon className="w-5 h-5 flex-shrink-0" />
                    </span>
                    {isCollapsedView ? (
                      <span className="sr-only">{item.name}</span>
                    ) : (
                      <span className="text-sm relative z-10 whitespace-nowrap">
                        {item.name}
                      </span>
                    )}
                  </span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {/* Bottom Section — Fixed 3 Actions (Settings, Help, Logout) */}
        <motion.div
          initial={false}
          animate={{ opacity: 1 }}
          className="shrink-0 pt-3 mt-2 border-t border-[var(--cx-border-subtle)] space-y-1"
        >

          {/* Settings & Help */}
          {bottomItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => navLinkClass(isActive)}
              title={isCollapsedView ? item.name : undefined}
              onClick={handleNavClick}
            >
              <span
                className={`relative z-10 flex items-center ${
                  isCollapsedView ? "justify-center w-full" : "gap-3"
                }`}
              >
                <span className={iconShellClass}>
                  <item.icon className="w-5 h-5" />
                </span>
                {isCollapsedView ? (
                  <span className="sr-only">{item.name}</span>
                ) : (
                  <span className="text-sm whitespace-nowrap">{item.name}</span>
                )}
              </span>
            </NavLink>
          ))}

          {/* Logout Button */}
          <button
            type="button"
            onClick={() => handleLogout("/")}
            className={`group/item relative w-full flex items-center rounded-full transition-colors cursor-pointer text-[var(--cx-text-secondary)] hover:bg-red-500/10 hover:text-[var(--cx-status-error)] ${
              isCollapsedView ? "justify-center p-1" : "gap-3 px-4 py-3"
            }`}
            title={isCollapsedView ? "Logout" : undefined}
          >
            <span
              className={`relative z-10 flex items-center ${
                isCollapsedView ? "justify-center w-full" : "gap-3"
              }`}
            >
              <span className={iconShellClass}>
                <ArrowRightOnRectangleIcon className="w-5 h-5" />
              </span>
              {isCollapsedView ? (
                <span className="sr-only">Logout</span>
              ) : (
                <span className="whitespace-nowrap text-sm">Logout</span>
              )}
            </span>
          </button>
        </motion.div>
      </div>
    </motion.aside>
  );
};

export default Sidebar;
