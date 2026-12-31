import { useEffect, useState } from "react";
import { Bars3Icon } from "@heroicons/react/24/outline";
import Sidebar from "../../components/layout/Sidebar";
import ChatLayout from "../../components/chat/ChatLayout";

export default function ChatPage() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isLargeScreen, setIsLargeScreen] = useState(
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );

  useEffect(() => {
    const onResize = () => setIsLargeScreen(window.innerWidth >= 1024);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return (
    <div className="h-screen w-full overflow-hidden bg-[var(--cx-bg-shell)] text-[var(--cx-text-primary)] flex transition-colors">
      {isMobileSidebarOpen && !isLargeScreen && (
        <div
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
      )}

      {!isLargeScreen && (
        <div className="fixed inset-y-0 left-0 z-50 lg:hidden">
          <Sidebar
            isCollapsed={false}
            isMobile={true}
            isOpen={isMobileSidebarOpen}
            onClose={() => setIsMobileSidebarOpen(false)}
          />
        </div>
      )}

      <div className="hidden lg:block fixed inset-y-0 left-0 z-40">
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onHoverExpand={() => setIsSidebarCollapsed(false)}
          onHoverCollapse={() => setIsSidebarCollapsed(true)}
        />
      </div>

      <div
        style={{ marginLeft: isLargeScreen ? 80 : 0 }}
        className="flex-1 min-w-0 h-full flex flex-col lg:my-2 lg:mr-2 lg:rounded-[16px] lg:border lg:border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas)] overflow-hidden"
      >
        {!isLargeScreen && (
          <div className="px-3 py-2.5 border-b border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label="Open sidebar"
              className="p-2 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] cursor-pointer"
            >
              <Bars3Icon className="w-4 h-4" />
            </button>
            <span className="text-sm font-medium">CodeX Chat</span>
          </div>
        )}
        <div className="flex-1 min-h-0">
          <ChatLayout />
        </div>
      </div>
    </div>
  );
}
