import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

const ArenaTopicBar = ({ tagCounts = [], selectedTag = "all", onSelectTag }) => {
  const [expanded, setExpanded] = useState(false);

  if (!tagCounts.length) return null;

  const visibleTags = expanded ? tagCounts : tagCounts.slice(0, 7);
  const categoryPills = [
    { id: "all", label: "All Topics" },
    ...tagCounts.slice(0, 5).map((t) => ({ id: t.tag, label: t.tag })),
  ];

  return (
    <div className="space-y-3">
      {/* Horizontal Topic Tag Counts */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        {visibleTags.map(({ tag, count }) => {
          const active = String(selectedTag).toLowerCase() === tag.toLowerCase();
          return (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTag(active ? "all" : tag)}
              className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active ? "text-[var(--cx-text-primary)] font-semibold" : "text-[var(--cx-text-primary)]/75 hover:text-[var(--cx-text-primary)]"
              }`}
            >
              <span className="capitalize">{tag}</span>
              <span className="px-1.5 py-0.5 rounded-full bg-[#2A2A2A] text-[11px] text-[var(--cx-text-primary)]/60">
                {count}
              </span>
            </button>
          );
        })}

        {tagCounts.length > 7 && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[var(--cx-text-primary)]/55 hover:text-[var(--cx-text-primary)] text-xs cursor-pointer"
          >
            <span>{expanded ? "Collapse" : "Expand"}</span>
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categoryPills.map((pill) => {
          const active =
            String(selectedTag).toLowerCase() === pill.id.toLowerCase();
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => onSelectTag(pill.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap capitalize transition-colors cursor-pointer ${
                active
                  ? "bg-white text-[#1A1A1A]"
                  : "bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)]/75 hover:bg-[#323232] hover:text-[var(--cx-text-primary)]"
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default ArenaTopicBar;
