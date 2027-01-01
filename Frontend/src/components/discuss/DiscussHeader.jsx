import React from "react";
import {
  Search,
  Plus,
  Filter,
  TrendingUp,
  Clock,
  MessageSquare,
  ThumbsUp,
} from "lucide-react";

const DiscussHeader = ({
  searchQuery,
  setSearchQuery,
  sortBy,
  setSortBy,
  selectedCommunity,
  onCreateClick,
}) => {
  // Handle search input change
  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
  };

  // Handle sort option change
  const handleSortChange = (value) => {
    setSortBy(value);
  };

  return (
    <div className="mb-6">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--cx-text-primary)] mb-1">
            {selectedCommunity === "all"
              ? "All Discussions"
              : `${selectedCommunity.charAt(0).toUpperCase() + selectedCommunity.slice(1)} Community`}
          </h1>
          <p className="text-sm text-[var(--cx-text-secondary)]">
            Join the conversation, ask questions, and share your knowledge
          </p>
        </div>

        <button
          onClick={onCreateClick}
          className="mt-4 md:mt-0 px-4 py-2 rounded-full bg-[var(--cx-accent-lime)] hover:brightness-95 text-[#0E0E10] text-sm font-medium flex items-center transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          New Discussion
        </button>
      </div>

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-[var(--cx-text-muted)] w-4 h-4" />
          <input
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search discussions..."
            className="w-full h-10 bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] rounded-[10px] pl-9 pr-4 text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-strong)]"
          />
        </div>

        <div className="flex items-center bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] rounded-[10px] px-3 py-1.5">
          <Filter className="text-[var(--cx-text-muted)] w-4 h-4 mr-2" />
          <span className="text-xs text-[var(--cx-text-muted)] mr-2 hidden md:inline">Sort by:</span>
          <div className="flex space-x-1">
            <button
              onClick={() => handleSortChange("trending")}
              className={`px-2.5 py-1 rounded-[8px] flex items-center text-xs font-medium cursor-pointer ${sortBy === "trending" ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]" : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-hover-bg)]"}`}
            >
              <TrendingUp className="w-3.5 h-3.5 mr-1" />
              <span className="hidden sm:inline">Trending</span>
            </button>
            <button
              onClick={() => handleSortChange("latest")}
              className={`px-2.5 py-1 rounded-[8px] flex items-center text-xs font-medium cursor-pointer ${sortBy === "latest" ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]" : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-hover-bg)]"}`}
            >
              <Clock className="w-3.5 h-3.5 mr-1" />
              <span className="hidden sm:inline">Latest</span>
            </button>
            <button
              onClick={() => handleSortChange("most_commented")}
              className={`px-2.5 py-1 rounded-[8px] flex items-center text-xs font-medium cursor-pointer ${sortBy === "most_commented" ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]" : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-hover-bg)]"}`}
            >
              <MessageSquare className="w-3.5 h-3.5 mr-1" />
              <span className="hidden sm:inline">Most Commented</span>
            </button>
            <button
              onClick={() => handleSortChange("most_upvoted")}
              className={`px-2.5 py-1 rounded-[8px] flex items-center text-xs font-medium cursor-pointer ${sortBy === "most_upvoted" ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]" : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-hover-bg)]"}`}
            >
              <ThumbsUp className="w-3.5 h-3.5 mr-1" />
              <span className="hidden sm:inline">Most Upvoted</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DiscussHeader;
