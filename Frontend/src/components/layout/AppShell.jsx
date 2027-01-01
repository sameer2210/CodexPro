import { useEffect, useState } from "react";
import { Bell, Menu, Moon, Sun } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import AskAIChatWidget from "../Ai/AskAIChatWidget";
import CommandSearchModal from "./CommandSearchModal";
import Sidebar from "./Sidebar";

/**
 * Canonical authenticated application shell matching Loopsii's #EFEFEF outer frame,
 * borderless sidebar, and floating rounded white content sheet (--cx-* tokens).
 */
const AppShell = ({
  title,
  eyebrow,
  subtitle,
  actions = null,
  showHeaderUtilities = true,
  hideSidebar = false,
  onOpenMobileSidebar = null,
  children,
  maxWidthClass = "max-w-[1200px]",
}) => {
  const { isDarkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [isLargeScreen, setIsLargeScreen] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1024px)").matches
      : true,
  );
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(isLargeScreen);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAskAiOpen, setIsAskAiOpen] = useState(false);
  const [askAiPrompt, setAskAiPrompt] = useState("");

  useEffect(() => {
    const handleOpenSearch = () => setIsSearchOpen(true);
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setIsAskAiOpen((prev) => !prev);
      }
    };
    window.addEventListener("codex:open-search", handleOpenSearch);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("codex:open-search", handleOpenSearch);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function")
      return undefined;
    const media = window.matchMedia("(min-width: 1024px)");
    const listener = () => setIsLargeScreen(media.matches);
    media.addEventListener?.("change", listener);
    return () => media.removeEventListener?.("change", listener);
  }, []);

  useEffect(() => {
    if (isLargeScreen && isMobileSidebarOpen) {
      setIsMobileSidebarOpen(false);
    }
  }, [isLargeScreen, isMobileSidebarOpen]);

  return (
    <div className="min-h-screen bg-[var(--cx-bg-shell)] text-[var(--cx-text-primary)] font-sans flex transition-colors duration-200">
      {!hideSidebar &&
        (isLargeScreen ? (
          <Sidebar
            isCollapsed={isSidebarCollapsed}
            onHoverExpand={() => setIsSidebarCollapsed(false)}
            onHoverCollapse={() => setIsSidebarCollapsed(true)}
          />
        ) : (
          <>
            {isMobileSidebarOpen && (
              <div
                onClick={() => setIsMobileSidebarOpen(false)}
                className="fixed inset-0 bg-black/25 backdrop-blur-xs z-40"
                aria-hidden="true"
              />
            )}
            <Sidebar
              isMobile
              isOpen={isMobileSidebarOpen}
              onClose={() => setIsMobileSidebarOpen(false)}
            />
          </>
        ))}

      {/* Floating Rounded Content Sheet matching Loopsii's app shell */}
      <div
        className={`flex-1 min-w-0 flex flex-col bg-[var(--cx-bg-canvas)] lg:my-2 lg:mr-2 lg:rounded-[16px] lg:border lg:border-[var(--cx-border-subtle)] lg:shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-[margin] duration-300 overflow-x-clip ${
          !hideSidebar && isLargeScreen
            ? isSidebarCollapsed
              ? "lg:ml-20"
              : "lg:ml-64"
            : ""
        }`}
      >
        <header className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {!isLargeScreen && (!hideSidebar || onOpenMobileSidebar) && (
              <button
                type="button"
                onClick={() =>
                  onOpenMobileSidebar
                    ? onOpenMobileSidebar()
                    : setIsMobileSidebarOpen(true)
                }
                aria-label="Open navigation menu"
                className="w-9 h-9 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] flex items-center justify-center cursor-pointer"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            {eyebrow && (
              <span className="text-sm font-medium text-[var(--cx-text-secondary)] truncate">
                {eyebrow}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {actions}
            {showHeaderUtilities && (
              <>
                <button
                  type="button"
                  onClick={() => navigate("/notifications")}
                  aria-label="Notifications"
                  className="w-9 h-9 rounded-full border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:border-[var(--cx-border-default)] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
                  className="w-9 h-9 rounded-full border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:border-[var(--cx-border-default)] flex items-center justify-center transition-colors cursor-pointer"
                >
                  {isDarkMode ? (
                    <Sun className="w-4 h-4" />
                  ) : (
                    <Moon className="w-4 h-4" />
                  )}
                </button>
              </>
            )}
          </div>
        </header>

        <main className={`w-full ${maxWidthClass} mx-auto px-4 sm:px-6 lg:px-8 pb-8 pt-2 flex-1`}>
          {(title || subtitle) && (
            <div className="mb-7 text-center sm:text-left space-y-1">
              {title && (
                <h1 className="text-2xl sm:text-[34px] font-semibold tracking-[-0.03em] leading-tight text-[var(--cx-text-primary)]">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="text-sm text-[var(--cx-text-secondary)]">
                  {subtitle}
                </p>
              )}
            </div>
          )}
          {children}
        </main>
      </div>

      <CommandSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onAskAi={(prompt) => {
          setAskAiPrompt(prompt);
          setIsAskAiOpen(true);
        }}
      />

      <AskAIChatWidget
        isOpen={isAskAiOpen}
        onOpen={() => setIsAskAiOpen(true)}
        onClose={() => setIsAskAiOpen(false)}
        initialPrompt={askAiPrompt}
      />
    </div>
  );
};

export default AppShell;
