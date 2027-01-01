import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ConnectionPill from "../../features/communication/components/ConnectionPill";
import AppShell from "../layout/AppShell";
import Button from "../ui/Button";
import Card from "../ui/Card";
import ActiveMember from "../user/ActiveMember";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import {
  clearProjectData,
  fetchDashboardData,
  fetchProject,
  setCurrentProject,
} from "../../store/slices/projectSlice";
import ChatSection from "./ChatSection";

const Meeting = () => {
  const navigate = useNavigate();
  const { projectId: projectIdParam } = useParams();
  const dispatch = useAppDispatch();
  const {
    projects,
    currentProject,
    isLoading,
    lastDashboardFetchAt,
    lastDashboardErrorAt,
  } = useAppSelector((state) => state.projects);
  const socketConnected = useAppSelector((state) => state.socket.connected);

  useEffect(() => {
    if (projects.length > 0 || isLoading) return;
    const now = Date.now();
    if (lastDashboardFetchAt && now - lastDashboardFetchAt < 15000) return;
    if (lastDashboardErrorAt && now - lastDashboardErrorAt < 15000) return;
    dispatch(fetchDashboardData());
  }, [
    projects.length,
    isLoading,
    lastDashboardFetchAt,
    lastDashboardErrorAt,
    dispatch,
  ]);

  useEffect(() => {
    if (!projectIdParam) return;
    if (currentProject?._id === projectIdParam) return;

    dispatch(fetchProject(projectIdParam))
      .unwrap()
      .then((project) => {
        dispatch(setCurrentProject(project));
      })
      .catch(() => {
        navigate("/dashboard");
      });
  }, [projectIdParam, currentProject?._id, dispatch, navigate]);

  useEffect(() => {
    if (projectIdParam) return;
    const fallbackProject = currentProject || projects[0];
    if (!fallbackProject?._id) return;
    dispatch(setCurrentProject(fallbackProject));
    navigate(`/meeting/${fallbackProject._id}`, { replace: true });
  }, [projectIdParam, currentProject, projects, dispatch, navigate]);

  const [mobilePanel, setMobilePanel] = useState("chat");
  const activeProjectId = currentProject?._id;
  const activeProjectName = useMemo(() => {
    if (currentProject?.name) return currentProject.name;
    return "Project Chat";
  }, [currentProject]);

  useEffect(() => {
    if (!socketConnected || !activeProjectId) return;
    dispatch({
      type: "socket/joinProject",
      payload: { projectId: activeProjectId },
    });

    return () => {
      dispatch({
        type: "socket/leaveProject",
        payload: { projectId: activeProjectId },
      });
    };
  }, [socketConnected, activeProjectId, dispatch]);

  useEffect(() => {
    return () => {
      if (activeProjectId) {
        dispatch(clearProjectData({ projectId: activeProjectId }));
      }
    };
  }, [activeProjectId, dispatch]);

  if (isLoading && !activeProjectId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)]">
        <div className="flex flex-col items-center space-y-4">
          <div className="w-10 h-10 border-3 border-[var(--cx-border-default)] border-t-[var(--cx-text-primary)] rounded-full animate-spin" />
          <p className="text-sm text-[var(--cx-text-secondary)]">
            Loading meeting...
          </p>
        </div>
      </div>
    );
  }

  if (!activeProjectId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] px-4">
        <Card className="max-w-md w-full text-center p-8 space-y-3">
          <span className="font-script text-2xl text-[var(--cx-text-secondary)] block">
            Meeting Room
          </span>
          <h2 className="text-2xl font-medium tracking-tight">No projects available</h2>
          <p className="text-sm text-[var(--cx-text-secondary)]">
            Create a project first to start a meeting chat and call.
          </p>
          <div className="pt-3 flex items-center justify-center gap-2.5">
            <Button variant="outline" size="sm" onClick={() => navigate("/dashboard")}>
              Dashboard
            </Button>
            <Button size="sm" onClick={() => navigate("/create-project")}>
              Create Project
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <AppShell
      eyebrow="Meeting Room"
      title={activeProjectName}
      subtitle="Collaborate in real time with project chat and team presence."
      maxWidthClass="max-w-7xl"
      actions={
        <div className="flex items-center gap-2">
          <ConnectionPill status={socketConnected ? "connected" : "disconnected"} />
          <Button variant="secondary" size="sm" onClick={() => navigate("/dashboard")}>
            Back to Dashboard
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 h-[calc(100dvh-210px)] min-h-[460px]">
        <div className="flex lg:hidden items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMobilePanel("chat")}
            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              mobilePanel === "chat"
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                : "text-[var(--cx-text-secondary)] border border-[var(--cx-border-subtle)]"
            }`}
          >
            Project Chat
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel("presence")}
            className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${
              mobilePanel === "presence"
                ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                : "text-[var(--cx-text-secondary)] border border-[var(--cx-border-subtle)]"
            }`}
          >
            Team Presence
          </button>
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 flex-1 min-h-0 overflow-hidden"
        >
          <div
            className={`h-full min-h-0 rounded-[16px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas)] overflow-hidden ${
              mobilePanel === "chat" ? "block" : "hidden lg:block"
            }`}
          >
            <ChatSection projectId={activeProjectId} />
          </div>
          <div
            className={`min-h-0 overflow-hidden rounded-[16px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] ${
              mobilePanel === "presence" ? "block" : "hidden lg:block"
            }`}
          >
            <ActiveMember
              title="Team Presence"
              className="h-full min-h-0 p-5"
            />
          </div>
        </motion.div>
      </div>
    </AppShell>
  );
};

export default Meeting;
