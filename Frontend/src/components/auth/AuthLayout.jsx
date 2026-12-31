import { Outlet } from "react-router-dom";
import HalftoneBackground from "./HalftoneBackground";

/**
 * Shared authentication layout that keeps HalftoneBackground mounted
 * across /login <-> /register transitions so the Canvas animation never resets.
 */
const AuthLayout = ({ children }) => {
  return (
    <div className="min-h-screen w-full relative overflow-x-hidden flex items-center justify-center px-4 py-10">
      <HalftoneBackground />
      <div className="relative z-10 w-full flex items-center justify-center">
        {children || <Outlet />}
      </div>
    </div>
  );
};

export default AuthLayout;
