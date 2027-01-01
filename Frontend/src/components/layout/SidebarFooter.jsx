import { BellIcon, ChevronUpDownIcon } from "@heroicons/react/24/outline";
import { AnimatePresence } from "framer-motion";
import { useCallback, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { resolveActiveAuthContext, resolveIsAdmin } from "../../api/authTokens";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationContext";
import { useTheme } from "../../context/ThemeContext";
import { notify } from "../../lib/notify";
import { useAppSelector } from "../../store/hooks";
import TeamInvitationsModal from "../project/TeamInvitationsModal";
import NotificationsPopover from "./NotificationsPopover";
import ProfilePopover from "./ProfilePopover";
import useAnchoredPopover from "./useAnchoredPopover";

const SidebarFooter = ({
  isCollapsedView = false,
  isMobile = false,
  onCloseMobile,
  onLogout,
  openMenu,
  setOpenMenu,
  notifications = [],
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isDarkMode, toggleTheme } = useTheme();
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const teamUser = useAppSelector((state) => state.auth.user);
  const {
    user: academyUser,
    isAuthenticated: academyAuthenticated,
  } = useAuth();

  const {
    notifications: ctxNotifications,
    unreadCount: ctxUnreadCount,
    loading: ctxLoading,
    error: ctxError,
    refresh: ctxRefresh,
    markAllAsRead: ctxMarkAllAsRead,
    markAsRead: ctxMarkAsRead,
    respondToNotification,
  } = useNotifications();

  const hasLocalNotificationsOverride =
    Array.isArray(notifications) && notifications.length > 0;
  const effectiveNotifications = hasLocalNotificationsOverride
    ? notifications
    : ctxNotifications;
  const unreadNotificationsCount = hasLocalNotificationsOverride
    ? effectiveNotifications.filter((n) => !n.read).length
    : ctxUnreadCount;
  const handleMarkAll = onMarkAllNotificationsRead || ctxMarkAllAsRead;
  const handleMarkOne = onMarkNotificationRead || ctxMarkAsRead;

  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [hasUnreadWhatsNew, setHasUnreadWhatsNew] = useState(() => {
    try {
      return localStorage.getItem("codex_whats_new_seen") !== "1";
    } catch {
      return false;
    }
  });

  const footerRef = useRef(null);
  const popoverRef = useRef(null);
  const profileTriggerRef = useRef(null);
  const notificationsTriggerRef = useRef(null);

  const activeContext = resolveActiveAuthContext(location.pathname, {
    teamAuthenticated: reduxIsAuth,
    academyAuthenticated,
  });

  const isAdmin = resolveIsAdmin({
    pathname: location.pathname,
    teamUser,
    teamAuthenticated: reduxIsAuth,
    academyUser,
    academyAuthenticated,
  });

  const { displayName, subtitle, avatarUrl, initials } = useMemo(() => {
    if (activeContext === "team" && teamUser?.username) {
      const name = teamUser.username;
      return {
        displayName: name,
        subtitle: teamUser.teamName ? `Team · ${teamUser.teamName}` : "Team Workspace",
        avatarUrl: null,
        initials: name.slice(0, 2).toUpperCase(),
      };
    }

    const name =
      academyUser?.firstName ||
      teamUser?.username ||
      "CodeX Developer";
    const sub =
      academyUser?.emailId ||
      (teamUser?.teamName ? `Team · ${teamUser.teamName}` : "Workspace");
    return {
      displayName: name,
      subtitle: sub,
      avatarUrl: academyUser?.profileImage || null,
      initials: String(name).slice(0, 2).toUpperCase(),
    };
  }, [activeContext, teamUser, academyUser]);

  const unreadNotificationsCountComputed = unreadNotificationsCount;

  const returnFocusOnEscape = useCallback((closedMenu) => {
    if (closedMenu === "profile") {
      profileTriggerRef.current?.focus();
    } else if (closedMenu === "notifications") {
      notificationsTriggerRef.current?.focus();
    }
  }, []);

  const popoverCoords = useAnchoredPopover({
    openMenu,
    setOpenMenu,
    anchorRef: footerRef,
    popoverRef,
    pathname: location.pathname,
    popoverWidth: openMenu === "notifications" ? 340 : 272,
    horizontalOffset:
      openMenu === "notifications" && !isMobile
        ? isCollapsedView
          ? 12
          : 44
        : 0,
    verticalGap: 10,
    returnFocusOnEscape,
  });

  const openFullScreen = useCallback(
    (destination) => {
      setOpenMenu(null);
      if (destination === "/notifications") {
        try {
          localStorage.setItem("codex_whats_new_seen", "1");
        } catch {
          /* ignore */
        }
        setHasUnreadWhatsNew(false);
      }
      navigate(destination);
      if (isMobile && onCloseMobile) {
        onCloseMobile();
      }
    },
    [setOpenMenu, navigate, isMobile, onCloseMobile],
  );

  const handleInviteTeam = useCallback(() => {
    setOpenMenu(null);
    if (teamUser?.teamName && isAdmin) {
      setInviteModalOpen(true);
      return;
    }
    navigate("/collab");
    if (isMobile && onCloseMobile) {
      onCloseMobile();
    }
  }, [setOpenMenu, teamUser?.teamName, isAdmin, navigate, isMobile, onCloseMobile]);

  const handleWindowsAppClick = useCallback(() => {
    setOpenMenu(null);
    notify("CodeX Windows desktop app is currently in Beta.", "info");
  }, [setOpenMenu]);

  const handleLogoutClick = useCallback(() => {
    setOpenMenu(null);
    onLogout?.("/");
  }, [setOpenMenu, onLogout]);

  const toggleMenu = (menu) => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  const popoverContent = (
    <AnimatePresence>
      {openMenu === "profile" && (
        <ProfilePopover
          key="profile-popover"
          popoverRef={popoverRef}
          coords={popoverCoords}
          displayName={displayName}
          subtitle={subtitle}
          avatarUrl={avatarUrl}
          initials={initials}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          hasUnreadWhatsNew={hasUnreadWhatsNew}
          onOpenFullScreen={openFullScreen}
          onInviteTeam={handleInviteTeam}
          onWindowsAppClick={handleWindowsAppClick}
          onLogout={handleLogoutClick}
        />
      )}
      {openMenu === "notifications" && (
        <NotificationsPopover
          key="notifications-popover"
          popoverRef={popoverRef}
          coords={popoverCoords}
          notifications={effectiveNotifications}
          loading={!hasLocalNotificationsOverride && ctxLoading}
          error={!hasLocalNotificationsOverride ? ctxError : null}
          onRetry={ctxRefresh}
          onMarkAllRead={handleMarkAll}
          onMarkOneRead={handleMarkOne}
          onRespond={respondToNotification}
          onOpenFullScreen={openFullScreen}
        />
      )}
    </AnimatePresence>
  );

  return (
    <>
      <div
        ref={footerRef}
        className="shrink-0 pt-3 mt-2 border-t border-[var(--cx-border-subtle)]"
      >
        <div
          className={`flex items-center gap-1.5 ${
            isCollapsedView ? "flex-col" : "justify-between"
          }`}
        >
          {/* Profile Trigger */}
          <button
            ref={profileTriggerRef}
            type="button"
            aria-label="Open profile menu"
            aria-haspopup="menu"
            aria-expanded={openMenu === "profile"}
            onClick={() => toggleMenu("profile")}
            title={isCollapsedView ? displayName : undefined}
            className={`flex items-center rounded-[10px] transition-colors cursor-pointer min-w-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cx-border-strong)] ${
              isCollapsedView ? "justify-center p-1.5" : "flex-1 gap-2.5 px-2 py-1.5"
            } ${
              openMenu === "profile"
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-bg-nav-hover)] hover:text-[var(--cx-text-primary)]"
            }`}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="w-8 h-8 rounded-full object-cover border border-[var(--cx-border-subtle)] shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[var(--cx-accent-sky)] text-black text-[11px] font-semibold flex items-center justify-center shrink-0 border border-black/10">
                {initials}
              </div>
            )}

            {!isCollapsedView && (
              <>
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-[13px] font-medium text-[var(--cx-text-primary)] truncate leading-tight">
                    {displayName}
                  </p>
                  <p className="text-[11px] text-[var(--cx-text-muted)] truncate leading-tight">
                    {subtitle}
                  </p>
                </div>
                <ChevronUpDownIcon className="w-4 h-4 text-[var(--cx-text-muted)] shrink-0" />
              </>
            )}
          </button>

          {/* Notifications Bell Trigger */}
          <button
            ref={notificationsTriggerRef}
            type="button"
            aria-label="Open notifications"
            aria-haspopup="dialog"
            aria-expanded={openMenu === "notifications"}
            onClick={() => toggleMenu("notifications")}
            title="Notifications"
            className={`relative w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cx-border-strong)] ${
              openMenu === "notifications"
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-bg-nav-hover)] hover:text-[var(--cx-text-primary)]"
            }`}
          >
            <BellIcon className="w-5 h-5" />
            {unreadNotificationsCountComputed > 0 && (
              <span
                aria-label={`${unreadNotificationsCountComputed} unread notifications`}
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--cx-accent-coral)]"
              />
            )}
          </button>
        </div>
      </div>

      {typeof document !== "undefined"
        ? createPortal(popoverContent, document.body)
        : popoverContent}

      {teamUser?.teamName && (
        <TeamInvitationsModal
          teamName={teamUser.teamName}
          isOpen={inviteModalOpen}
          onClose={() => setInviteModalOpen(false)}
          isDarkMode={isDarkMode}
        />
      )}
    </>
  );
};

export default SidebarFooter;
