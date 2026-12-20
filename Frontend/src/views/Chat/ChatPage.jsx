import React, { useEffect, useState } from "react";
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
    <div className="h-screen w-full overflow-hidden bg-[#0A0A0B] text-[#F4F4F5] flex">
      {isMobileSidebarOpen && !isLargeScreen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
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
        className="flex-1 min-w-0 h-full flex flex-col"
      >
        {!isLargeScreen && (
          <div className="px-3 py-2 border-b border-[#232326] bg-[#0E0E10] flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label="Open sidebar"
              className="p-2 rounded-lg border border-[#232326] bg-[#141416] text-[#F4F4F5]"
            >
              <Bars3Icon className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold">CodeX Chat</span>
          </div>
        )}
        <div className="flex-1 min-h-0">
          <ChatLayout />
        </div>
      </div>
    </div>
  );
}
