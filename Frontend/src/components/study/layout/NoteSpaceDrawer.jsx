import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Code2,
  FileText,
  Folder,
  FolderPlus,
  Heading2,
  ListTodo,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { MOTION_DURATION, MOTION_EASE } from "../../../lib/motion";
import { notify } from "../../../lib/notify";
import studyApi from "../../../services/studyApi";
import Badge from "../../ui/Badge";

const NoteSpaceDrawer = ({ open, onClose }) => {
  const [category, setCategory] = useState("dsa");
  const [topicKey, setTopicKey] = useState("arrays");
  const [searchQuery, setSearchQuery] = useState("");
  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [activeFile, setActiveFile] = useState(null);
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [newFileName, setNewFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState("idle"); // "idle" | "saving" | "saved"
  const editorRef = useRef(null);

  const loadTree = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const res = await studyApi.getTree({ category, topicKey });
      setFolders(res.folders || []);
      setFiles(res.files || []);
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to load notes", "error");
    } finally {
      setLoading(false);
    }
  }, [open, category, topicKey]);

  useEffect(() => {
    loadTree();
  }, [loadTree]);

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        String(f.name || "")
          .toLowerCase()
          .includes(q) ||
        String(f.content || "")
          .toLowerCase()
          .includes(q),
    );
  }, [files, searchQuery]);

  const recentFiles = useMemo(() => {
    return [...files]
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || 0).getTime() -
          new Date(a.updatedAt || a.createdAt || 0).getTime(),
      )
      .slice(0, 3);
  }, [files]);

  if (!open) return null;

  const isDirty = Boolean(activeFile && content !== savedContent);

  const handleSelectFile = (file) => {
    setActiveFile(file);
    const nextContent = file?.content || "";
    setContent(nextContent);
    setSavedContent(nextContent);
    setSaveStatus("idle");
  };

  const handleCreateFolder = async (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await studyApi.createFolder({
        name: newFolderName.trim(),
        category,
        topicKey,
      });
      setNewFolderName("");
      await loadTree();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to create folder", "error");
    }
  };

  const handleCreateFile = async (e) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    try {
      const res = await studyApi.createFile({
        name: newFileName.trim(),
        category,
        topicKey,
        content: "",
      });
      setNewFileName("");
      handleSelectFile(res.file);
      await loadTree();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to create note", "error");
    }
  };

  const handleSaveFile = async () => {
    if (!activeFile?._id) return;
    setSaving(true);
    setSaveStatus("saving");
    try {
      await studyApi.updateFile(activeFile._id, { content });
      setSavedContent(content);
      setSaveStatus("saved");
      notify("Note saved", "success");
      await loadTree();
    } catch (err) {
      setSaveStatus("idle");
      notify(err?.response?.data?.message || "Failed to save note", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFile = async (id) => {
    try {
      await studyApi.deleteFile(id);
      if (activeFile?._id === id) {
        setActiveFile(null);
        setContent("");
        setSavedContent("");
        setSaveStatus("idle");
      }
      await loadTree();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to delete note", "error");
    }
  };

  const insertSnippet = (snippet) => {
    const el = editorRef.current;
    if (!el) {
      setContent((prev) => `${prev}${prev ? "\n" : ""}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = `${content.slice(0, start)}${snippet}${content.slice(end)}`;
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <motion.div
        role="dialog"
        aria-label="NoteSpace"
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 24 }}
        transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE.primary }}
        className="relative z-10 w-full max-w-3xl h-full bg-[var(--cx-bg-canvas)] border-l border-[var(--cx-border-subtle)] text-[var(--cx-text-primary)] flex flex-col shadow-[var(--cx-shadow-float)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight">NoteSpace</h2>
              <Badge tone="sky">Study Notes</Badge>
            </div>
            <p className="text-[11px] text-[var(--cx-text-muted)] mt-0.5">
              Organize topic notes, code snippets, and revision checklists.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close NoteSpace"
            className="w-8 h-8 rounded-full border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] hover:bg-[var(--cx-bg-nav-hover)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category, Topic & Search Bar */}
        <div className="px-5 py-3 border-b border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Note category"
            value={category}
            onChange={(e) => {
              const nextCat = e.target.value;
              setCategory(nextCat);
              setTopicKey(
                nextCat === "dsa"
                  ? "arrays"
                  : nextCat === "system-design"
                    ? "scalability"
                    : "javascript",
              );
            }}
            className="h-9 px-3 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-[var(--cx-text-primary)] focus:outline-none focus:border-[var(--cx-border-strong)]"
          >
            <option value="dsa">DSA</option>
            <option value="system-design">System Design</option>
            <option value="languages">Languages</option>
          </select>

          <input
            aria-label="Note topic"
            value={topicKey}
            onChange={(e) => setTopicKey(e.target.value)}
            placeholder="Topic key (e.g. arrays)"
            className="h-9 w-36 sm:w-44 px-3 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-strong)]"
          />

          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-[var(--cx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search notes"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes..."
              className="w-full h-9 pl-8 pr-3 rounded-[10px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-strong)]"
            />
          </div>
        </div>

        {/* Workspace Split */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0">
          {/* Left Tree & Creation */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] p-4 space-y-4 overflow-y-auto">
            <div className="space-y-2">
              <form onSubmit={handleCreateFolder} className="flex gap-1.5">
                <input
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="New folder..."
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-[8px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                />
                <button
                  type="submit"
                  aria-label="Add folder"
                  className="h-8 px-2.5 rounded-[8px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)] transition-colors cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </form>

              <form onSubmit={handleCreateFile} className="flex gap-1.5">
                <input
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="New note title..."
                  className="flex-1 min-w-0 h-8 px-2.5 rounded-[8px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] focus:outline-none focus:border-[var(--cx-border-strong)]"
                />
                <button
                  type="submit"
                  aria-label="Add note"
                  className="h-8 px-2.5 rounded-[8px] bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>

            {/* Recently Updated Strip */}
            {!loading && recentFiles.length > 0 && !searchQuery && (
              <div className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--cx-text-muted)]">
                  Recently Updated
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {recentFiles.map((rf) => (
                    <button
                      key={`recent-${rf._id}`}
                      type="button"
                      onClick={() => handleSelectFile(rf)}
                      className="max-w-full truncate px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)] transition-colors cursor-pointer"
                    >
                      {rf.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Notes & Folders List */}
            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-8 rounded-[8px] bg-[var(--cx-bg-muted)] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-1 text-xs">
                {folders.map((f) => (
                  <div
                    key={f._id}
                    className="px-2.5 py-1.5 rounded-[8px] text-[var(--cx-text-secondary)] flex items-center gap-2"
                  >
                    <Folder className="w-3.5 h-3.5 text-[var(--cx-accent-amber)] shrink-0" />
                    <span className="truncate font-medium">{f.name}</span>
                  </div>
                ))}

                {filteredFiles.map((file) => {
                  const isSelected = activeFile?._id === file._id;
                  return (
                    <div
                      key={file._id}
                      className={`px-2.5 py-2 rounded-[10px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[var(--cx-bg-nav-active)] text-[var(--cx-text-primary)] font-medium"
                          : "text-[var(--cx-text-secondary)] hover:bg-[var(--cx-bg-nav-hover)] hover:text-[var(--cx-text-primary)]"
                      }`}
                      onClick={() => handleSelectFile(file)}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{file.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteFile(file._id);
                        }}
                        aria-label={`Delete ${file.name}`}
                        className="p-1 rounded hover:bg-red-500/10 text-[var(--cx-text-muted)] hover:text-[var(--cx-status-error)] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}

                {folders.length === 0 && filteredFiles.length === 0 && (
                  <div className="rounded-[12px] border border-dashed border-[var(--cx-border-default)] p-5 text-center mt-2">
                    <p className="text-xs text-[var(--cx-text-secondary)]">
                      {searchQuery
                        ? "No matching notes found."
                        : "No notes in this topic yet."}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Distraction-Free Editor */}
          <div className="md:col-span-7 p-4 flex flex-col gap-3 min-h-[280px] bg-[var(--cx-bg-canvas)]">
            {activeFile ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--cx-border-subtle)]">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold tracking-tight truncate">
                      {activeFile.name}
                    </h3>
                    <span className="text-[11px] text-[var(--cx-text-muted)] flex items-center gap-1 mt-0.5">
                      {saving || saveStatus === "saving" ? (
                        "Saving..."
                      ) : isDirty ? (
                        "Unsaved changes"
                      ) : saveStatus === "saved" ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-[var(--cx-status-success)]" />
                          Saved
                        </>
                      ) : (
                        `${category} · ${topicKey}`
                      )}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveFile}
                    className="h-8 px-4 rounded-full bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)] text-xs font-medium disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {saving ? "Saving..." : "Save"}
                  </button>
                </div>

                {/* Editor Toolbar */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => insertSnippet("\n## Heading\n")}
                    className="px-2.5 py-1 rounded-[8px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] text-[11px] font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Heading2 className="w-3.5 h-3.5" />
                    Heading
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet("\n```\n// code\n```\n")}
                    className="px-2.5 py-1 rounded-[8px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] text-[11px] font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    Code
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet("\n- [ ] Task item\n")}
                    className="px-2.5 py-1 rounded-[8px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)] text-[11px] font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ListTodo className="w-3.5 h-3.5" />
                    Checklist
                  </button>
                </div>

                <textarea
                  ref={editorRef}
                  aria-label="Note content"
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    if (saveStatus === "saved") setSaveStatus("idle");
                  }}
                  className="flex-1 w-full p-3.5 rounded-[12px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs sm:text-sm font-mono leading-relaxed text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] resize-none focus:outline-none focus:border-[var(--cx-border-strong)]"
                  placeholder="Write your notes, complexity analysis, or patterns here..."
                />
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-[var(--cx-border-subtle)] rounded-[14px]">
                <FileText className="w-8 h-8 text-[var(--cx-text-muted)] mb-2" />
                <p className="text-sm font-medium text-[var(--cx-text-primary)]">
                  Select or create a note to edit
                </p>
                <p className="text-xs text-[var(--cx-text-muted)] mt-1 max-w-xs">
                  Choose an existing note from the sidebar or add a new note title to start writing.
                </p>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default NoteSpaceDrawer;
