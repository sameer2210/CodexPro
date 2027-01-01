import { useState } from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Award,
  BookOpen,
  Code2,
  GraduationCap,
  LayoutDashboard,
  MessageSquare,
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
import { MOTION_EASE } from "../../../lib/motion";

const ArenaSidebar = ({
  collapsed = false,
  onToggleCollapse,
  onHoverExpand,
  onHoverCollapse,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const { logout: logoutAcademy, isAuthenticated: academyAuthenticated } =
    useAuth();
  const [openMenu, setOpenMenu] = useState(null);
  const expandedWidth = 256;
  const collapsedWidth = 80;

  const isActive = (path) => {
    if (path === "/arena") {
      return location.pathname === "/arena";
    }
    if (path === "/contests") {
      return (
        location.pathname === "/contests" ||
        location.pathname.startsWith("/contest/")
      );
    }
    return (
      location.pathname === path || location.pathname.startsWith(`${path}/`)
    );
  };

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

  const navItemClass = (active) =>
    `w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
      active
        ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)]"
        : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)]"
    }`;

  const navContent = (isCompact) => (
    <div className="h-full flex flex-col bg-[var(--cx-bg-shell)] text-[var(--cx-text-primary)] border-r border-[var(--cx-border-subtle)] select-none transition-colors">
      {/* Brand Header */}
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
            aria-label={isCompact ? "Expand arena sidebar" : "Collapse arena sidebar"}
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
            aria-label="Close arena menu"
            className="p-1.5 rounded-md text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] lg:hidden cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Navigation */}
      <nav
        aria-label="Arena navigation"
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5"
      >
        {/* A. Top Navigation — Cross Dashboard */}
        <div className="space-y-1">
          {!isCompact && (
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--cx-text-muted)]">
              Workspace
            </div>
          )}

          <button
            type="button"
            onClick={() => go("/dashboard")}
            aria-label="Main Dashboard"
            title={isCompact ? "Main Dashboard" : undefined}
            className={navItemClass(isActive("/dashboard"))}
          >
            <LayoutDashboard className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Main Dashboard</span>}
          </button>

          <button
            type="button"
            onClick={() => go("/study")}
            aria-label="Study Dashboard"
            title={isCompact ? "Study Dashboard" : undefined}
            className={navItemClass(isActive("/study"))}
          >
            <GraduationCap className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Study Dashboard</span>}
          </button>
        </div>

        {/* B. Arena Navigation */}
        <div className="space-y-1">
          {!isCompact && (
            <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--cx-text-muted)]">
              Arena
            </div>
          )}

          <button
            type="button"
            onClick={() => go("/arena")}
            aria-label="Arena Home"
            title={isCompact ? "Arena Home" : undefined}
            className={navItemClass(isActive("/arena"))}
          >
            <Trophy className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Arena Home</span>}
          </button>

          <button
            type="button"
            onClick={() => go("/contests")}
            aria-label="Contests"
            title={isCompact ? "Contests" : undefined}
            className={navItemClass(isActive("/contests"))}
          >
            <Award className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Contests</span>}
          </button>

          <button
            type="button"
            onClick={() => go("/arena/problems")}
            aria-label="Problems"
            title={isCompact ? "Problems" : undefined}
            className={navItemClass(
              isActive("/arena/problems") ||
                isActive("/dsa-progress") ||
                isActive("/problems"),
            )}
          >
            <Code2 className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Problems</span>}
          </button>

          <button
            type="button"
            onClick={() => go("/arena/discuss")}
            aria-label="Discuss"
            title={isCompact ? "Discuss" : undefined}
            className={navItemClass(
              isActive("/arena/discuss") || isActive("/discuss"),
            )}
          >
            <MessageSquare className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>Discuss</span>}
          </button>

          <button
            type="button"
            onClick={() => go("/arena/dsa")}
            aria-label="DSA Practice"
            title={isCompact ? "DSA Practice" : undefined}
            className={navItemClass(
              isActive("/arena/dsa") || isActive("/study/dsa"),
            )}
          >
            <BookOpen className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>DSA Practice</span>}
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
      {/* Desktop Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? collapsedWidth : expandedWidth }}
        transition={{ duration: 0.25, ease: MOTION_EASE.primary }}
        onMouseEnter={handleHoverExpand}
        onMouseLeave={handleHoverCollapse}
        className="hidden lg:block fixed inset-y-0 left-0 z-40 flex-shrink-0 overflow-hidden"
      >
        {navContent(collapsed)}
      </motion.aside>

      {/* Desktop Spacer */}
      <motion.div
        initial={false}
        animate={{ width: collapsed ? collapsedWidth : expandedWidth }}
        transition={{ duration: 0.25, ease: MOTION_EASE.primary }}
        className="hidden lg:block flex-shrink-0"
        aria-hidden="true"
      />

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Arena navigation drawer"
        >
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            aria-hidden="true"
          />
          <motion.aside
            initial={{ x: -260 }}
            animate={{ x: 0 }}
            exit={{ x: -260 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="relative z-10 w-64 h-full"
          >
            {navContent(false)}
          </motion.aside>
        </div>
      )}
    </>
  );
};

export default ArenaSidebar;
