import { useEffect, useMemo, useRef, useState } from "react";
import {
  AcademicCapIcon,
  BellIcon,
  BoltIcon,
  ChatBubbleLeftRightIcon,
  CodeBracketIcon,
  Cog6ToothIcon,
  CpuChipIcon,
  MagnifyingGlassIcon,
  PlusCircleIcon,
  QuestionMarkCircleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Squares2X2Icon,
  TrophyIcon,
  UserGroupIcon,
  UserIcon,
  VideoCameraIcon,
} from "@heroicons/react/24/outline";
import { useNavigate } from "react-router-dom";

const SEARCH_ITEMS = [
  { id: "dashboard", label: "Dashboard", category: "Workspace", path: "/dashboard", icon: Squares2X2Icon },
  { id: "collab", label: "Collab Rooms", category: "Workspace", path: "/collab", icon: UserGroupIcon },
  { id: "chat", label: "Messages & Chat", category: "Workspace", path: "/chat", icon: ChatBubbleLeftRightIcon },
  { id: "meeting", label: "Meetings", category: "Workspace", path: "/meeting", icon: VideoCameraIcon },
  { id: "create-project", label: "Create New Project", category: "Actions", path: "/create-project", icon: PlusCircleIcon },
  { id: "team", label: "Team Management", category: "Workspace", path: "/team", icon: UserGroupIcon },
  { id: "activity", label: "Activity", category: "Workspace", path: "/activity", icon: BoltIcon },
  { id: "study", label: "Study Hub", category: "Learning", path: "/study", icon: AcademicCapIcon },
  { id: "dsa", label: "DSA Practice", category: "Learning", path: "/study/dsa", icon: CpuChipIcon },
  { id: "problems", label: "Coding Problems", category: "Learning", path: "/problems", icon: CodeBracketIcon },
  { id: "interview", label: "AI Mock Interview", category: "Learning", path: "/interview", icon: SparklesIcon },
  { id: "arena", label: "Arena & Contests", category: "Competition", path: "/arena", icon: TrophyIcon },
  { id: "discuss", label: "Discuss & Community", category: "Competition", path: "/discuss", icon: ChatBubbleLeftRightIcon },
  { id: "stats", label: "Analytics & Stats", category: "Account", path: "/stats", icon: BoltIcon },
  { id: "notifications", label: "Notifications", category: "Account", path: "/notifications", icon: BellIcon },
  { id: "settings", label: "Settings", category: "Account", path: "/settings", icon: Cog6ToothIcon },
  { id: "profile", label: "User Profile", category: "Account", path: "/profile", icon: UserIcon },
  { id: "premium", label: "Premium Plans", category: "Account", path: "/premium", icon: SparklesIcon },
  { id: "help", label: "Help Center", category: "Account", path: "/help", icon: QuestionMarkCircleIcon },
  { id: "admin", label: "Admin Console", category: "Account", path: "/admin", icon: ShieldCheckIcon },
];

const FILTER_CATEGORIES = ["Workspace", "Learning", "Competition", "Actions", "Account"];

const CommandSearchModal = ({ isOpen, onClose, onAskAi }) => {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveCategory(null);
      setSelectedIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const isSlashMode = query.trim().startsWith("/");

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (isSlashMode) {
      const catQuery = q.slice(1).trim();
      return FILTER_CATEGORIES.filter((c) => c.toLowerCase().includes(catQuery)).map((c) => ({
        id: `filter-${c}`,
        label: `Filter by ${c}`,
        category: "Filter",
        isFilter: true,
        filterValue: c,
        icon: MagnifyingGlassIcon,
      }));
    }

    return SEARCH_ITEMS.filter((item) => {
      if (activeCategory && item.category !== activeCategory) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q)
      );
    });
  }, [query, isSlashMode, activeCategory]);

  const showAskFallback = !isSlashMode && query.trim().length > 0 && filteredItems.length === 0;
  const totalCount = showAskFallback ? 1 : filteredItems.length;

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, activeCategory]);

  const handleSelectItem = (item) => {
    if (!item) return;
    if (item.isFilter) {
      setActiveCategory(item.filterValue);
      setQuery("");
      return;
    }
    navigate(item.path);
    onClose();
  };

  const handleAskFallback = () => {
    const prompt = query.trim();
    onClose();
    if (onAskAi) {
      onAskAi(prompt);
    } else {
      navigate("/doubt-ai");
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (activeCategory) {
        setActiveCategory(null);
      } else {
        onClose();
      }
      return;
    }
    if (e.key === "ArrowDown" && totalCount > 0) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % totalCount);
      return;
    }
    if (e.key === "ArrowUp" && totalCount > 0) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + totalCount) % totalCount);
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (showAskFallback) {
        handleAskFallback();
      } else if (filteredItems[selectedIndex]) {
        handleSelectItem(filteredItems[selectedIndex]);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 backdrop-blur-[10px] px-0 lg:px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search CodeX"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full h-full lg:h-auto lg:max-w-[640px] lg:max-h-[min(640px,calc(100vh-4rem))] lg:mt-[max(2rem,12vh)] rounded-none lg:rounded-[16px] bg-[var(--cx-bg-canvas)] border-0 lg:border lg:border-[var(--cx-border-default)] shadow-[var(--cx-shadow-float)] flex flex-col overflow-hidden font-sans"
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--cx-border-subtle)]">
          <MagnifyingGlassIcon className="w-4 h-4 text-[var(--cx-text-muted)] shrink-0" />
          {activeCategory && (
            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--cx-accent-sky-soft)] text-[var(--cx-text-primary)] shrink-0 cursor-pointer"
            >
              {activeCategory} ×
            </button>
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, workspaces, actions… or type / for filters"
            className="flex-1 bg-transparent border-none outline-none text-[16px] leading-6 text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)]"
          />
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 rounded-[6px] border border-[var(--cx-border-subtle)] text-[11px] font-medium text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] cursor-pointer"
          >
            esc
          </button>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5 max-h-[460px]">
          {showAskFallback ? (
            <button
              type="button"
              onClick={handleAskFallback}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-[10px] bg-[var(--cx-bg-nav-active)] text-left cursor-pointer"
            >
              <span className="w-8 h-8 rounded-[8px] bg-[var(--cx-accent-lime)] text-[#0E0E10] flex items-center justify-center shrink-0">
                <SparklesIcon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--cx-text-primary)] truncate">
                  Ask CodeX AI: &ldquo;{query.trim()}&rdquo;
                </p>
                <p className="text-xs text-[var(--cx-text-muted)]">
                  Open the AI assistant with your question
                </p>
              </div>
            </button>
          ) : (
            filteredItems.map((item, index) => {
              const Icon = item.icon;
              const isSelected = index === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => handleSelectItem(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                      : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-hover-bg)]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 text-[var(--cx-text-muted)]" />
                    <span className="text-sm font-medium truncate">{item.label}</span>
                  </div>
                  <span className="text-[11px] text-[var(--cx-text-muted)] shrink-0">
                    {item.category}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2.5 border-t border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--cx-text-muted)]">
          <div className="flex items-center gap-3">
            <span>↑↓ navigate</span>
            <span>↵ open</span>
            <span>/ filters</span>
          </div>
          <span>esc close</span>
        </div>
      </div>
    </div>
  );
};

export default CommandSearchModal;
