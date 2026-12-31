import React from "react";

const Skeleton = ({ className = "h-4 w-full" }) => (
  <div
    aria-hidden="true"
    className={`rounded-[10px] bg-[var(--cx-bg-muted)] animate-pulse ${className}`}
  />
);

export { Skeleton };
export default Skeleton;
