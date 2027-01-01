import {
  ArrowRightOnRectangleIcon,
  BugAntIcon,
  CheckIcon,
  ChevronRightIcon,
  Cog6ToothIcon,
  ComputerDesktopIcon,
  MoonIcon,
  SparklesIcon,
  SunIcon,
  UserPlusIcon,
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { MOTION_DURATION, MOTION_EASE } from "../../lib/motion";
import Badge from "../ui/Badge";

const ProfilePopover = ({
  popoverRef,
  coords,
  displayName,
  subtitle,
  avatarUrl,
  initials,
  isDarkMode,
  onToggleTheme,
  hasUnreadWhatsNew = false,
  onOpenFullScreen,
  onInviteTeam,
  onWindowsAppClick,
  onLogout,
}) => {
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const firstItemRef = useRef(null);

  useEffect(() => {
    firstItemRef.current?.focus();
  }, []);

  const handleSelectTheme = (targetDark) => {
    if (Boolean(isDarkMode) !== Boolean(targetDark)) {
      onToggleTheme();
    }
    setThemeMenuOpen(false);
  };

  const itemClass =
    "w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[10px] text-[13px] font-medium text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cx-border-strong)] transition-colors cursor-pointer";

  return (
    <motion.div
      ref={popoverRef}
      role="menu"
      aria-label="Profile menu"
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.snappy }}
      style={{
        position: "fixed",
        left: coords.left,
        bottom: coords.bottom,
        width: coords.maxWidth,
        zIndex: 70,
      }}
      className="rounded-[16px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] shadow-[var(--cx-shadow-float)] p-2 overflow-visible"
    >
      {/* Account Header */}
      <button
        ref={firstItemRef}
        type="button"
        role="menuitem"
        onClick={() => onOpenFullScreen("/profile")}
        className="w-full flex items-center justify-between gap-2.5 p-2.5 rounded-[12px] hover:bg-[var(--cx-bg-nav-hover)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cx-border-strong)] transition-colors cursor-pointer text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="w-9 h-9 rounded-full object-cover border border-[var(--cx-border-subtle)] shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[var(--cx-accent-sky)] text-black text-xs font-semibold flex items-center justify-center shrink-0 border border-black/10">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[var(--cx-text-primary)] truncate">
              {displayName}
            </p>
            <p className="text-[11px] text-[var(--cx-text-muted)] truncate">
              {subtitle}
            </p>
          </div>
        </div>
        <ChevronRightIcon className="w-4 h-4 text-[var(--cx-text-muted)] shrink-0" />
      </button>

      <div className="my-1.5 border-t border-[var(--cx-border-subtle)]" />

      {/* Workspace & App Actions */}
      <div className="space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => onOpenFullScreen("/settings")}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Cog6ToothIcon className="w-4 h-4 text-[var(--cx-text-secondary)] shrink-0" />
            <span className="truncate">Settings</span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={onInviteTeam}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <UserPlusIcon className="w-4 h-4 text-[var(--cx-text-secondary)] shrink-0" />
            <span className="truncate">Invite your team</span>
          </span>
        </button>

        {/* Theme Submenu Trigger */}
        <div>
          <button
            type="button"
            role="menuitem"
            aria-expanded={themeMenuOpen}
            onClick={() => setThemeMenuOpen((prev) => !prev)}
            className={itemClass}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              {isDarkMode ? (
                <MoonIcon className="w-4 h-4 text-[var(--cx-text-secondary)] shrink-0" />
              ) : (
                <SunIcon className="w-4 h-4 text-[var(--cx-text-secondary)] shrink-0" />
              )}
              <span className="truncate">Theme</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-mono text-[var(--cx-text-muted)]">
                {isDarkMode ? "Dark" : "Light"}
              </span>
              <ChevronRightIcon
                className={`w-3.5 h-3.5 text-[var(--cx-text-muted)] transition-transform duration-150 ${
                  themeMenuOpen ? "rotate-90" : ""
                }`}
              />
            </span>
          </button>

          {themeMenuOpen && (
            <div
              role="menu"
              aria-label="Theme options"
              className="mt-1 mb-1 ml-3 pl-2 border-l border-[var(--cx-border-subtle)] space-y-0.5"
            >
              <button
                type="button"
                role="menuitemradio"
                aria-checked={!isDarkMode}
                onClick={() => handleSelectTheme(false)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <SunIcon className="w-3.5 h-3.5 text-[var(--cx-text-secondary)]" />
                  Light
                </span>
                {!isDarkMode && <CheckIcon className="w-3.5 h-3.5 text-[var(--cx-text-primary)]" />}
              </button>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={isDarkMode}
                onClick={() => handleSelectTheme(true)}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[var(--cx-text-primary)] hover:bg-[var(--cx-bg-nav-hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <MoonIcon className="w-3.5 h-3.5 text-[var(--cx-text-secondary)]" />
                  Dark
                </span>
                {isDarkMode && <CheckIcon className="w-3.5 h-3.5 text-[var(--cx-text-primary)]" />}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          role="menuitem"
          onClick={onWindowsAppClick}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <ComputerDesktopIcon className="w-4 h-4 text-[var(--cx-text-secondary)] shrink-0" />
            <span className="truncate">Windows app</span>
          </span>
          <Badge tone="sky">Beta</Badge>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => onOpenFullScreen("/notifications")}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <SparklesIcon className="w-4 h-4 text-[var(--cx-text-secondary)] shrink-0" />
            <span className="truncate">What&apos;s new</span>
          </span>
          {hasUnreadWhatsNew && (
            <span
              aria-label="Unread updates"
              className="w-2 h-2 rounded-full bg-[var(--cx-accent-coral)] shrink-0"
            />
          )}
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => onOpenFullScreen("/help")}
          className={itemClass}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <BugAntIcon className="w-4 h-4 text-[var(--cx-text-secondary)] shrink-0" />
            <span className="truncate">Report a bug</span>
          </span>
        </button>
      </div>

      <div className="my-1.5 border-t border-[var(--cx-border-subtle)]" />

      {/* Destructive Log out */}
      <button
        type="button"
        role="menuitem"
        onClick={onLogout}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[13px] font-medium text-[var(--cx-status-error)] hover:bg-red-500/10 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cx-status-error)] transition-colors cursor-pointer"
      >
        <ArrowRightOnRectangleIcon className="w-4 h-4 shrink-0" />
        <span>Log out</span>
      </button>
    </motion.div>
  );
};

export default ProfilePopover;
