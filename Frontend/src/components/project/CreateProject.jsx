import { useState } from "react";
import { ArrowLeft, Cpu, Globe, Terminal, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import AppShell from "../layout/AppShell";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { Input } from "../ui/input";
import { notify } from "../../lib/notify";
import { useAppDispatch, useAppSelector } from "../../store/hooks";
import { createProject } from "../../store/slices/projectSlice";
import logger from "../../utils/logger";

const FRAMEWORKS = [
  { id: "react", label: "React", icon: Globe },
  { id: "next", label: "Next.js", icon: Zap },
  { id: "node", label: "Node.js", icon: Cpu },
  { id: "python", label: "Python", icon: Terminal },
];

const CreateProject = () => {
  const [formData, setFormData] = useState({
    projectName: "",
    description: "",
    framework: "",
  });

  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { isLoading } = useAppSelector((state) => state.projects);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.projectName.trim()) {
      notify("Project name is required");
      return;
    }

    logger.debug("Project", "Creating project");
    const result = await dispatch(
      createProject({ projectName: formData.projectName }),
    );
    if (createProject.fulfilled.match(result)) {
      logger.info("Project", "Project created", {
        projectId: result.payload?._id || result.payload?.id,
      });
      notify("System Initialized: Project Created");
      navigate("/");
    } else {
      logger.warn("Project", "Project creation failed");
      notify("Failed to create project");
    }
  };

  return (
    <AppShell
      eyebrow="New Workspace"
      title="Create Project"
      subtitle="Initialize a persistent workspace for collaborative coding and AI reviews."
      maxWidthClass="max-w-3xl"
      actions={
        <Button variant="outline" size="sm" onClick={() => navigate("/dashboard")}>
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
          Back to Dashboard
        </Button>
      }
    >
      <Card>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-1.5">
            <label
              htmlFor="project-name"
              className="block text-xs font-medium text-[var(--cx-text-secondary)]"
            >
              Project Name *
            </label>
            <Input
              id="project-name"
              type="text"
              value={formData.projectName}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, projectName: e.target.value }))
              }
              placeholder="e.g. distributed-cache-engine"
              required
              disabled={isLoading}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="project-description"
              className="block text-xs font-medium text-[var(--cx-text-secondary)]"
            >
              Description (Optional)
            </label>
            <textarea
              id="project-description"
              rows={3}
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, description: e.target.value }))
              }
              placeholder="Short summary of what your team is building..."
              disabled={isLoading}
              className="w-full rounded-[12px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] px-4 py-2.5 text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-strong)]"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--cx-text-secondary)]">
              Stack Preset (Optional)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {FRAMEWORKS.map((fw) => {
                const Icon = fw.icon;
                const active = formData.framework === fw.id;
                return (
                  <button
                    key={fw.id}
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({ ...prev, framework: fw.id }))
                    }
                    className={`p-3 rounded-[12px] border text-left flex items-center gap-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] border-transparent"
                        : "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] border-[var(--cx-border-subtle)] hover:border-[var(--cx-border-default)]"
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span>{fw.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => navigate("/dashboard")}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              {isLoading ? "Creating..." : "Create Project"}
            </Button>
          </div>
        </form>
      </Card>
    </AppShell>
  );
};

export default CreateProject;
