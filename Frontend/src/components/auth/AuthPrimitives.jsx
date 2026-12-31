import { Eye, EyeOff, Terminal } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

export const AuthCard = ({ children, className = "" }) => (
  <div
    className={`w-full max-w-[440px] rounded-[22px] bg-white text-black border border-black/10 shadow-[0_12px_40px_rgba(0,0,0,0.08)] p-6 sm:p-8 ${className}`}
  >
    {children}
  </div>
);

export const AuthHeader = ({ title, linkPrompt, linkText, linkTo }) => {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <div className="text-center space-y-2 mb-6">
      <div className="w-10 h-10 rounded-full border border-black/10 bg-[#F7F7F7] flex items-center justify-center mx-auto overflow-hidden">
        {!logoFailed ? (
          <img
            src="/logo.png"
            alt="CodeX"
            className="w-7 h-7 object-contain"
            onError={() => setLogoFailed(true)}
            draggable="false"
          />
        ) : (
          <Terminal className="w-4 h-4 text-black" />
        )}
      </div>
      <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] text-black">
        {title}
      </h1>
      {linkPrompt && linkTo && (
        <p className="text-xs sm:text-sm text-black/60">
          {linkPrompt}{" "}
          <Link
            to={linkTo}
            className="font-medium text-black underline underline-offset-4 hover:text-black/75"
          >
            {linkText}
          </Link>
        </p>
      )}
    </div>
  );
};

export const AuthDivider = ({ label = "OR" }) => (
  <div className="relative my-5 flex items-center justify-center">
    <div className="absolute inset-x-0 h-px bg-black/10" />
    <span className="relative bg-white px-3 text-[11px] font-mono uppercase tracking-wider text-black/45">
      {label}
    </span>
  </div>
);

export const AuthInput = ({ label, id, className = "", ...props }) => (
  <div className="space-y-1.5">
    {label && (
      <label
        htmlFor={id}
        className="block text-xs font-medium text-black/75"
      >
        {label}
      </label>
    )}
    <input
      id={id}
      className={`w-full rounded-[12px] border border-black/15 bg-white px-3.5 py-2.5 text-sm text-black placeholder:text-black/35 transition-colors focus:outline-none focus:border-black focus:ring-2 focus:ring-black/10 disabled:opacity-50 ${className}`}
      {...props}
    />
  </div>
);

export const PasswordInput = ({
  label,
  id,
  showPassword,
  onTogglePassword,
  className = "",
  ...props
}) => (
  <div className="space-y-1.5">
    {label && (
      <label
        htmlFor={id}
        className="block text-xs font-medium text-black/75"
      >
        {label}
      </label>
    )}
    <div className="relative">
      <input
        id={id}
        type={showPassword ? "text" : "password"}
        className={`w-full rounded-[12px] border border-black/15 bg-white pl-3.5 pr-10 py-2.5 text-sm text-black placeholder:text-black/35 transition-colors focus:outline-none focus:border-black focus:ring-2 focus:ring-black/10 disabled:opacity-50 ${className}`}
        {...props}
      />
      <button
        type="button"
        onClick={onTogglePassword}
        aria-label={showPassword ? "Hide password" : "Show password"}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-black/45 hover:text-black cursor-pointer"
      >
        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  </div>
);

export const AuthSubmitButton = ({
  children,
  isLoading = false,
  disabled = false,
  className = "",
  ...props
}) => (
  <button
    type="submit"
    disabled={disabled || isLoading}
    className={`w-full h-11 rounded-full bg-black text-white text-sm font-medium tracking-tight hover:bg-zinc-800 transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center ${className}`}
    {...props}
  >
    {children}
  </button>
);

export const AuthFooter = ({ children }) => (
  <p className="mt-5 text-center text-[11px] leading-relaxed text-black/45">
    {children}
  </p>
);
