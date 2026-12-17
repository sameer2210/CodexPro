import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import StudyLayout from "../../components/study/layout/StudyLayout";
import {
  StudyCard,
  StudyEmptyState,
  StudyErrorState,
} from "../../components/study/shared/StudyPrimitives";
import studyApi from "../../services/studyApi";
import { notify } from "../../lib/notify";

const PlanlyPage = () => {
  const [plans, setPlans] = useState([]);
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [itemTitle, setItemTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await studyApi.getPlans();
      setPlans(res.plans || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load study plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await studyApi.createPlan({
        title: title.trim(),
        goal: goal.trim(),
        items: itemTitle.trim()
          ? [{ title: itemTitle.trim(), type: "dsa", durationMinutes: 30 }]
          : [],
      });
      setTitle("");
      setGoal("");
      setItemTitle("");
      notify("Study plan created", "success");
      await loadPlans();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to create plan", "error");
    }
  };

  const handleToggleItem = async (planId, item) => {
    try {
      await studyApi.updatePlanItem(planId, item.itemId, {
        completed: !item.completed,
      });
      await loadPlans();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to update item", "error");
    }
  };

  const handleDelete = async (planId) => {
    try {
      await studyApi.deletePlan(planId);
      await loadPlans();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to delete plan", "error");
    }
  };

  return (
    <StudyLayout>
      <div className="max-w-[1100px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#F4F4F5] flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#2563EB]" />
            <span>Planly — Personal Study Planner</span>
          </h1>
          <p className="text-xs text-[#A1A1AA]">
            Organize multi-day goals and track completion across DSA & System Design.
          </p>
        </div>

        {error && <StudyErrorState message={error} onRetry={loadPlans} />}

        <StudyCard className="p-5">
          <form
            onSubmit={handleCreate}
            className="grid grid-cols-1 sm:grid-cols-4 gap-3"
          >
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Plan title (e.g. DP Week)"
              className="px-3 py-2 rounded-lg bg-[#0A0A0B] border border-[#232326] text-xs text-[#F4F4F5]"
            />
            <input
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Goal (optional)"
              className="px-3 py-2 rounded-lg bg-[#0A0A0B] border border-[#232326] text-xs text-[#F4F4F5]"
            />
            <input
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder="First task (optional)"
              className="px-3 py-2 rounded-lg bg-[#0A0A0B] border border-[#232326] text-xs text-[#F4F4F5]"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Plan</span>
            </button>
          </form>
        </StudyCard>

        {loading ? (
          <div className="h-32 rounded-xl bg-[#141416] border border-[#232326] animate-pulse" />
        ) : plans.length === 0 ? (
          <StudyEmptyState
            title="No study plans yet"
            description="Create a personal study plan above to organize your daily schedule."
          />
        ) : (
          <div className="space-y-4">
            {plans.map((plan) => (
              <StudyCard key={plan._id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#F4F4F5]">
                      {plan.title}
                    </h2>
                    {plan.goal && (
                      <p className="text-xs text-[#71717A]">{plan.goal}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(plan._id)}
                    aria-label={`Delete ${plan.title}`}
                    className="p-1.5 rounded-lg text-[#71717A] hover:text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-1.5">
                  {(plan.items || []).map((item) => (
                    <button
                      key={item.itemId}
                      type="button"
                      onClick={() => handleToggleItem(plan._id, item)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0E0E10] border border-[#232326] flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        {item.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#71717A]" />
                        )}
                        <span
                          className={
                            item.completed
                              ? "line-through text-[#71717A]"
                              : "text-[#F4F4F5]"
                          }
                        >
                          {item.title}
                        </span>
                      </span>
                      <span className="text-[#71717A]">
                        {item.durationMinutes}m
                      </span>
                    </button>
                  ))}
                </div>
              </StudyCard>
            ))}
          </div>
        )}
      </div>
    </StudyLayout>
  );
};

export default PlanlyPage;
