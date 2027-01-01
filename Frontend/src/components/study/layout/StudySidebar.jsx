import { useState } from "react";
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
  Sparkles,
  X,
} from "lucide-react";

const StudySidebar = ({
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  onOpenNoteSpace,
  userProfile = { name: "Learner", initials: "L", tier: "Free" },
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [practiceOpen, setPracticeOpen] = useState(true);

  const isActive = (path) =>
    path === "/study"
      ? location.pathname === "/study"
      : location.pathname === path || location.pathname.startsWith(`${path}/`);

  const go = (path) => {
    navigate(path);
    onCloseMobile?.();
  };

  const navContent = (isCompact) => (
    <div className="h-full flex flex-col bg-[var(--study-bg-sidebar)] text-[var(--study-text-primary)] border-r border-[var(--study-border-subtle)] select-none transition-colors">
      {/* Header */}
      <div className="h-14 px-3.5 flex items-center justify-between border-b border-[var(--study-border-subtle)] flex-shrink-0">
        <button
          type="button"
          onClick={() => go("/study")}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          <div className="w-7 h-7 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] flex items-center justify-center font-bold text-xs flex-shrink-0">
            CX
          </div>
          {!isCompact && (
            <span className="font-semibold text-sm tracking-tight truncate">
              CodeX <span className="text-[var(--study-text-muted)] font-normal">Study</span>
            </span>
          )}
        </button>

        {onToggleCollapse && !mobileOpen && (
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
            onClick={() => go("/problems")}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-elevated)] cursor-pointer"
          >
            <BookOpen className="w-4 h-4 flex-shrink-0" />
            {!isCompact && <span>All Problems</span>}
          </button>
        </div>
      </nav>

      {/* Fixed Bottom Main Dashboard Navigation */}
      <div className="px-2.5 py-2 border-t border-[var(--cx-border-subtle)] flex-shrink-0">
        <button
          type="button"
          onClick={() => go("/dashboard")}
          aria-label="Return to Main Dashboard"
          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-active)] border border-transparent hover:border-[var(--cx-border-subtle)] transition-colors cursor-pointer"
        >
          <LayoutDashboard className="w-4 h-4 flex-shrink-0 text-[#2563EB]" />
          {!isCompact && <span>Dashboard</span>}
        </button>
      </div>

      {/* Sticky Profile Footer */}
      <div className="p-3 border-t border-[var(--cx-border-subtle)] flex items-center justify-between gap-2 flex-shrink-0 bg-[var(--cx-bg-canvas)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-subtle)] flex items-center justify-center text-xs font-semibold text-[var(--cx-text-primary)] flex-shrink-0">
            {userProfile.initials}
          </div>
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--cx-text-primary)] truncate">
                {userProfile.name}
              </div>
              <div className="text-[11px] text-[var(--cx-text-muted)]">
                {userProfile.tier}
              </div>
            </div>
          )}
        </div>

        {!isCompact && userProfile.tier !== "Plus" && (
          <button
            type="button"
            onClick={() => go("/premium")}
            className="px-2.5 py-1 rounded-full bg-[#EAB308]/12 border border-[#EAB308]/35 text-[#EAB308] text-[11px] font-semibold flex items-center gap-1 hover:bg-[#EAB308]/20 cursor-pointer flex-shrink-0"
          >
            <Sparkles className="w-3 h-3" />
            <span>Upgrade</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-40 border-r border-[var(--cx-border-subtle)] transition-[width] duration-200 ${
          collapsed ? "w-[72px]" : "w-[248px]"
        }`}
      >
        {navContent(collapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[248px] max-w-[85vw] h-full border-r border-[var(--cx-border-subtle)] z-10">
            {navContent(false)}
          </div>
        </div>
      )}
    </>
  );
};

export default StudySidebar;
