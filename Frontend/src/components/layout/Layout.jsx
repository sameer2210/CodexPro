import { Outlet, useLocation } from "react-router-dom";
import Navigation from "./Navigation";

const Layout = () => {
  const location = useLocation();
  const showNavigation = location.pathname === "/";

  return (
    <div className="min-h-screen bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] selection:bg-[var(--cx-accent-lime)] selection:text-black font-sans antialiased transition-colors duration-300">
      <div className="relative z-10">
        {showNavigation && <Navigation />}
        <main>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default Layout;
