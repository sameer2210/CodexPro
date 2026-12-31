import { BellIcon } from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import AppShell from "../layout/AppShell";
import Button from "../ui/Button";
import Card from "../ui/Card";
import { fadeUpVariant } from "../../lib/motion";

const Notification = () => {
  const navigate = useNavigate();

  return (
    <AppShell
      eyebrow="Notifications"
      title="Updates Center"
      subtitle="Stay on top of project activity, room invites, and team alerts."
      actions={
        <Button variant="outline" size="sm" onClick={() => navigate("/dashboard")}>
          Back to Dashboard
        </Button>
      }
    >
      <motion.div variants={fadeUpVariant} initial="hidden" animate="visible">
        <Card className="p-10 min-h-[320px] flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-full bg-[var(--cx-accent-sky)] text-black flex items-center justify-center mb-5">
            <BellIcon className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-medium tracking-tight mb-1.5">
            No notifications yet
          </h2>
          <p className="text-xs sm:text-sm text-[var(--cx-text-secondary)] max-w-md">
            When there is new project, invitation, or workspace activity, it will appear here.
          </p>
        </Card>
      </motion.div>
    </AppShell>
  );
};

export default Notification;
