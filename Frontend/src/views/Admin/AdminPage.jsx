import { useEffect, useState } from "react";
import {
  BarChart3,
  Edit,
  Eye,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Video,
  Zap,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import AppShell from "../../components/layout/AppShell";
import Badge from "../../components/ui/Badge";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import axiosClient from "../../utils/axiosClient";

function AdminPage() {
  const navigate = useNavigate();
  const [userCount, setUserCount] = useState(0);

  const adminOptions = [
    {
      id: "create",
      title: "Create Problem",
      description: "Add new coding challenges to expand your problem set",
      icon: Plus,
      tone: "var(--cx-accent-lime)",
      route: "/admin/create",
    },
    {
      id: "update",
      title: "Update Problem",
      description: "Modify existing problems and enhance their quality",
      icon: Edit,
      tone: "var(--cx-accent-amber)",
      route: "/admin/update",
    },
    {
      id: "delete",
      title: "Delete Problem",
      description: "Remove outdated or duplicate problems safely",
      icon: Trash2,
      tone: "var(--cx-accent-coral)",
      route: "/admin/delete",
    },
    {
      id: "video",
      title: "Video Content",
      description: "Manage video tutorials and solution explanations",
      icon: Video,
      tone: "var(--cx-accent-sky)",
      route: "/admin/video",
    },
    {
      id: "users",
      title: "User Management",
      description: "Monitor user activity and manage accounts",
      icon: Users,
      tone: "var(--cx-accent-sage)",
      route: "/admin/users",
    },
    {
      id: "analytics",
      title: "Analytics",
      description: "View platform statistics and performance metrics",
      icon: BarChart3,
      tone: "var(--cx-accent-sky-soft)",
      route: "/admin/analytics",
    },
    {
      id: "contests",
      title: "Contest Management",
      description: "Creating and updating contests",
      icon: BarChart3,
      tone: "var(--cx-accent-lime-soft)",
      route: "/admin/contest",
    },
  ];

  useEffect(() => {
    const userCounting = async () => {
      try {
        const response = await axiosClient.get("/user/activeuser");
        setUserCount(response.data.count);
      } catch {
        /* ignore transient count failure */
      }
    };

    userCounting();
  }, []);

  const quickActions = [
    { label: "System Status", icon: Zap, value: "Healthy" },
    { label: "Active Users", icon: Eye, value: userCount },
    { label: "Platform", icon: RefreshCw, value: "CodeX OS" },
  ];

  return (
    <AppShell
      eyebrow="Administration"
      title="Admin Dashboard"
      subtitle="Manage problems, contests, video tutorials, and platform users."
      actions={
        <Button variant="outline" size="sm" onClick={() => navigate("/dashboard")}>
          Back to Workspace
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Quick Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Card key={action.label} className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[var(--cx-text-secondary)] font-medium">
                    {action.label}
                  </p>
                  <p className="text-2xl font-semibold tracking-tight mt-1">
                    {action.value}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[var(--cx-bg-muted)] flex items-center justify-center text-[var(--cx-text-primary)]">
                  <Icon className="w-4 h-4" />
                </div>
              </Card>
            );
          })}
        </div>

        {/* Admin Options Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {adminOptions.map((option) => {
            const IconComponent = option.icon;
            return (
              <div
                key={option.id}
                onClick={() => navigate(option.route)}
                className="rounded-[16px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] overflow-hidden shadow-[var(--cx-shadow-card)] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between"
              >
                <div
                  className="px-5 py-4 flex items-center justify-between text-black"
                  style={{ backgroundColor: option.tone }}
                >
                  <div className="w-9 h-9 rounded-full bg-white/90 flex items-center justify-center">
                    <IconComponent className="w-4 h-4 text-black" />
                  </div>
                  <Badge tone="outline" className="bg-white/80 border-black/15 text-black">
                    Admin
                  </Badge>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold tracking-tight">
                      {option.title}
                    </h3>
                    <p className="text-xs text-[var(--cx-text-secondary)] mt-1 leading-relaxed">
                      {option.description}
                    </p>
                  </div>
                  <div>
                    <Button
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(option.route);
                      }}
                    >
                      Open
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

export default AdminPage;
