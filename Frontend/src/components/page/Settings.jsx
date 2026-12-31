import {
  ArrowRightOnRectangleIcon,
  BellIcon,
  CreditCardIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  PhotoIcon,
  ShieldCheckIcon,
  SunIcon,
  UserCircleIcon,
  UserGroupIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getAcademyToken } from "../../api/authTokens";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { notify } from "../../lib/notify";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { logout } from "../../store/slices/authSlice";
import axiosClient from "../../utils/axiosClient";
import AppShell from "../layout/AppShell";
import Badge from "../ui/Badge";
import Button from "../ui/Button";
import Card from "../ui/Card";

const EASE = [0.22, 1, 0.36, 1];

const SETTINGS_GROUPS = [
  {
    label: "Account",
    items: [
      { id: "profile", label: "My account", icon: UserCircleIcon },
      { id: "notifications", label: "Notifications", icon: BellIcon },
    ],
  },
  {
    label: "Workspace",
    items: [
      { id: "team", label: "People & Team", icon: UsersIcon },
      { id: "security", label: "Security", icon: ShieldCheckIcon },
      { id: "billing", label: "Billing", icon: CreditCardIcon },
    ],
  },
];

const Toggle = ({ enabled, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={enabled}
    aria-label={label}
    onClick={onChange}
    className={`relative h-6 w-11 rounded-full transition-colors duration-200 focus:outline-none cursor-pointer ${
      enabled
        ? "bg-[var(--cx-accent-lime)]"
        : "bg-[var(--cx-bg-nav-active)] border border-[var(--cx-border-default)]"
    }`}
  >
    <motion.span
      layout
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      className={`block h-4 w-4 rounded-full shadow-sm absolute top-1 left-1 ${
        enabled ? "translate-x-5 bg-[#0E0E10]" : "translate-x-0 bg-[var(--cx-bg-canvas)]"
      }`}
    />
  </button>
);

const Settings = () => {
  const { isDarkMode, toggleTheme } = useTheme();
  const { user: academyUser } = useAuth();
  const teamUser = useAppSelector((state) => state.auth.user);
  const activeUser = academyUser || teamUser;
  const [activeTab, setActiveTab] = useState("profile");
  const [settingsQuery, setSettingsQuery] = useState("");
  const { teamMembers, isLoading } = useAppSelector((state) => state.projects);
  const [savingProfile, setSavingProfile] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const handleLogout = () => {
    dispatch(logout());
    navigate("/login");
  };

  const [profile, setProfile] = useState(() => ({
    name:
      activeUser?.firstName ||
      activeUser?.name ||
      activeUser?.username ||
      "CodeX Developer",
    email: activeUser?.emailId || activeUser?.email || "",
    bio: activeUser?.bio || "",
    avatar: activeUser?.profileImage || "",
  }));

  useEffect(() => {
    if (!activeUser) return;
    setProfile((prev) => ({
      name:
        activeUser.firstName ||
        activeUser.name ||
        activeUser.username ||
        prev.name,
      email: activeUser.emailId || activeUser.email || prev.email,
      bio: activeUser.bio ?? prev.bio,
      avatar: activeUser.profileImage || prev.avatar,
    }));
  }, [activeUser]);

  const [notifications, setNotifications] = useState(() => {
    try {
      const saved = localStorage.getItem("codex_notification_prefs");
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage errors
    }
    return {
      email: true,
      push: false,
      slack: true,
      marketing: false,
    };
  });

  const handleToggleNotification = (key) => {
    setNotifications((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem("codex_notification_prefs", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleSaveProfile = async (e) => {
    e?.preventDefault?.();
    setSaveMessage(null);
    setSaveError(null);
    const trimmedName = profile.name.trim();
    if (!trimmedName) {
      setSaveError("Display name is required.");
      return;
    }

    if (!getAcademyToken()) {
      setSaveError(
        "Team workspace profile details are managed by your workspace admin. Sign in with an Academy account to edit personal profile settings.",
      );
      return;
    }

    setSavingProfile(true);
    try {
      await axiosClient.put("/user/updateProfile", {
        firstName: trimmedName,
        bio: profile.bio.trim(),
      });
      setSaveMessage("Profile settings saved.");
      notify("Profile settings saved", "success");
    } catch (err) {
      const msg =
        err?.response?.data?.message || "Failed to save profile settings.";
      setSaveError(msg);
      notify(msg, "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const contentVariants = {
    hidden: { opacity: 0, y: 6 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: EASE } },
    exit: { opacity: 0, y: -6, transition: { duration: 0.15 } },
  };

  const profileAvatar = profile.avatar?.trim()
    ? profile.avatar.trim()
    : `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name || "User")}&background=random`;

  const normalizedQuery = settingsQuery.trim().toLowerCase();

  return (
    <AppShell
      eyebrow="Preferences"
      title="Settings"
      subtitle="Manage your workspace preferences, appearance, notifications, and team access."
      maxWidthClass="max-w-6xl"
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={handleLogout}
          className="text-[var(--cx-status-error)]"
        >
          <ArrowRightOnRectangleIcon className="w-4 h-4 mr-1.5" />
          Logout
        </Button>
      }
    >
      <div className="flex flex-col lg:flex-row gap-8 flex-1 min-w-0">
        {/* Loopsii-style Grouped Settings Navigation */}
        <nav className="lg:w-60 flex-shrink-0 space-y-4">
          <div className="relative">
            <MagnifyingGlassIcon className="w-4 h-4 text-[var(--cx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Search settings"
              aria-label="Search settings"
              className="w-full h-9 pl-9 pr-3 rounded-[8px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)]"
            />
          </div>

          <div className="flex flex-row lg:flex-col gap-4 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 scrollbar-hide">
            {SETTINGS_GROUPS.map((group) => {
              const visibleItems = group.items.filter((item) =>
                !normalizedQuery
                  ? true
                  : item.label.toLowerCase().includes(normalizedQuery),
              );
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.label} className="flex lg:flex-col gap-1 min-w-max">
                  <p className="hidden lg:block px-2.5 pb-1 text-[11px] font-medium text-[var(--cx-text-muted)]">
                    {group.label}
                  </p>
                  {visibleItems.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-[8px] transition-colors whitespace-nowrap text-sm font-medium cursor-pointer ${
                          isActive
                            ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                            : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)]"
                        }`}
                      >
                        <tab.icon className="w-4 h-4 shrink-0" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </nav>

        {/* Settings Content Area */}
        <div className="flex-1 max-w-3xl relative min-h-[480px] min-w-0">
          <AnimatePresence mode="wait">
            {activeTab === "profile" && (
              <motion.div
                key="profile"
                variants={contentVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="space-y-6"
              >
                <Card className="p-6">
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                    <div className="relative group cursor-pointer">
                      <img
                        src={profileAvatar}
                        alt={`${profile.name || "User"} avatar`}
                        className="w-20 h-20 rounded-full object-cover border border-[var(--cx-border-default)]"
                      />
                      <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <PhotoIcon className="w-6 h-6 text-white" />
                      </div>
                    </div>
                    <div className="text-center sm:text-left">
                      <h3 className="text-lg font-semibold text-[var(--cx-text-primary)]">
                        {profile.name}
                      </h3>
                      <p className="text-sm text-[var(--cx-text-muted)] mb-4">
                        {profile.email}
                      </p>
                      <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => navigate("/profile")}
                        >
                          Manage photo & account
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>

                <Card className="p-6 space-y-5">
                  <form onSubmit={handleSaveProfile} className="space-y-5">
                    {saveMessage && (
                      <div className="px-3.5 py-2.5 rounded-[10px] border border-emerald-500/30 bg-emerald-500/10 text-xs text-[var(--cx-status-success)]">
                        {saveMessage}
                      </div>
                    )}
                    {saveError && (
                      <div className="px-3.5 py-2.5 rounded-[10px] border border-red-500/30 bg-red-500/10 text-xs text-[var(--cx-status-error)]">
                        {saveError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-[var(--cx-text-secondary)]">
                          Display Name
                        </label>
                        <input
                          type="text"
                          value={profile.name}
                          onChange={(e) =>
                            setProfile({ ...profile, name: e.target.value })
                          }
                          className="w-full h-10 px-3.5 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-[var(--cx-text-secondary)]">
                          Email Address
                        </label>
                        <input
                          type="email"
                          value={profile.email}
                          readOnly
                          className="w-full h-10 px-3.5 rounded-[10px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] text-sm text-[var(--cx-text-muted)] outline-none cursor-not-allowed"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-[var(--cx-text-secondary)]">
                        Bio
                      </label>
                      <textarea
                        rows={3}
                        value={profile.bio}
                        onChange={(e) =>
                          setProfile({ ...profile, bio: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 rounded-[10px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)] resize-none"
                      />
                    </div>
                    <div className="flex justify-end pt-2">
                      <Button
                        type="submit"
                        variant="lime"
                        size="md"
                        disabled={savingProfile}
                      >
                        {savingProfile ? "Saving…" : "Save Changes"}
                      </Button>
                    </div>
                  </form>
                </Card>

                <Card className="p-6 flex items-center justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-base text-[var(--cx-text-primary)]">
                      Appearance
                    </h3>
                    <p className="text-sm text-[var(--cx-text-muted)]">
                      Switch between light and dark studio themes
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={toggleTheme}
                    aria-label="Toggle theme"
                  >
                    {isDarkMode ? (
                      <>
                        <SunIcon className="w-4 h-4 mr-1.5" />
                        Light
                      </>
                    ) : (
                      <>
                        <MoonIcon className="w-4 h-4 mr-1.5" />
                        Dark
                      </>
                    )}
                  </Button>
                </Card>
              </motion.div>
            )}

            {activeTab === "team" && (
              <motion.div
                key="team"
                variants={contentVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                <Card className="p-6">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                    <div>
                      <h3 className="text-lg font-semibold text-[var(--cx-text-primary)]">
                        Team Management
                      </h3>
                      <p className="text-sm text-[var(--cx-text-muted)] mt-0.5">
                        Control access and roles for your workspace.
                      </p>
                    </div>
                    <Button
                      variant="lime"
                      size="sm"
                      onClick={() => navigate("/team")}
                    >
                      <UserGroupIcon className="w-4 h-4 mr-1.5" />
                      Invite Member
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {(teamMembers || []).length === 0 ? (
                      <p className="text-sm text-[var(--cx-text-muted)] py-4">
                        {isLoading
                          ? "Loading team members…"
                          : "No team members found."}
                      </p>
                    ) : (
                      (teamMembers || []).map((member) => {
                        const memberName =
                          member.name || member.username || "Unknown";
                        const memberEmail =
                          member.email || member.username || "—";
                        const memberRole =
                          member.role || (member.isAdmin ? "Admin" : "Member");

                        return (
                          <div
                            key={member._id || member.id || member.username}
                            className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-[12px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] gap-4"
                          >
                            <div className="flex items-center gap-3">
                              <img
                                src={`https://ui-avatars.com/api/?name=${encodeURIComponent(memberName)}&background=random`}
                                alt={memberName}
                                className="w-9 h-9 rounded-full"
                              />
                              <div>
                                <p className="font-medium text-sm text-[var(--cx-text-primary)]">
                                  {memberName}
                                </p>
                                <p className="text-xs text-[var(--cx-text-muted)]">
                                  {memberEmail}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                              <Badge
                                variant={
                                  memberRole === "Admin" ? "lime" : "neutral"
                                }
                              >
                                {memberRole}
                              </Badge>
                              <button
                                type="button"
                                className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:underline cursor-pointer"
                              >
                                Edit
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </Card>
              </motion.div>
            )}

            {activeTab === "notifications" && (
              <motion.div
                key="notifications"
                variants={contentVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                <Card className="p-6">
                  <h3 className="text-lg font-semibold text-[var(--cx-text-primary)] mb-6">
                    Notification Preferences
                  </h3>
                  <div className="space-y-5">
                    {Object.entries(notifications).map(([key, value]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between pb-5 border-b border-[var(--cx-border-subtle)] last:border-0 last:pb-0 gap-4"
                      >
                        <div>
                          <p className="font-medium text-sm capitalize text-[var(--cx-text-primary)]">
                            {key} Notifications
                          </p>
                          <p className="text-xs text-[var(--cx-text-muted)] mt-0.5">
                            Receive updates regarding your projects via {key}.
                          </p>
                        </div>
                        <Toggle
                          label={`${key} notifications`}
                          enabled={value}
                          onChange={() => handleToggleNotification(key)}
                        />
                      </div>
                    ))}
                  </div>
                </Card>
              </motion.div>
            )}

            {["security", "billing"].includes(activeTab) && (
              <motion.div
                key="placeholder"
                variants={contentVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
              >
                <Card className="p-8 sm:p-12 text-center">
                  <div className="w-12 h-12 rounded-full bg-[var(--cx-accent-sky-soft)] text-[var(--cx-text-primary)] flex items-center justify-center mx-auto mb-4">
                    <KeyIcon className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-semibold text-[var(--cx-text-primary)] mb-2">
                    {activeTab === "billing"
                      ? "Workspace Billing"
                      : "Security Controls"}
                  </h3>
                  <p className="text-sm text-[var(--cx-text-muted)] max-w-md mx-auto mb-5">
                    {activeTab === "billing"
                      ? "Manage your CodeX subscription and token top-ups in the membership portal."
                      : "Manage password updates, email verification, and account security in your profile."}
                  </p>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() =>
                      navigate(activeTab === "billing" ? "/premium" : "/profile")
                    }
                  >
                    {activeTab === "billing"
                      ? "Open Plans & Billing"
                      : "Open Account Security"}
                  </Button>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </AppShell>
  );
};

export default Settings;
