import { useState } from "react";
import { Terminal } from "lucide-react";

const BrandLogo = ({
  sizeClass = "w-9 h-9",
  alt = "CodeX logo",
  className = "",
  fallbackIconClass = "w-4 h-4 text-[var(--cx-text-primary)]",
}) => {
  const [failed, setFailed] = useState(false);

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 ${sizeClass} ${className}`}
    >
      {!failed ? (
        <img
          src="/logo-circle.png"
          alt={alt}
          onError={() => setFailed(true)}
          draggable="false"
          className="w-full h-full rounded-full object-cover select-none"
        />
      ) : (
        <Terminal className={fallbackIconClass} aria-hidden="true" />
      )}
    </span>
  );
};

export default BrandLogo;
