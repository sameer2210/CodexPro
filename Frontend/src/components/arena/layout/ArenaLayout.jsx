import { useState } from "react";
import ArenaSidebar from "./ArenaSidebar";

const ArenaLayout = ({ children, hideSidebar = false }) => {
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] flex transition-colors duration-200">
      {!hideSidebar && (
        <ArenaSidebar
          collapsed={collapsed}
          onHoverExpand={() => setCollapsed(false)}
          onHoverCollapse={() => setCollapsed(true)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {typeof children === "function"
          ? children({
              openMobileSidebar: () => setMobileOpen(true),
            })
          : children}
      </div>
    </div>
  );
};

export default ArenaLayout;
