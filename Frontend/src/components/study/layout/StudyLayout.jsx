import { useEffect, useMemo, useState } from "react";
import api from "../../../api/config";
import { getAcademyToken } from "../../../api/authTokens";
import StudySidebar from "./StudySidebar";
import StudyTopbar from "./StudyTopbar";
import NoteSpaceDrawer from "./NoteSpaceDrawer";
import { useAppSelector } from "../../../store/hooks";

const getInitials = (name = "L") =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "L";

const StudyLayout = ({
  children,
  hideSidebar = false,
  noteSpaceOpen: externalNoteOpen,
  onNoteSpaceOpenChange,
}) => {
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [internalNoteOpen, setInternalNoteOpen] = useState(false);
  const [potdProblem, setPotdProblem] = useState(null);
  const [academyProfile, setAcademyProfile] = useState(null);

  const authUser = useAppSelector((state) => state.auth.user);
  const noteOpen =
    externalNoteOpen !== undefined ? externalNoteOpen : internalNoteOpen;
  const setNoteOpen = onNoteSpaceOpenChange || setInternalNoteOpen;

  useEffect(() => {
    let cancelled = false;
    api
      .get("/arena/daily")
      .then((res) => {
        if (!cancelled) setPotdProblem(res.data?.problem || null);
      })
      .catch(() => {});

    if (getAcademyToken()) {
      api
        .get("/user/profile")
        .then((res) => {
          if (!cancelled) setAcademyProfile(res.data?.user || res.data || null);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, []);

  const userProfile = useMemo(() => {
    let storedAcademy = null;
    try {
      storedAcademy = JSON.parse(localStorage.getItem("academy_user") || "null");
    } catch {
      storedAcademy = null;
    }
    const source = academyProfile || storedAcademy || authUser || {};
    const name =
      [source.firstName, source.lastName].filter(Boolean).join(" ").trim() ||
      source.username ||
      source.name ||
      "Learner";
    const isPremiumActive =
      Boolean(source.isPremium) &&
      (!source.premiumExpiry ||
        new Date(source.premiumExpiry).getTime() > Date.now());
    return {
      name,
      initials: getInitials(name),
      tier: isPremiumActive ? "Plus" : "Free",
      isPremium: isPremiumActive,
      streak: source.streak || 0,
    };
  }, [academyProfile, authUser]);

  return (
    <div className="min-h-screen bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] flex transition-colors duration-200">
      {!hideSidebar && (
        <StudySidebar
          collapsed={collapsed}
          onHoverExpand={() => setCollapsed(false)}
          onHoverCollapse={() => setCollapsed(true)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          onOpenNoteSpace={() => setNoteOpen(true)}
          userProfile={userProfile}
        />
      )}

      {/* Allow sidebar drawer even when hideSidebar=true (e.g. Coding Workspace) */}
      {hideSidebar && mobileOpen && (
        <StudySidebar
          collapsed={false}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
          onOpenNoteSpace={() => setNoteOpen(true)}
          userProfile={userProfile}
        />
      )}

      <div
        className={`flex-1 flex flex-col min-w-0 ${
          hideSidebar ? "" : collapsed ? "lg:ml-20" : "lg:ml-64"
        } transition-[margin] duration-300`}
      >
        <StudyTopbar
          showBrand={hideSidebar}
          onOpenMobileMenu={() => setMobileOpen(true)}
          potdProblem={potdProblem}
          streak={userProfile.streak}
          isPremium={userProfile.isPremium}
        />
        <div className="flex-1 min-w-0">{children}</div>
      </div>

      <NoteSpaceDrawer open={noteOpen} onClose={() => setNoteOpen(false)} />
    </div>
  );
};

export default StudyLayout;
