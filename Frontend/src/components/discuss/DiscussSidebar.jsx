import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Globe,
  Code,
  MapPin,
  MessageSquare,
  TrendingUp,
  Clock,
  ThumbsUp,
  Users,
  MessageCircleMore,
} from "lucide-react";

const DiscussSidebar = ({
  selectedCommunity,
  onCommunityChange,
  selectedSort,
  onSortChange,
}) => {
  const location = useLocation();

  const communities = [
    { id: "all", name: "All Communities", icon: Globe },
    { id: "dsa", name: "DSA Community", icon: Code },
    { id: "india", name: "India", icon: MapPin },
    { id: "global", name: "Global", icon: Globe },
    { id: "other", name: "Other", icon: MessageSquare },
    { id: "Live Chat", name: "Real Time Chat", icon: MessageCircleMore },
  ];

  const sortOptions = [
    { id: "newest", name: "Newest", icon: Clock },
    { id: "popular", name: "Most Viewed", icon: TrendingUp },
    { id: "mostUpvoted", name: "Most Upvoted", icon: ThumbsUp },
  ];

  return (
    <div className="w-full md:w-64 flex-shrink-0">
      <div className="bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] rounded-[16px] p-4 mb-5">
        <h3 className="text-sm font-semibold text-[var(--cx-text-primary)] mb-3">Communities</h3>
        <div className="space-y-1">
          {communities.map((community) => (
            <button
              key={community.id}
              onClick={() => onCommunityChange(community.id)}
              className={`w-full flex items-center px-3 py-2 rounded-[8px] text-sm font-medium transition-colors cursor-pointer ${
                selectedCommunity === community.id
                  ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                  : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-hover-bg)] hover:text-[var(--cx-text-primary)]"
              }`}
            >
              <community.icon className="w-4 h-4 mr-2.5 shrink-0" />
              <span>{community.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] rounded-[16px] p-4">
        <h3 className="text-sm font-semibold text-[var(--cx-text-primary)] mb-3">Sort By</h3>
        <div className="space-y-1">
          {sortOptions.map((option) => (
            <button
              key={option.id}
              onClick={() => onSortChange(option.id)}
              className={`w-full flex items-center px-3 py-2 rounded-[8px] text-sm font-medium transition-colors cursor-pointer ${
                selectedSort === option.id
                  ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)]"
                  : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-hover-bg)] hover:text-[var(--cx-text-primary)]"
              }`}
            >
              <option.icon className="w-4 h-4 mr-2.5 shrink-0" />
              <span>{option.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DiscussSidebar;
