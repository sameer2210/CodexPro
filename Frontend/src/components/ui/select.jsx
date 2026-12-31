import React, {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
} from "react";
import { ChevronDown } from "lucide-react";

const SelectContext = createContext(null);

const Select = ({ children, value, onValueChange, defaultValue }) => {
  const [selected, setSelected] = useState(
    value !== undefined ? value : defaultValue,
  );
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const currentValue = value !== undefined ? value : selected;

  const handleChange = (newValue) => {
    setSelected(newValue);
    if (onValueChange) {
      onValueChange(newValue);
    }
    setIsOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <SelectContext.Provider
      value={{ selected: currentValue, handleChange, isOpen, setIsOpen }}
    >
      <div ref={containerRef} className="relative w-full">
        {children}
      </div>
    </SelectContext.Provider>
  );
};

const SelectTrigger = ({ children, className = "", ...props }) => {
  const { isOpen, setIsOpen } = useContext(SelectContext);
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={() => setIsOpen(!isOpen)}
      className={`w-full rounded-[12px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] px-4 py-2.5 text-sm text-left flex items-center justify-between transition-colors focus:outline-none focus:border-[var(--cx-border-strong)] cursor-pointer ${className}`}
      {...props}
    >
      <span className="block truncate">{children}</span>
      <ChevronDown
        className={`ml-2 w-4 h-4 text-[var(--cx-text-muted)] transition-transform ${isOpen ? "rotate-180" : ""}`}
      />
    </button>
  );
};

const SelectContent = ({ children, className = "", ...props }) => {
  const { isOpen } = useContext(SelectContext);
  if (!isOpen) return null;

  return (
    <div
      className={`absolute left-0 right-0 top-full mt-1.5 rounded-[12px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-primary)] z-50 shadow-[var(--cx-shadow-float)] max-h-60 overflow-auto py-1 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

const SelectItem = ({ children, value, className = "", ...props }) => {
  const { selected, handleChange } = useContext(SelectContext);
  const isSelected = selected === value;

  return (
    <div
      role="option"
      aria-selected={isSelected}
      onClick={() => handleChange(value)}
      className={`px-4 py-2 cursor-pointer transition-colors text-sm hover:bg-[var(--cx-bg-muted)] ${
        isSelected
          ? "font-semibold text-[var(--cx-text-primary)] bg-[var(--cx-bg-muted)]"
          : "text-[var(--cx-text-secondary)]"
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

const SelectValue = ({ placeholder }) => {
  const { selected } = useContext(SelectContext);
  return <span>{selected || placeholder}</span>;
};

export { Select, SelectTrigger, SelectContent, SelectItem, SelectValue };
