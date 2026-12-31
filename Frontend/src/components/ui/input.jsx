import React from "react";

const Input = ({ className = "", ...props }) => {
  const classes = `
    w-full rounded-[12px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] px-4 py-2.5 text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] transition-colors duration-200 focus:outline-none focus:border-[var(--cx-border-strong)] focus:ring-2 focus:ring-[var(--cx-border-subtle)] disabled:opacity-50
    ${className}
  `;

  return <input className={classes} {...props} />;
};

export { Input };
export default Input;
