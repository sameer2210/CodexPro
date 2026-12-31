import { useNavigate } from "react-router-dom";
import { ArrowRight, Flame, Menu, Search, Sparkles } from "lucide-react";

const StudyTopbar = ({
  showBrand = false,
  onOpenMobileMenu,
  potdProblem = null,
  streak = 0,
  isPremium = false,
}) => {
  const navigate = useNavigate();

  return (
    <header className="h-14 px-4 bg-[var(--study-bg-base)] border-b border-[var(--study-border-subtle)] flex items-center justify-between gap-3 flex-shrink-0 transition-colors">
      {/* Left: Mobile / Workspace menu + Optional Brand + POTD Pill */}
      <div className="flex items-center gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open study navigation"
            className={`p-1.5 rounded-lg bg-[var(--study-bg-card)] border border-[var(--study-border-subtle)] text-[var(--study-text-secondary)] hover:text-[var(--study-text-primary)] cursor-pointer ${
              showBrand ? "" : "lg:hidden"
            }`}
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        {showBrand && (
          <button
            type="button"
            onClick={() => navigate("/study")}
            className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[var(--study-bg-card)] border border-[var(--study-border-subtle)] text-xs font-semibold text-[var(--study-text-primary)] cursor-pointer"
          >
            <span className="w-5 h-5 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] flex items-center justify-center text-[10px] font-bold">
              CX
            </span>
            <span className="hidden sm:inline">CodeX Study</span>
          </button>
        )}

        {potdProblem?._id && (
          <button
            type="button"
            onClick={() => navigate(`/study/dsa/${potdProblem._id}`)}
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--study-bg-card)] border border-[var(--study-border-subtle)] hover:border-[var(--study-border-hover)] text-xs text-[var(--study-text-secondary)] hover:text-[var(--study-text-primary)] transition-colors truncate max-w-xs cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-[#22C55E] flex-shrink-0" />
            <span className="truncate">POTD: {potdProblem.title}</span>
            <ArrowRight className="w-3 h-3 flex-shrink-0" />
          </button>
        )}
      </div>

      {/* Right: Search + Streak + Plus */}
      <div className="flex items-center gap-2.5 flex-shrink-0">
        <button
          type="button"
          onClick={() => navigate("/study/dsa")}
          aria-label="Search DSA problems"
          title="Search DSA problems"
          className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#141416] border border-transparent hover:border-[#232326] transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4" />
        </button>

        <div
          title="Current Streak"
          className="px-2.5 py-1 rounded-lg bg-[#141416] border border-[#232326] flex items-center gap-1.5 text-xs font-medium text-[#F4F4F5]"
        >
          <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
          <span>{Number.isFinite(Number(streak)) ? Number(streak) : 0}</span>
        </div>

        <button
          type="button"
          onClick={() => navigate("/premium")}
          className="px-3 py-1.5 rounded-lg bg-[#EAB308]/12 border border-[#EAB308]/35 text-[#EAB308] text-xs font-semibold flex items-center gap-1 hover:bg-[#EAB308]/20 transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isPremium ? "Plus" : "Plus"}</span>
        </button>
      </div>
    </header>
  );
};

export default StudyTopbar;
