import { motion } from "framer-motion";
import { ArrowUpRight, Moon, Sun, Terminal } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import { MOTION_DURATION, MOTION_EASE, pillButtonMotion } from "../../lib/motion";

const Navigation = () => {
  const navigate = useNavigate();
  const { isDarkMode, toggleTheme } = useTheme();
  const [logoFailed, setLogoFailed] = useState(false);

  const sectionLinks = [
    { label: "Why CodeX", href: "#why-codex" },
    { label: "Features", href: "#features" },
    { label: "Workflow", href: "#workflow" },
  ];

  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: MOTION_DURATION.normal, ease: MOTION_EASE.snappy }}
      className="fixed top-4 left-0 right-0 z-50 px-4 sm:px-6 pointer-events-none"
    >
      <div className="max-w-[760px] mx-auto pointer-events-auto rounded-full bg-[var(--cx-bg-pill)] backdrop-blur-md border border-[var(--cx-border-default)] shadow-[var(--cx-shadow-float)] px-3 py-1.5 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => navigate("/")}
          className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-full cursor-pointer group focus-visible:outline-2 focus-visible:outline-[var(--cx-border-strong)]"
        >
          <div className="w-7 h-7 rounded-full border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] flex items-center justify-center overflow-hidden">
            {!logoFailed ? (
              <img
                src="/logo.png"
                alt="CodeX"
                className="w-5 h-5 object-contain"
                onError={() => setLogoFailed(true)}
                draggable="false"
              />
            ) : (
              <Terminal className="w-3.5 h-3.5 text-[var(--cx-text-primary)]" />
            )}
          </div>
          <span className="text-sm font-bold tracking-[-0.03em] text-[var(--cx-text-primary)] uppercase">
            CodeX
          </span>
        </button>

        {/* Center links (desktop) */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-6 text-[14px] tracking-[-0.02em] text-[var(--cx-text-secondary)]"
        >
          {sectionLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-[var(--cx-text-primary)] transition-colors py-1"
            >
              {item.label}
            </a>
          ))}
          <button
            type="button"
            onClick={() => navigate("/login")}
            className="hover:text-[var(--cx-text-primary)] transition-colors py-1 cursor-pointer"
          >
            Sign in
          </button>
        </nav>

        {/* Right actions: Theme toggle + Loopsii Dual-Pill CTA */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="w-8 h-8 rounded-full border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
          >
            {isDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <motion.button
            type="button"
            onClick={() => navigate("/register")}
            {...pillButtonMotion}
            className="group inline-flex items-center gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cx-border-strong)]"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] flex items-center justify-center transition-transform duration-300 group-hover:rotate-12">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
            <span className="h-8 px-4 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] text-xs sm:text-[13px] font-medium tracking-tight inline-flex items-center justify-center transition-colors group-hover:bg-[var(--cx-cta-hover-bg)]">
              Get started
            </span>
          </motion.button>
        </div>
      </div>
    </motion.header>
  );
};

export default Navigation;
