import { motion } from "framer-motion";
import { fadeUpVariant } from "../../lib/motion";

const AdminStatCard = ({
  label,
  value,
  meta,
  icon: Icon,
  accentTone = "var(--cx-accent-sky)",
  loading = false,
  index = 0,
}) => (
  <motion.div
    variants={fadeUpVariant}
    custom={index * 0.05}
    className="rounded-[16px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] p-5 shadow-[var(--cx-shadow-card)] flex items-start justify-between gap-4 transition-colors duration-200"
  >
    <div className="min-w-0">
      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)] block">
        {label}
      </span>
      {loading ? (
        <div className="h-8 w-20 rounded-[8px] bg-[var(--cx-bg-muted)] animate-pulse mt-2" />
      ) : (
        <p className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[var(--cx-text-primary)] mt-1.5">
          {value ?? "—"}
        </p>
      )}
      {meta && (
        <p className="text-[11px] text-[var(--cx-text-secondary)] mt-1 truncate">
          {meta}
        </p>
      )}
    </div>

    {Icon && (
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center text-black shrink-0 border border-black/10"
        style={{ backgroundColor: accentTone }}
      >
        <Icon className="w-4 h-4" />
      </div>
    )}
  </motion.div>
);

export default AdminStatCard;
