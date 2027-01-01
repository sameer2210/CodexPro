import { useState } from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  FolderKanban,
  Home,
  LayoutDashboard,
  Map,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Trophy,
  X,
} from "lucide-react";
import { resolveActiveAuthContext } from "../../../api/authTokens";
import { useAuth } from "../../../context/AuthContext";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { logout } from "../../../store/slices/authSlice";
import BrandLogo from "../../ui/BrandLogo";
import SidebarFooter from "../../layout/SidebarFooter";

const StudySidebar = ({
  collapsed = false,
  onToggleCollapse,
  onHoverExpand,
  onHoverCollapse,
  mobileOpen = false,
  onCloseMobile,
  onOpenNoteSpace,
  userProfile: _userProfile = { name: "Learner", initials: "L", tier: "Free" },
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const { logout: logoutAcademy, isAuthenticated: academyAuthenticated } =
    useAuth();
  const [practiceOpen, setPracticeOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState(null);
  const expandedWidth = 256;
  const collapsedWidth = 80;

  const isActive = (path) =>
    path === "/study"
      ? location.pathname === "/study"
      : location.pathname === path || location.pathname.startsWith(`${path}/`);

  const go = (path) => {
    navigate(path);
    onCloseMobile?.();
  };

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
    onCloseMobile?.();
  };

  const handleHoverExpand = () => {
    if (!mobileOpen && onHoverExpand) {
      onHoverExpand();
    }
  };

  const handleHoverCollapse = () => {
    if (!mobileOpen && !openMenu && onHoverCollapse) {
      onHoverCollapse();
    }
  };

  const navContent = (isCompact) => (
    <div className="h-full flex flex-col bg-[var(--cx-bg-shell)] text-[var(--cx-text-primary)] border-r border-[var(--cx-border-subtle)] select-none transition-colors">
      {/* Brand Header (matches Main Sidebar) */}
      <div
        className={`shrink-0 px-4 pt-4 pb-3 flex items-center ${
          isCompact ? "justify-center" : "justify-between"
        }`}
      >
        <motion.button
          type="button"
          initial={false}
          animate={{
            opacity: 1,
            scale: isCompact ? 0.95 : 1,
          }}
          onClick={() => go("/dashboard")}
          aria-label="Go to Main Dashboard"
          className={`flex items-center justify-center rounded-full bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-default)] transition-all cursor-pointer ${
            isCompact ? "w-11 h-11" : "w-10 h-10"
          }`}
        >
          <BrandLogo sizeClass="w-10 h-10" alt="CodeX logo" />
        </motion.button>

        {onToggleCollapse && !mobileOpen && !isCompact && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCompact ? "Expand study sidebar" : "Collapse study sidebar"}
            className="p-1.5 rounded-md text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-active)] cursor-pointer"
          >
            {isCompact ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}

        {mobileOpen && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close study menu"
            className="p-1.5 rounded-md text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] lg:hidden cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Navigation */}
      <nav
        aria-label="Study navigation"
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5"
      >
        {/* Top Main Dashboard Link (aligned with Arena sidebar hierarchy) */}
        <div className="space-y-1">
          {!isCompact && (
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--cx-text-muted)]">
              Workspace
            </div>
          )}
          <button
            type="button"
            onClick={() => go("/dashboard")}
            aria-label="Return to Main Dashboard"
            title={isCompact ? "Main Dashboard" : undefined}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isActive("/dashboard")
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
                : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)]"
            }`}
          >
            <LayoutDashboard className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Main Dashboard</span>}
          </button>
          <button
            type="button"
            onClick={() => go("/arena")}
            aria-label="Open Arena Dashboard"
            title={isCompact ? "Arena Dashboard" : undefined}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isActive("/arena")
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
                : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)]"
            }`}
          >
            <Trophy className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Arena Dashboard</span>}
          </button>
        </div>

        {/* PREP Group */}
        <div className="space-y-1">
          {!isCompact && (
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--cx-text-muted)]">
              Prep
            </div>
          )}

          <button
            type="button"
            onClick={() => go("/study")}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isActive("/study")
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
                : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)]"
            }`}
          >
            <Home className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Study Home</span>}
          </button>

          <button
            type="button"
            onClick={() => go("/study/prep-hub")}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isActive("/study/prep-hub")
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
                : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)]"
            }`}
          >
            <Map className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Prephub</span>}
          </button>

          {/* Practice Collapsible */}
          <div>
            <button
              type="button"
              onClick={() => {
                if (isCompact) {
                  go("/study/dsa");
                } else {
                  setPracticeOpen((p) => !p);
                }
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Code2 className="w-4 h-4 flex-shrink-0" />
                {!isCompact && <span>Practice</span>}
              </span>
              {!isCompact &&
                (practiceOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--cx-text-muted)]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-[var(--cx-text-muted)]" />
                ))}
            </button>

            {!isCompact && practiceOpen && (
              <div className="ml-5 pl-3 border-l border-[var(--cx-border-subtle)] mt-1 space-y-1">
                <button
                  type="button"
                  onClick={() => go("/study/dsa")}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isActive("/study/dsa")
                      ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                      : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)]"
                  }`}
                >
                  DSA
                </button>
                <div className="px-2.5 py-1.5 text-xs text-[var(--cx-text-muted)] flex items-center justify-between">
                  <span>SQL</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)]">
                    Soon
                  </span>
                </div>
                <div className="px-2.5 py-1.5 text-xs text-[var(--cx-text-muted)] flex items-center justify-between">
                  <span>Aptitude</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)]">
                    Soon
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => go("/study/planly")}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isActive("/study/planly")
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
                : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)]"
            }`}
          >
            <CalendarDays className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Planly</span>}
          </button>

          <button
            type="button"
            onClick={() => go("/study/system-design")}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isActive("/study/system-design")
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
                : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)]"
            }`}
          >
            <FolderKanban className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>System Design</span>}
          </button>

          <button
            type="button"
            onClick={() => go("/study/visualizer")}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isActive("/study/visualizer")
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
                : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)]"
            }`}
          >
            <Cpu className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>DSA Visualizer</span>}
          </button>
        </div>

        {/* MY SPACE Group */}
        <div className="space-y-1">
          {!isCompact && (
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--cx-text-muted)]">
              My Space
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              onOpenNoteSpace?.();
              onCloseMobile?.();
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)] cursor-pointer"
          >
            <NotebookPen className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>NoteSpace</span>}
          </button>
          <button
            type="button"
            onClick={() => go("/dsa-progress")}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)] cursor-pointer"
          >
            <BookOpen className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>DSA Progress</span>}
          </button>
        </div>
      </nav>

      {/* Shared Anchored Profile & Notifications Footer */}
      <div className="px-3 pb-3">
        <SidebarFooter
          isCollapsedView={isCompact}
          isMobile={mobileOpen}
          onCloseMobile={onCloseMobile}
          onLogout={handleLogout}
          openMenu={openMenu}
          setOpenMenu={setOpenMenu}
        />
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (hover-to-expand matching Main Sidebar) */}
      <motion.aside
        initial={false}
        animate={{
          width: collapsed ? collapsedWidth : expandedWidth,
        }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        onMouseEnter={handleHoverExpand}
        onMouseLeave={handleHoverCollapse}
        onFocusCapture={handleHoverExpand}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            handleHoverCollapse();
          }
        }}
        className="hidden lg:block fixed inset-y-0 left-0 z-40 overflow-hidden"
      >
        {navContent(collapsed)}
      </motion.aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[256px] max-w-[85vw] h-full z-10">
            {navContent(false)}
          </div>
        </div>
      )}
    </>
  );
};

export default StudySidebar;
