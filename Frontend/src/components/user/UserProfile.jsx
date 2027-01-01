import React, { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Code2,
  ExternalLink,
  Flame,
  Github,
  Globe,
  KeyRound,
  Linkedin,
  MailCheck,
  MailWarning,
  Pencil,
  Plus,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Twitter,
  Upload,
  User as UserIcon,
  X,
} from "lucide-react";
import EmailVerification from "../auth/EmailVerification";
import axiosClient from "../../utils/axiosClient";
import AppShell from "../layout/AppShell";
import Button from "../ui/Button";
import Card from "../ui/Card";
import Badge from "../ui/Badge";
import Tabs from "../ui/Tabs";
import ConfirmModal from "../ui/ConfirmModal";
import { fadeUpVariant, staggerContainerVariant } from "../../lib/motion";

const getInitials = (firstName, lastName, email) => {
  const parts = [firstName, lastName].filter(Boolean);
  if (parts.length > 0) {
    return parts
      .map((p) => p.trim()[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }
  return (email || "U").trim().slice(0, 2).toUpperCase();
};

const formatDate = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const UserProfile = () => {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("overview");
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);

  const [streaks, setStreaks] = useState({ currentStreak: 0, maxStreak: 0 });
  const [badges, setBadges] = useState([]);
  const [rankInfo, setRankInfo] = useState(null);
  const [recentSubmissions, setRecentSubmissions] = useState([]);
  const [contestHistory, setContestHistory] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);

  const [updateProfileLoading, setUpdateProfileLoading] = useState(false);
  const [updateProfileError, setUpdateProfileError] = useState(null);
  const [changePasswordLoading, setChangePasswordLoading] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState(null);
  const [deleteProfileLoading, setDeleteProfileLoading] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showEmailVerification, setShowEmailVerification] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [skillInput, setSkillInput] = useState("");
  const [validationErrors, setValidationErrors] = useState({});
  const [passwordErrors, setPasswordErrors] = useState({});

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    username: "",
    bio: "",
    skills: [],
    age: "",
    linkedin: "",
    github: "",
    twitter: "",
    website: "",
    profileImage: null,
    profileImagePreview: null,
  });

  const [passwordData, setPasswordData] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const fetchUserProfile = useCallback(async () => {
    try {
      setProfileLoading(true);
      setProfileError(null);
      const res = await axiosClient.get("/user/getProfile");
      const userObj = res.data?.user || res.data;
      setProfile(userObj);
    } catch (err) {
      setProfileError(
        err?.response?.data?.message || err.message || "Failed to load profile",
      );
    } finally {
      setProfileLoading(false);
    }
  }, []);

  const fetchActivityData = useCallback(async () => {
    try {
      setActivityLoading(true);
      const [streaksRes, badgesRes, rankRes, submissionsRes, contestRes] =
        await Promise.allSettled([
          axiosClient.get("/user/streaks"),
          axiosClient.get("/user/badges"),
          axiosClient.get("/user/rank"),
          axiosClient.get("/user/submissions"),
          axiosClient.get("/contest/user/history"),
        ]);

      if (streaksRes.status === "fulfilled" && streaksRes.value?.data) {
        setStreaks({
          currentStreak: streaksRes.value.data.currentStreak || 0,
          maxStreak: streaksRes.value.data.maxStreak || 0,
        });
      }
      if (badgesRes.status === "fulfilled") {
        setBadges(
          Array.isArray(badgesRes.value?.data?.badges)
            ? badgesRes.value.data.badges
            : [],
        );
      }
      if (rankRes.status === "fulfilled" && rankRes.value?.data) {
        setRankInfo(rankRes.value.data);
      }
      if (submissionsRes.status === "fulfilled") {
        const subs = Array.isArray(submissionsRes.value?.data?.submissions)
          ? submissionsRes.value.data.submissions
          : [];
        setRecentSubmissions(subs.slice(0, 8));
      }
      if (contestRes.status === "fulfilled") {
        const history = Array.isArray(contestRes.value?.data?.contestHistory)
          ? contestRes.value.data.contestHistory
          : [];
        setContestHistory(history);
      }
    } finally {
      setActivityLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUserProfile();
    fetchActivityData();
  }, [fetchUserProfile, fetchActivityData]);

  useEffect(() => {
    if (profile?.emailVerified) {
      setShowEmailVerification(false);
    }
  }, [profile]);

  useEffect(() => {
    if (profile) {
      setFormData({
        firstName: profile.firstName || "",
        lastName: profile.lastName || "",
        username: profile.username || "",
        bio: profile.bio || "",
        skills: Array.isArray(profile.skills) ? profile.skills : [],
        age: profile.age || "",
        linkedin: profile.socialLinks?.linkedin || "",
        github: profile.socialLinks?.github || "",
        twitter: profile.socialLinks?.twitter || "",
        website: profile.socialLinks?.website || "",
        profileImage: null,
        profileImagePreview: profile.profileImage || null,
      });
    }
  }, [profile]);

  const handleImageFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Profile image must be under 5MB.");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData((prev) => ({
        ...prev,
        profileImage: file,
        profileImagePreview: reader.result,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleAddSkill = () => {
    const clean = skillInput.trim();
    if (!clean) return;
    if (formData.skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSkillInput("");
      return;
    }
    if (formData.skills.length >= 20) {
      toast.error("You can add up to 20 skills.");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      skills: [...prev.skills, clean],
    }));
    setSkillInput("");
  };

  const handleRemoveSkill = (skillToRemove) => {
    setFormData((prev) => ({
      ...prev,
      skills: prev.skills.filter((s) => s !== skillToRemove),
    }));
  };

  const validateProfileForm = () => {
    const errs = {};
    if (!formData.firstName.trim() || formData.firstName.trim().length < 3) {
      errs.firstName = "First name must be at least 3 characters.";
    }
    if (formData.lastName.trim() && formData.lastName.trim().length < 3) {
      errs.lastName = "Last name must be at least 3 characters if provided.";
    }
    if (formData.age !== "" && (Number(formData.age) < 6 || Number(formData.age) > 80)) {
      errs.age = "Age must be between 6 and 80.";
    }
    setValidationErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!validateProfileForm()) return;

    try {
      setUpdateProfileLoading(true);
      setUpdateProfileError(null);

      const payload = new FormData();
      payload.append("firstName", formData.firstName.trim());
      payload.append("lastName", formData.lastName.trim());
      payload.append("username", formData.username.trim());
      payload.append("bio", formData.bio.trim());
      payload.append("skills", JSON.stringify(formData.skills));
      if (formData.age !== "") {
        payload.append("age", String(formData.age));
      }
      payload.append(
        "socialLinks",
        JSON.stringify({
          linkedin: formData.linkedin.trim(),
          github: formData.github.trim(),
          twitter: formData.twitter.trim(),
          website: formData.website.trim(),
        }),
      );
      if (formData.profileImage) {
        payload.append("profileImage", formData.profileImage);
      }

      const res = await axiosClient.put("/user/updateProfile", payload, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const updatedUser = res.data?.user;
      if (updatedUser) {
        setProfile((prev) => ({ ...prev, ...updatedUser }));
      }
      toast.success("Profile updated successfully");
      setActiveTab("overview");
    } catch (err) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        "Failed to update profile";
      setUpdateProfileError(msg);
      toast.error(msg);
    } finally {
      setUpdateProfileLoading(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!passwordData.oldPassword) errs.oldPassword = "Current password is required.";
    if (!passwordData.newPassword || passwordData.newPassword.length < 8) {
      errs.newPassword = "New password must be at least 8 characters.";
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      errs.confirmPassword = "Passwords do not match.";
    }
    setPasswordErrors(errs);
    if (Object.keys(errs).length > 0) return;

    try {
      setChangePasswordLoading(true);
      setChangePasswordError(null);
      await axiosClient.post("/user/changePassword", {
        oldPassword: passwordData.oldPassword,
        newPassword: passwordData.newPassword,
      });
      toast.success("Password updated successfully");
      setPasswordData({ oldPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        "Failed to update password";
      setChangePasswordError(msg);
      toast.error(msg);
    } finally {
      setChangePasswordLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      setDeleteProfileLoading(true);
      await axiosClient.delete("/user/deleteProfile");
      toast.success("Account deleted successfully.");
      localStorage.clear();
      window.location.href = "/";
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete account.");
    } finally {
      setDeleteProfileLoading(false);
    }
  };

  const fullName = useMemo(() => {
    if (!profile) return "Developer";
    return [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() || "Developer";
  }, [profile]);

  const displayHandle = useMemo(() => {
    if (profile?.username) return `@${profile.username.replace(/^@/, "")}`;
    if (profile?.emailId) return `@${profile.emailId.split("@")[0]}`;
    return "@developer";
  }, [profile]);

  const problemStats = profile?.problemStats || {
    total: 0,
    easy: 0,
    medium: 0,
    hard: 0,
  };

  const socialItems = useMemo(() => {
    const links = profile?.socialLinks || {};
    return [
      { key: "github", label: "GitHub", url: links.github, icon: Github },
      { key: "linkedin", label: "LinkedIn", url: links.linkedin, icon: Linkedin },
      { key: "twitter", label: "Twitter / X", url: links.twitter, icon: Twitter },
      { key: "website", label: "Website", url: links.website, icon: Globe },
    ].filter((item) => Boolean(item.url && item.url.trim()));
  }, [profile]);

  const tabs = [
    { id: "overview", label: "Overview", icon: UserIcon },
    { id: "edit", label: "Edit Profile", icon: Pencil },
    { id: "security", label: "Account & Security", icon: KeyRound },
  ];

  if (profileLoading) {
    return (
      <AppShell
        eyebrow="Developer Profile"
        title="Profile"
        subtitle="Developer overview, coding activity, and account settings"
        maxWidthClass="max-w-6xl"
      >
        <div className="space-y-4">
          <div className="h-44 rounded-[20px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 rounded-[16px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-subtle)] animate-pulse"
              />
            ))}
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      eyebrow="Developer Profile"
      title="Profile"
      subtitle="Your coding identity, DSA achievements, recent activity, and account settings"
      maxWidthClass="max-w-6xl"
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/dsa-progress")}
          >
            <BarChart3 className="w-3.5 h-3.5 mr-1.5" />
            DSA Progress
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/settings")}
          >
            <Settings className="w-3.5 h-3.5 mr-1.5" />
            Settings
          </Button>
        </div>
      }
    >
      <motion.div
        variants={staggerContainerVariant}
        initial="hidden"
        animate="visible"
        className="space-y-6"
      >
        {profileError && (
          <div
            role="alert"
            className="rounded-[15px] border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 flex items-center justify-between gap-4"
          >
            <p className="text-xs text-[var(--cx-status-error)]">{profileError}</p>
            <Button variant="outline" size="sm" onClick={fetchUserProfile}>
              Retry
            </Button>
          </div>
        )}

        {/* Developer Profile Header */}
        <motion.div variants={fadeUpVariant}>
          <Card className="relative overflow-hidden">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-24 opacity-60"
              style={{
                background:
                  "linear-gradient(120deg, var(--cx-accent-sky-soft, rgba(188,230,250,0.18)), var(--cx-accent-lime-soft, rgba(212,243,90,0.14)), transparent)",
              }}
            />
            <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] flex items-center justify-center shrink-0 shadow-sm">
                  {formData.profileImagePreview ? (
                    <img
                      src={formData.profileImagePreview}
                      alt={fullName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-bold text-[var(--cx-text-primary)]">
                      {getInitials(profile?.firstName, profile?.lastName, profile?.emailId)}
                    </span>
                  )}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-semibold tracking-tight text-[var(--cx-text-primary)] truncate">
                      {fullName}
                    </h2>
                    <span className="text-xs font-mono text-[var(--cx-text-secondary)]">
                      {displayHandle}
                    </span>
                    {profile?.isPremium && (
                      <Badge variant="lime" size="sm">
                        <Sparkles className="w-3 h-3 mr-1" />
                        Pro
                      </Badge>
                    )}
                    {profile?.role === "admin" && (
                      <Badge variant="sky" size="sm">
                        Admin
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs text-[var(--cx-text-secondary)] max-w-2xl">
                    {profile?.bio?.trim()
                      ? profile.bio
                      : "No bio added yet. Share your focus areas, stack, or learning goals in Edit Profile."}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[var(--cx-text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Joined {formatDate(profile?.createdAt)}
                    </span>
                    {profile?.emailVerified ? (
                      <span className="inline-flex items-center gap-1 text-[var(--cx-status-success)] font-medium">
                        <MailCheck className="w-3.5 h-3.5" />
                        Verified Email
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab("security");
                          setShowEmailVerification(true);
                        }}
                        className="inline-flex items-center gap-1 text-[var(--cx-status-warning)] hover:underline cursor-pointer"
                      >
                        <MailWarning className="w-3.5 h-3.5" />
                        Verify Email
                      </button>
                    )}
                    {socialItems.map(({ key, label, url, icon: Icon }) => (
                      <a
                        key={key}
                        href={url.startsWith("http") ? url : `https://${url}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] transition-colors"
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-start md:self-center">
                <Button
                  variant={activeTab === "edit" ? "primary" : "outline"}
                  size="sm"
                  onClick={() => setActiveTab(activeTab === "edit" ? "overview" : "edit")}
                >
                  <Pencil className="w-3.5 h-3.5 mr-1.5" />
                  {activeTab === "edit" ? "View Overview" : "Edit Profile"}
                </Button>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Navigation Tabs */}
        <Tabs items={tabs} activeId={activeTab} onChange={setActiveTab} />

        {/* OVERVIEW TAB */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Coding & Learning Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Problems Solved
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-[var(--cx-status-success)]" />
                </div>
                <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
                  {problemStats.total}
                </div>
                <p className="text-[11px] text-[var(--cx-text-muted)] mt-1">
                  Easy {problemStats.easy} · Medium {problemStats.medium} · Hard {problemStats.hard}
                </p>
              </Card>

              <Card>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Learning Streak
                  </span>
                  <Flame className="w-4 h-4 text-[var(--cx-accent-coral)]" />
                </div>
                <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
                  {streaks.currentStreak} day{streaks.currentStreak === 1 ? "" : "s"}
                </div>
                <p className="text-[11px] text-[var(--cx-text-muted)] mt-1">
                  Best streak: {streaks.maxStreak} day{streaks.maxStreak === 1 ? "" : "s"}
                </p>
              </Card>

              <Card>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Platform Rank
                  </span>
                  <Trophy className="w-4 h-4 text-[var(--cx-accent-amber)]" />
                </div>
                <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
                  {rankInfo?.rank ? `#${rankInfo.rank}` : "—"}
                </div>
                <p className="text-[11px] text-[var(--cx-text-muted)] mt-1">
                  {rankInfo?.totalUsers
                    ? `Out of ${rankInfo.totalUsers} learners`
                    : "Solve problems to earn rank"}
                </p>
              </Card>

              <Card>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--cx-text-secondary)]">
                    Contests & Badges
                  </span>
                  <Award className="w-4 h-4 text-[var(--cx-accent-sky)]" />
                </div>
                <div className="text-2xl font-bold text-[var(--cx-text-primary)]">
                  {badges.length}
                </div>
                <p className="text-[11px] text-[var(--cx-text-muted)] mt-1">
                  {contestHistory.length} contest{contestHistory.length === 1 ? "" : "s"} joined
                </p>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Skills & Achievements */}
              <div className="lg:col-span-5 space-y-6">
                <Card>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2">
                      <Code2 className="w-4 h-4" />
                      Skills & Tech Stack
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("edit")}
                      className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                  {Array.isArray(profile?.skills) && profile.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {profile.skills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-[var(--cx-text-primary)]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--cx-text-secondary)]">
                      No skills listed yet. Add languages, frameworks, or CS topics in Edit Profile.
                    </p>
                  )}
                </Card>

                <Card>
                  <h3 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2 mb-4">
                    <Award className="w-4 h-4" />
                    DSA & Platform Achievements
                  </h3>
                  {activityLoading ? (
                    <div className="h-16 rounded-xl bg-[var(--cx-bg-surface)] animate-pulse" />
                  ) : badges.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {badges.map((badge) => (
                        <Badge key={badge} variant="lime" size="md">
                          <Award className="w-3.5 h-3.5 mr-1.5" />
                          {badge}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--cx-text-secondary)]">
                      Solve your first DSA problem or maintain a 7-day streak to unlock badges.
                    </p>
                  )}
                </Card>

                <Card>
                  <h3 className="text-sm font-semibold text-[var(--cx-text-primary)] mb-3">
                    Account Details
                  </h3>
                  <dl className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[var(--cx-text-secondary)]">Email</dt>
                      <dd className="font-medium text-[var(--cx-text-primary)] truncate">
                        {profile?.emailId || "—"}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-[var(--cx-text-secondary)]">Role</dt>
                      <dd className="font-medium capitalize text-[var(--cx-text-primary)]">
                        {profile?.role || "user"}
                      </dd>
                    </div>
                    {profile?.age ? (
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-[var(--cx-text-secondary)]">Age</dt>
                        <dd className="font-medium text-[var(--cx-text-primary)]">
                          {profile.age}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </Card>
              </div>

              {/* Recent Activity & Contest History */}
              <div className="lg:col-span-7 space-y-6">
                <Card>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-[var(--cx-text-primary)]">
                      Recent Coding Activity
                    </h3>
                    <NavLink
                      to="/dsa-progress"
                      className="text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] underline underline-offset-4"
                    >
                      View DSA Progress →
                    </NavLink>
                  </div>

                  {activityLoading ? (
                    <div className="space-y-2.5">
                      {[1, 2, 3].map((i) => (
                        <div
                          key={i}
                          className="h-12 rounded-xl bg-[var(--cx-bg-surface)] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : recentSubmissions.length === 0 ? (
                    <div className="rounded-xl border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-5 text-center space-y-2">
                      <p className="text-xs text-[var(--cx-text-secondary)]">
                        No submissions recorded yet.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate("/dsa-progress")}
                      >
                        Explore DSA Problems
                      </Button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--cx-border-subtle)]">
                      {recentSubmissions.map((sub) => {
                        const accepted = sub.status === "Accepted";
                        const targetProblemId = sub.problemId?._id || sub.problemId;
                        return (
                          <div
                            key={sub._id}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              {targetProblemId ? (
                                <NavLink
                                  to={`/problem/${targetProblemId}`}
                                  className="text-xs font-semibold text-[var(--cx-text-primary)] hover:underline truncate block"
                                >
                                  {sub.title || "Problem Submission"}
                                </NavLink>
                              ) : (
                                <span className="text-xs font-semibold text-[var(--cx-text-primary)] truncate block">
                                  {sub.title || "Problem Submission"}
                                </span>
                              )}
                              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-[var(--cx-text-secondary)]">
                                <span className="capitalize">{sub.difficulty || "—"}</span>
                                {sub.language && <span>· {sub.language}</span>}
                                <span>· {formatDate(sub.createdAt)}</span>
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium shrink-0 ${
                                accepted
                                  ? "bg-[#22C55E]/15 text-[var(--cx-status-success)]"
                                  : "bg-[#EF4444]/15 text-[var(--cx-status-error)]"
                              }`}
                            >
                              {sub.status}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                <Card>
                  <h3 className="text-sm font-semibold text-[var(--cx-text-primary)] mb-4">
                    Contest History
                  </h3>
                  {contestHistory.length === 0 ? (
                    <p className="text-xs text-[var(--cx-text-secondary)]">
                      No contest participation recorded yet. Join a contest in Arena to build your competitive history.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--cx-border-subtle)]">
                      {contestHistory.slice(0, 5).map((entry, idx) => (
                        <div
                          key={entry._id || idx}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--cx-text-primary)] truncate">
                              {entry.contestId?.title || `Contest #${idx + 1}`}
                            </p>
                            <p className="text-[11px] text-[var(--cx-text-secondary)]">
                              Solved: {entry.problemsSolved ?? 0} · Score: {entry.score ?? 0}
                            </p>
                          </div>
                          {entry.rank ? (
                            <Badge variant="amber" size="sm">
                              Rank #{entry.rank}
                            </Badge>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          </div>
        )}

        {/* EDIT PROFILE TAB */}
        {activeTab === "edit" && (
          <Card>
            <form onSubmit={handleSaveProfile} className="space-y-6">
              {updateProfileError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-4 py-3 text-xs text-[var(--cx-status-error)]"
                >
                  {updateProfileError}
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Avatar Upload */}
                <div className="lg:col-span-4 space-y-3">
                  <label className="block text-xs font-semibold text-[var(--cx-text-primary)]">
                    Profile Photo
                  </label>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleImageFile(e.dataTransfer.files?.[0]);
                    }}
                    className={`rounded-2xl border border-dashed p-5 text-center transition-colors ${
                      dragActive
                        ? "border-[var(--cx-accent-lime)] bg-[var(--cx-bg-elevated)]"
                        : "border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)]"
                    }`}
                  >
                    <div className="w-20 h-20 rounded-2xl mx-auto mb-3 overflow-hidden bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] flex items-center justify-center">
                      {formData.profileImagePreview ? (
                        <img
                          src={formData.profileImagePreview}
                          alt="Preview"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-lg font-bold text-[var(--cx-text-primary)]">
                          {getInitials(
                            formData.firstName,
                            formData.lastName,
                            profile?.emailId,
                          )}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--cx-text-secondary)] mb-3">
                      Drag and drop an image here, or browse from your device.
                    </p>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] hover:border-[var(--cx-border-strong)] text-xs font-medium text-[var(--cx-text-primary)] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Photo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageFile(e.target.files?.[0])}
                      />
                    </label>
                  </div>
                </div>

                {/* Form Fields */}
                <div className="lg:col-span-8 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="profile-first-name"
                        className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
                      >
                        First Name
                      </label>
                      <input
                        id="profile-first-name"
                        type="text"
                        value={formData.firstName}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, firstName: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                        required
                      />
                      {validationErrors.firstName && (
                        <p className="text-[11px] text-[var(--cx-status-error)] mt-1">
                          {validationErrors.firstName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="profile-last-name"
                        className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
                      >
                        Last Name
                      </label>
                      <input
                        id="profile-last-name"
                        type="text"
                        value={formData.lastName}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, lastName: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                      />
                      {validationErrors.lastName && (
                        <p className="text-[11px] text-[var(--cx-status-error)] mt-1">
                          {validationErrors.lastName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="profile-username"
                        className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
                      >
                        Username / Handle
                      </label>
                      <input
                        id="profile-username"
                        type="text"
                        value={formData.username}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, username: e.target.value }))
                        }
                        placeholder="e.g. sam_dev"
                        maxLength={40}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="profile-age"
                        className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
                      >
                        Age (Optional)
                      </label>
                      <input
                        id="profile-age"
                        type="number"
                        min={6}
                        max={80}
                        value={formData.age}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, age: e.target.value }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                      />
                      {validationErrors.age && (
                        <p className="text-[11px] text-[var(--cx-status-error)] mt-1">
                          {validationErrors.age}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="profile-bio"
                      className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
                    >
                      Developer Bio
                    </label>
                    <textarea
                      id="profile-bio"
                      rows={3}
                      maxLength={300}
                      value={formData.bio}
                      onChange={(e) =>
                        setFormData((p) => ({ ...p, bio: e.target.value }))
                      }
                      placeholder="Full-stack engineer practicing DSA and distributed systems..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)] resize-none"
                    />
                  </div>

                  {/* Skills */}
                  <div>
                    <label
                      htmlFor="profile-skill-input"
                      className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
                    >
                      Skills & Technologies
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="profile-skill-input"
                        type="text"
                        value={skillInput}
                        onChange={(e) => setSkillInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddSkill();
                          }
                        }}
                        placeholder="Add skill (e.g. TypeScript, C++, Graphs)"
                        className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddSkill}
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        Add
                      </Button>
                    </div>
                    {formData.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        {formData.skills.map((skill) => (
                          <span
                            key={skill}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)]"
                          >
                            {skill}
                            <button
                              type="button"
                              onClick={() => handleRemoveSkill(skill)}
                              aria-label={`Remove ${skill}`}
                              className="p-0.5 rounded-full hover:bg-[var(--cx-bg-elevated)] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Social Links */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--cx-border-subtle)]">
                    <div>
                      <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                        GitHub URL
                      </label>
                      <input
                        type="text"
                        value={formData.github}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, github: e.target.value }))
                        }
                        placeholder="https://github.com/username"
                        className="w-full px-3.5 py-2 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                        LinkedIn URL
                      </label>
                      <input
                        type="text"
                        value={formData.linkedin}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, linkedin: e.target.value }))
                        }
                        placeholder="https://linkedin.com/in/username"
                        className="w-full px-3.5 py-2 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                        Twitter / X URL
                      </label>
                      <input
                        type="text"
                        value={formData.twitter}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, twitter: e.target.value }))
                        }
                        placeholder="https://x.com/username"
                        className="w-full px-3.5 py-2 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                        Website / Portfolio
                      </label>
                      <input
                        type="text"
                        value={formData.website}
                        onChange={(e) =>
                          setFormData((p) => ({ ...p, website: e.target.value }))
                        }
                        placeholder="https://yourportfolio.dev"
                        className="w-full px-3.5 py-2 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--cx-border-subtle)]">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveTab("overview")}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={updateProfileLoading}
                >
                  {updateProfileLoading ? "Saving..." : "Save Profile"}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* ACCOUNT & SECURITY TAB */}
        {activeTab === "security" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <h3 className="text-sm font-semibold text-[var(--cx-text-primary)] flex items-center gap-2 mb-4">
                <KeyRound className="w-4 h-4" />
                Change Password
              </h3>
              <form onSubmit={handleChangePassword} className="space-y-4">
                {changePasswordError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs text-[var(--cx-status-error)]"
                  >
                    {changePasswordError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                    Current Password
                  </label>
                  <input
                    type="password"
                    value={passwordData.oldPassword}
                    onChange={(e) =>
                      setPasswordData((p) => ({ ...p, oldPassword: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                  />
                  {passwordErrors.oldPassword && (
                    <p className="text-[11px] text-[var(--cx-status-error)] mt-1">
                      {passwordErrors.oldPassword}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={passwordData.newPassword}
                    onChange={(e) =>
                      setPasswordData((p) => ({ ...p, newPassword: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                  />
                  {passwordErrors.newPassword && (
                    <p className="text-[11px] text-[var(--cx-status-error)] mt-1">
                      {passwordErrors.newPassword}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--cx-text-secondary)] mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    value={passwordData.confirmPassword}
                    onChange={(e) =>
                      setPasswordData((p) => ({
                        ...p,
                        confirmPassword: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)]"
                  />
                  {passwordErrors.confirmPassword && (
                    <p className="text-[11px] text-[var(--cx-status-error)] mt-1">
                      {passwordErrors.confirmPassword}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={changePasswordLoading}
                >
                  {changePasswordLoading ? "Updating..." : "Update Password"}
                </Button>
              </form>
            </Card>

            <div className="space-y-6">
              <Card>
                <h3 className="text-sm font-semibold text-[var(--cx-text-primary)] mb-2">
                  Email Verification
                </h3>
                <p className="text-xs text-[var(--cx-text-secondary)] mb-4">
                  {profile?.emailVerified
                    ? "Your email address is verified."
                    : "Verify your email address to secure your account and receive notifications."}
                </p>
                {!profile?.emailVerified && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowEmailVerification((v) => !v)}
                  >
                    {showEmailVerification ? "Hide Verification" : "Verify Email Now"}
                  </Button>
                )}
                {showEmailVerification && !profile?.emailVerified && (
                  <div className="mt-4">
                    <EmailVerification
                      email={profile?.emailId || ""}
                      onVerified={() => {
                        fetchUserProfile();
                        setShowEmailVerification(false);
                      }}
                    />
                  </div>
                )}
              </Card>

              <Card className="border-[#EF4444]/30">
                <h3 className="text-sm font-semibold text-[var(--cx-status-error)] flex items-center gap-2 mb-2">
                  <ShieldAlert className="w-4 h-4" />
                  Danger Zone
                </h3>
                <p className="text-xs text-[var(--cx-text-secondary)] mb-4">
                  Permanently delete your CodeX account and associated submissions. This action cannot be undone.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDeleteModal(true)}
                  className="border-[#EF4444]/40 text-[var(--cx-status-error)] hover:bg-[#EF4444]/10"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                  Delete Account
                </Button>
              </Card>
            </div>
          </div>
        )}
      </motion.div>

      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => !deleteProfileLoading && setShowDeleteModal(false)}
        onConfirm={handleDeleteAccount}
        title="Delete Account"
        message="Are you sure you want to permanently delete your account? All submissions and profile data will be removed."
        confirmText={deleteProfileLoading ? "Deleting..." : "Delete Account"}
        variant="danger"
      />
    </AppShell>
  );
};

export default UserProfile;
