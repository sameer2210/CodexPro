import React from "react";

const Tabs = ({ items = [], activeId, onChange, className = "" }) => (
  <div
    role="tablist"
    className={`inline-flex items-center gap-1 rounded-full border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-muted)] p-1 ${className}`}
  >
    {items.map((item) => {
      const isActive = item.id === activeId;
      const Icon = item.icon;
      return (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onChange(item.id)}
          className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
            isActive
              ? "bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] shadow-xs"
              : "text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)]"
          }`}
        >
          {Icon && <Icon className="w-3.5 h-3.5" />}
          <span>{item.label}</span>
        </button>
      );
    })}
  </div>
);

export { Tabs };
export default Tabs;
