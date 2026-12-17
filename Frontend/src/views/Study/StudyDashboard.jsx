import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AcademicCapIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  FolderIcon,
  FolderPlusIcon,
  PlusIcon,
  SparklesIcon,
  TrashIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import Sidebar from "../../components/layout/Sidebar";
import { getTeamToken } from "../../api/config";
import { useTheme } from "../../context/ThemeContext";
import { useAppSelector } from "../../store/hooks";
import { notify } from "../../lib/notify";
import studyApi from "../../services/studyApi";

const StudyDashboard = () => {
  const { isDarkMode } = useTheme();
  const reduxIsAuth = useAppSelector((state) => state.auth.isAuthenticated);
  const hasTeamSession = !!getTeamToken() || reduxIsAuth;

  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("languages");
  const [selectedTopic, setSelectedTopic] = useState("javascript");
  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [currentFolderId, setCurrentFolderId] = useState(null);
  const [activeFile, setActiveFile] = useState(null);
  const [editorContent, setEditorContent] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [newFileName, setNewFileName] = useState("");

  const [recommendation, setRecommendation] = useState(null);
  const [teamData, setTeamData] = useState(null);
  const [assignmentForm, setAssignmentForm] = useState({
    title: "",
    description: "",
    scope: "team",
    targetMemberId: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const loadStudyWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const catRes = await studyApi.getCategories();
      const cats = catRes.categories || [];
      setCategories(cats);

      const mode = hasTeamSession ? "team" : "individual";
      const [recRes, teamRes] = await Promise.allSettled([
        studyApi.getRecommendations(mode),
        hasTeamSession ? studyApi.getTeamAssignments() : Promise.resolve(null),
      ]);

      if (recRes.status === "fulfilled") {
        setRecommendation(recRes.value?.recommendation || null);
      }
      if (teamRes.status === "fulfilled" && teamRes.value) {
        setTeamData(teamRes.value);
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load Study workspace");
    } finally {
      setLoading(false);
    }
  }, [hasTeamSession]);

  const loadTopicTree = useCallback(async () => {
    if (!selectedCategory || !selectedTopic) return;
    try {
      const tree = await studyApi.getTree({
        category: selectedCategory,
        topicKey: selectedTopic,
      });
      setFolders(tree.folders || []);
      setFiles(tree.files || []);
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to load files", "error");
    }
  }, [selectedCategory, selectedTopic]);

  useEffect(() => {
    loadStudyWorkspace();
  }, [loadStudyWorkspace]);

  useEffect(() => {
    setCurrentFolderId(null);
    setActiveFile(null);
    setEditorContent("");
    loadTopicTree();
  }, [loadTopicTree]);

  const currentCategoryObj = useMemo(
    () => categories.find((c) => c.key === selectedCategory) || categories[0],
    [categories, selectedCategory],
  );

  const currentTopicObj = useMemo(
    () =>
      (currentCategoryObj?.topics || []).find((t) => t.key === selectedTopic),
    [currentCategoryObj, selectedTopic],
  );

  const visibleFolders = useMemo(
    () =>
      folders.filter(
        (f) => String(f.parentId || "") === String(currentFolderId || ""),
      ),
    [folders, currentFolderId],
  );

  const visibleFiles = useMemo(
    () =>
      files.filter(
        (f) => String(f.folderId || "") === String(currentFolderId || ""),
      ),
    [files, currentFolderId],
  );

  const handleSelectCategory = (cat) => {
    setSelectedCategory(cat.key);
    const firstTopic = cat.topics?.[0]?.key || "";
    setSelectedTopic(firstTopic);
  };

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await studyApi.createFolder({
        category: selectedCategory,
        topicKey: selectedTopic,
        name: newFolderName.trim(),
        parentId: currentFolderId,
      });
      setNewFolderName("");
      await loadTopicTree();
      notify("Folder created", "success");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to create folder", "error");
    }
  };

  const handleCreateFile = async (e) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    try {
      const res = await studyApi.createFile({
        category: selectedCategory,
        topicKey: selectedTopic,
        folderId: currentFolderId,
        name: newFileName.trim(),
        content: `# ${newFileName.trim()}\n\n`,
      });
      setNewFileName("");
      await loadTopicTree();
      if (res.file) {
        setActiveFile(res.file);
        setEditorContent(res.file.content || "");
      }
      notify("Study note created", "success");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to create file", "error");
    }
  };

  const handleOpenFile = async (file) => {
    try {
      const res = await studyApi.getFile(file._id);
      setActiveFile(res.file);
      setEditorContent(res.file?.content || "");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to open file", "error");
    }
  };

  const handleSaveFile = async () => {
    if (!activeFile) return;
    setSaving(true);
    try {
      const res = await studyApi.updateFile(activeFile._id, {
        content: editorContent,
        expectedVersion: activeFile.version,
      });
      setActiveFile(res.file);
      notify("Study note saved", "success");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to save note", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFolder = async (folderId) => {
    try {
      await studyApi.deleteFolder(folderId, false);
      await loadTopicTree();
      notify("Folder deleted", "success");
    } catch (err) {
      if (err?.response?.status === 409) {
        try {
          await studyApi.deleteFolder(folderId, true);
          await loadTopicTree();
          notify("Folder and contents deleted", "success");
          return;
        } catch (cascadeErr) {
          notify(
            cascadeErr?.response?.data?.message || "Failed to delete folder",
            "error",
          );
          return;
        }
      }
      notify(err?.response?.data?.message || "Failed to delete folder", "error");
    }
  };

  const handleDeleteFile = async (fileId) => {
    try {
      await studyApi.deleteFile(fileId);
      if (activeFile?._id === fileId) {
        setActiveFile(null);
        setEditorContent("");
      }
      await loadTopicTree();
      notify("File deleted", "success");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to delete file", "error");
    }
  };

  const handleToggleTopicCompleted = async () => {
    const nextCompleted = !currentTopicObj?.completed;
    try {
      await studyApi.updateProgress({
        category: selectedCategory,
        topicKey: selectedTopic,
        completed: nextCompleted,
      });
      await loadStudyWorkspace();
      notify(
        nextCompleted ? "Topic marked completed" : "Topic marked in progress",
        "success",
      );
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to update progress", "error");
    }
  };

  const handleRefreshAi = async () => {
    try {
      const mode = hasTeamSession ? "team" : "individual";
      const res = await studyApi.refreshRecommendations(mode);
      setRecommendation(res.recommendation || null);
      notify("AI roadmap refreshed", "success");
    } catch {
      notify("AI recommendations unavailable right now", "error");
    }
  };

  const handleCreateTeamAssignment = async (e) => {
    e.preventDefault();
    if (!assignmentForm.title.trim()) return;
    try {
      await studyApi.createTeamAssignment({
        title: assignmentForm.title.trim(),
        description: assignmentForm.description.trim(),
        category: selectedCategory,
        topicKey: selectedTopic,
        scope: assignmentForm.scope,
        targetMemberIds:
          assignmentForm.scope === "member" && assignmentForm.targetMemberId
            ? [assignmentForm.targetMemberId]
            : [],
      });
      setAssignmentForm({
        title: "",
        description: "",
        scope: "team",
        targetMemberId: "",
      });
      const updated = await studyApi.getTeamAssignments();
      setTeamData(updated);
      notify("Team study assignment created", "success");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to assign task", "error");
    }
  };

  const handleUpdateAssignmentStatus = async (assignmentId, status) => {
    try {
      await studyApi.updateTeamAssignmentStatus(assignmentId, status);
      const updated = await studyApi.getTeamAssignments();
      setTeamData(updated);
      notify("Assignment status updated", "success");
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to update status", "error");
    }
  };

  return (
    <div
      className={`min-h-screen flex ${
        isDarkMode ? "bg-[#0B0E11] text-[#E6E8E5]" : "bg-[#F4F6F5] text-[#0B0E11]"
      }`}
    >
      <div className="hidden lg:block fixed inset-y-0 left-0 z-40">
        <Sidebar isCollapsed={true} />
      </div>

      <main className="flex-1 lg:ml-20 p-4 sm:p-6 lg:p-10 space-y-6 min-w-0">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#17E1FF]">
              <AcademicCapIcon className="w-4 h-4" />
              <span>
                {hasTeamSession ? "Team Study Workspace" : "Individual Study Workspace"}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight mt-1">
              Study Dashboard
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/stats"
              className="px-4 py-2 rounded-xl border border-current/15 text-xs font-bold uppercase hover:border-[#17E1FF]"
            >
              DSA Stats
            </Link>
            <Link
              to="/study/dsa"
              className="px-4 py-2 rounded-xl bg-[#17E1FF] text-black text-xs font-bold uppercase"
            >
              DSA Visualizer
            </Link>
          </div>
        </header>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-sm opacity-60">
            Loading Study Workspace...
          </div>
        ) : (
          <>
            {/* Category Tabs */}
            <div className="flex flex-wrap gap-3">
              {categories.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className={`px-5 py-2.5 rounded-2xl text-sm font-bold border transition-all ${
                    selectedCategory === cat.key
                      ? "bg-[#17E1FF] text-black border-[#17E1FF]"
                      : isDarkMode
                        ? "bg-white/5 border-white/10 hover:border-white/25"
                        : "bg-white border-[#0B0E11]/15 hover:border-[#0B0E11]/30"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Topic Pills + Completion */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl border border-current/10 bg-white/5">
              <div className="flex flex-wrap gap-2">
                {(currentCategoryObj?.topics || []).map((topic) => (
                  <button
                    key={topic.key}
                    type="button"
                    onClick={() => setSelectedTopic(topic.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 ${
                      selectedTopic === topic.key
                        ? "bg-[#17E1FF]/20 border-[#17E1FF] text-[#17E1FF]"
                        : "border-current/15 opacity-75 hover:opacity-100"
                    }`}
                  >
                    {topic.completed && (
                      <CheckCircleIcon className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>{topic.label}</span>
                  </button>
                ))}
              </div>

              {currentTopicObj && (
                <button
                  type="button"
                  onClick={handleToggleTopicCompleted}
                  className={`px-4 py-1.5 rounded-xl text-xs font-bold border ${
                    currentTopicObj.completed
                      ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                      : "border-current/20 hover:border-[#17E1FF]"
                  }`}
                >
                  {currentTopicObj.completed ? "Completed" : "Mark Topic Completed"}
                </button>
              )}
            </div>

            {/* Files/Folders + Editor */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 rounded-2xl border border-current/10 p-5 space-y-4 bg-white/5">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-sm uppercase tracking-wider">
                    Private Study Files
                  </h2>
                  {currentFolderId && (
                    <button
                      type="button"
                      onClick={() => setCurrentFolderId(null)}
                      className="text-xs text-[#17E1FF] underline"
                    >
                      Back to Root
                    </button>
                  )}
                </div>

                <form onSubmit={handleCreateFolder} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="New folder..."
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-black/20 border border-current/15 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Create folder"
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20"
                  >
                    <FolderPlusIcon className="w-4 h-4" />
                  </button>
                </form>

                <form onSubmit={handleCreateFile} className="flex gap-2">
                  <input
                    type="text"
                    placeholder="New study note..."
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl bg-black/20 border border-current/15 text-xs outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Create file"
                    className="p-2 rounded-xl bg-[#17E1FF] text-black"
                  >
                    <PlusIcon className="w-4 h-4" />
                  </button>
                </form>

                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {visibleFolders.map((folder) => (
                    <div
                      key={folder._id}
                      className="flex items-center justify-between p-2.5 rounded-xl border border-current/10 hover:border-[#17E1FF]/40"
                    >
                      <button
                        type="button"
                        onClick={() => setCurrentFolderId(folder._id)}
                        className="flex items-center gap-2 text-xs font-semibold text-left flex-1"
                      >
                        <FolderIcon className="w-4 h-4 text-[#17E1FF]" />
                        <span>{folder.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(folder._id)}
                        aria-label={`Delete folder ${folder.name}`}
                        className="p-1 text-red-400 hover:text-red-300"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  ))}

                  {visibleFiles.map((file) => (
                    <div
                      key={file._id}
                      className={`flex items-center justify-between p-2.5 rounded-xl border ${
                        activeFile?._id === file._id
                          ? "border-[#17E1FF] bg-[#17E1FF]/10"
                          : "border-current/10"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenFile(file)}
                        className="flex items-center gap-2 text-xs font-semibold text-left flex-1"
                      >
                        <DocumentTextIcon className="w-4 h-4" />
                        <span>{file.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteFile(file._id)}
                        aria-label={`Delete file ${file.name}`}
                        className="p-1 text-red-400 hover:text-red-300"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  ))}

                  {visibleFolders.length === 0 && visibleFiles.length === 0 && (
                    <p className="text-xs opacity-60 py-4 text-center">
                      No folders or notes in this topic yet.
                    </p>
                  )}
                </div>
              </div>

              <div className="lg:col-span-8 rounded-2xl border border-current/10 p-5 flex flex-col gap-3 bg-white/5">
                {activeFile ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-base">{activeFile.name}</h3>
                        <p className="text-xs opacity-60">
                          Version {activeFile.version} · Private to your account
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleSaveFile}
                        className="px-4 py-2 rounded-xl bg-[#17E1FF] text-black text-xs font-bold uppercase disabled:opacity-50"
                      >
                        {saving ? "Saving..." : "Save Note"}
                      </button>
                    </div>
                    <textarea
                      value={editorContent}
                      onChange={(e) => setEditorContent(e.target.value)}
                      rows={14}
                      className="w-full p-4 rounded-xl bg-black/25 border border-current/15 font-mono text-sm outline-none"
                    />
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center py-20 text-sm opacity-60">
                    Select or create a study note to start editing.
                  </div>
                )}
              </div>
            </div>

            {/* AI Roadmap & Team Assignments */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-current/10 p-5 space-y-3 bg-white/5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SparklesIcon className="w-5 h-5 text-[#17E1FF]" />
                    <h2 className="font-bold text-sm uppercase tracking-wider">
                      AI Personalized Roadmap
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshAi}
                    className="px-3 py-1.5 rounded-lg border border-current/20 text-xs font-semibold hover:border-[#17E1FF]"
                  >
                    Refresh AI
                  </button>
                </div>
                <p className="text-xs opacity-75">
                  {recommendation?.summary ||
                    "Generate a personalized learning roadmap based on your completed topics."}
                </p>
                <div className="space-y-2">
                  {(recommendation?.roadmap || []).map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-current/10 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>{item.title}</span>
                        <span className="uppercase text-[#17E1FF]">
                          {item.priority}
                        </span>
                      </div>
                      <p className="opacity-70">{item.reason}</p>
                    </div>
                  ))}
                </div>
              </div>

              {hasTeamSession && (
                <div className="rounded-2xl border border-current/10 p-5 space-y-4 bg-white/5">
                  <div className="flex items-center gap-2">
                    <UserGroupIcon className="w-5 h-5 text-emerald-400" />
                    <h2 className="font-bold text-sm uppercase tracking-wider">
                      Team Study Assignments
                    </h2>
                  </div>

                  {teamData?.isAdmin && (
                    <form
                      onSubmit={handleCreateTeamAssignment}
                      className="space-y-2 p-3 rounded-xl border border-current/10"
                    >
                      <input
                        type="text"
                        placeholder="Assign study topic title..."
                        value={assignmentForm.title}
                        onChange={(e) =>
                          setAssignmentForm((p) => ({ ...p, title: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-lg bg-black/20 border border-current/15 text-xs outline-none"
                      />
                      <div className="flex gap-2">
                        <select
                          value={assignmentForm.scope}
                          onChange={(e) =>
                            setAssignmentForm((p) => ({ ...p, scope: e.target.value }))
                          }
                          className="px-3 py-2 rounded-lg bg-black/20 border border-current/15 text-xs"
                        >
                          <option value="team">Whole Team</option>
                          <option value="member">Specific Member</option>
                        </select>
                        {assignmentForm.scope === "member" && (
                          <select
                            value={assignmentForm.targetMemberId}
                            onChange={(e) =>
                              setAssignmentForm((p) => ({
                                ...p,
                                targetMemberId: e.target.value,
                              }))
                            }
                            className="flex-1 px-3 py-2 rounded-lg bg-black/20 border border-current/15 text-xs"
                          >
                            <option value="">Select member</option>
                            {(teamData.members || []).map((m) => (
                              <option key={m.memberId} value={m.memberId}>
                                {m.username}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-[#17E1FF] text-black text-xs font-bold uppercase"
                        >
                          Assign
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {(teamData?.assignments || []).map((a) => (
                      <div
                        key={a._id}
                        className="p-3 rounded-xl border border-current/10 text-xs space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold">{a.title}</span>
                          <span className="uppercase opacity-70">
                            {a.category} / {a.topicKey}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span>Status: {a.myStatus}</span>
                          <select
                            value={a.myStatus}
                            onChange={(e) =>
                              handleUpdateAssignmentStatus(a._id, e.target.value)
                            }
                            className="px-2 py-1 rounded bg-black/20 border border-current/15 text-xs"
                          >
                            <option value="assigned">Assigned</option>
                            <option value="in_progress">In Progress</option>
                            <option value="completed">Completed</option>
                          </select>
                        </div>
                        {teamData?.isAdmin && a.completionSummary && (
                          <p className="opacity-70">
                            Team Completion: {a.completionSummary.completed}/
                            {a.completionSummary.total}
                          </p>
                        )}
                      </div>
                    ))}
                    {(teamData?.assignments || []).length === 0 && (
                      <p className="text-xs opacity-60">No team assignments yet.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default StudyDashboard;
