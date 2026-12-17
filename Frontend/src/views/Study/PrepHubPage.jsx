import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Award, Check, Code2, Sparkles } from "lucide-react";
import StudyLayout from "../../components/study/layout/StudyLayout";
import { StudyCard } from "../../components/study/shared/StudyPrimitives";
import useProblemsCatalog from "../../hooks/useProblemsCatalog";
import studyApi from "../../services/studyApi";

const PrepHubPage = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("dsa");
  const [categories, setCategories] = useState([]);
  const { stats } = useProblemsCatalog();

  useEffect(() => {
    let cancelled = false;
    studyApi
      .getCategories()
      .then((res) => {
        if (!cancelled) setCategories(res.categories || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const dsaCategory = useMemo(
    () => categories.find((c) => c.key === "dsa"),
    [categories],
  );
  const completedDsaTopics = useMemo(
    () => (dsaCategory?.topics || []).filter((t) => t.completed).length,
    [dsaCategory],
  );
  const totalDsaTopics = (dsaCategory?.topics || []).length;

  return (
    <StudyLayout>
      <div className="max-w-[1400px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Sub-navigation Tabs */}
        <div className="border-b border-[#232326] flex items-center gap-6 text-xs font-medium">
          {[
            { id: "dsa", label: "DSA" },
            { id: "core-cs", label: "Core CS" },
            { id: "system-design", label: "System Design" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === "system-design") {
                  navigate("/study/system-design");
                } else {
                  setActiveTab(tab.id);
                }
              }}
              className={`pb-3 border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "border-[#F4F4F5] text-[#F4F4F5]"
                  : "border-transparent text-[#71717A] hover:text-[#F4F4F5]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Hero + Vertical Timeline */}
          <div className="lg:col-span-8 space-y-8">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F4F4F5]">
                Structured Engineering Roadmap
              </h1>
              <p className="text-xs text-[#A1A1AA]">
                Follow step-by-step milestones across DSA, Visualization, and
                System Design.
              </p>
            </div>

            {activeTab === "core-cs" ? (
              <StudyCard className="p-6 space-y-2">
                <h2 className="text-sm font-semibold text-[#F4F4F5]">
                  Core CS Track — Coming Soon
                </h2>
                <p className="text-xs text-[#71717A]">
                  OS, DBMS, and Computer Networks modules are planned for a
                  future release. Explore DSA or System Design in the meantime.
                </p>
              </StudyCard>
            ) : (
              <div className="relative pl-6 border-l border-[#232326] space-y-8">
                {/* Milestone 1 */}
                <div className="relative space-y-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] absolute -left-[29px] top-1.5" />
                  <h2 className="text-sm font-semibold text-[#F4F4F5]">
                    Write your first program
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => navigate("/study/dsa")}
                      className="p-4 rounded-xl bg-[#141416] border border-[#232326] hover:border-[#323236] flex items-center justify-between text-xs font-medium text-[#F4F4F5] cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-[#2563EB]" />
                        JavaScript / C++
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#71717A]" />
                    </button>
                    {["Java", "Python"].map((lang) => (
                      <div
                        key={lang}
                        className="p-4 rounded-xl bg-[#141416] border border-[#232326] flex items-center justify-between text-xs text-[#71717A]"
                      >
                        <span>{lang}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1C1C1F] border border-[#232326]">
                          Available in IDE
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Milestone 2 */}
                <div className="relative space-y-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] absolute -left-[29px] top-1.5" />
                  <h2 className="text-sm font-semibold text-[#F4F4F5]">
                    Learn DSA (language agnostic)
                  </h2>
                  <StudyCard className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#F4F4F5]">
                          CodeX DSA Practice Sheet
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#EAB308]/15 text-[#EAB308] text-[10px] font-semibold">
                          Core Track
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-[#71717A]">
                        <div className="w-40 h-1.5 rounded-full bg-[#232326] overflow-hidden">
                          <div
                            className="h-full bg-[#2563EB]"
                            style={{
                              width: `${stats.total ? (stats.solved / stats.total) * 100 : 0}%`,
                            }}
                          />
                        </div>
                        <span>
                          {stats.solved} / {stats.total} solved
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate("/study/dsa")}
                        className="px-3.5 py-2 rounded-lg bg-[#1C1C1F] border border-[#232326] hover:border-[#323236] text-xs font-medium text-[#F4F4F5] cursor-pointer"
                      >
                        Continue with sheet
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate("/study/visualizer")}
                        className="px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1d4ed8] text-xs font-medium text-white cursor-pointer"
                      >
                        Open Visualizer
                      </button>
                    </div>
                  </StudyCard>
                </div>

                {/* Milestone 3 */}
                <div className="relative space-y-3">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] absolute -left-[29px] top-1.5" />
                  <h2 className="text-sm font-semibold text-[#F4F4F5]">
                    System Design & Architecture
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <StudyCard className="p-4 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-[#F4F4F5]">
                          System Design Track
                        </div>
                        <div className="text-xs text-[#71717A]">
                          Scalability, Caching, Sharding & Quizzes
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate("/study/system-design")}
                        className="px-3 py-1.5 rounded-lg bg-[#1C1C1F] border border-[#232326] text-xs text-[#F4F4F5] cursor-pointer"
                      >
                        Explore →
                      </button>
                    </StudyCard>

                    <StudyCard className="p-4 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium text-[#F4F4F5]">
                          DSA Topic Checklist
                        </div>
                        <div className="text-xs text-[#71717A]">
                          {completedDsaTopics} / {totalDsaTopics} topics completed
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate("/study")}
                        className="px-3 py-1.5 rounded-lg bg-[#1C1C1F] border border-[#232326] text-xs text-[#F4F4F5] cursor-pointer"
                      >
                        View →
                      </button>
                    </StudyCard>
                  </div>
                </div>

                {/* Milestone 4 */}
                <div className="relative opacity-60 space-y-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] absolute -left-[29px] top-1.5" />
                  <h2 className="text-sm font-semibold text-[#F4F4F5]">
                    Revise concepts (last moment)
                  </h2>
                  <p className="text-xs text-[#71717A]">
                    Use NoteSpace & Planly to review weak topics before interviews.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Right Rail */}
          <div className="lg:col-span-4 space-y-4">
            <StudyCard className="p-4 flex items-center gap-3">
              <Award className="w-5 h-5 text-[#2563EB]" />
              <div>
                <div className="text-xs font-semibold text-[#F4F4F5]">
                  Track Your Milestones
                </div>
                <div className="text-[11px] text-[#71717A]">
                  Real-time progress synced to your account
                </div>
              </div>
            </StudyCard>

            <StudyCard className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#F4F4F5]">
                  What Plus adds
                </h3>
                <Sparkles className="w-4 h-4 text-[#EAB308]" />
              </div>

              <ul className="space-y-3 text-xs">
                {[
                  ["AI Doubt Assistant", "Contextual help in Coding Workspace"],
                  ["AI Study Planner", "Daily personalized Today Tasks"],
                  ["Priority Execution", "Fast sample and hidden test runs"],
                ].map(([title, desc]) => (
                  <li key={title} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#EAB308] flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium text-[#F4F4F5]">{title}</div>
                      <div className="text-[#71717A]">{desc}</div>
                    </div>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => navigate("/premium")}
                className="w-full py-2 rounded-lg bg-[#EAB308]/12 border border-[#EAB308]/35 text-[#EAB308] text-xs font-semibold hover:bg-[#EAB308]/20 cursor-pointer"
              >
                Explore Plus
              </button>
            </StudyCard>
          </div>
        </div>
      </div>
    </StudyLayout>
  );
};

export default PrepHubPage;
