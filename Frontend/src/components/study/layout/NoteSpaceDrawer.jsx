import { useCallback, useEffect, useState } from "react";
import { FileText, Folder, FolderPlus, Plus, Trash2, X } from "lucide-react";
import studyApi from "../../../services/studyApi";
import { notify } from "../../../lib/notify";

const NoteSpaceDrawer = ({ open, onClose }) => {
  const [category, setCategory] = useState("dsa");
  const [topicKey, setTopicKey] = useState("arrays");
  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [activeFile, setActiveFile] = useState(null);
  const [content, setContent] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [newFileName, setNewFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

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

  if (!open) return null;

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
      setActiveFile(res.file);
      setContent(res.file?.content || "");
      await loadTree();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to create note", "error");
    }
  };

  const handleSaveFile = async () => {
    if (!activeFile?._id) return;
    setSaving(true);
    try {
      await studyApi.updateFile(activeFile._id, { content });
      notify("Note saved", "success");
      await loadTree();
    } catch (err) {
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
      }
      await loadTree();
    } catch (err) {
      notify(err?.response?.data?.message || "Failed to delete note", "error");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/70"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label="NoteSpace"
        className="relative z-10 w-full max-w-xl h-full bg-[#0E0E10] border-l border-[#232326] text-[#F4F4F5] flex flex-col"
      >
        <div className="h-14 px-4 border-b border-[#232326] flex items-center justify-between">
          <h2 className="text-sm font-semibold">NoteSpace</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close NoteSpace"
            className="p-1.5 rounded-lg hover:bg-[#1C1C1F] text-[#A1A1AA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-[#232326] flex items-center gap-2 text-xs">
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
            className="px-2.5 py-1.5 rounded-lg bg-[#141416] border border-[#232326]"
          >
            <option value="dsa">DSA</option>
            <option value="system-design">System Design</option>
            <option value="languages">Languages</option>
          </select>
          <input
            aria-label="Note topic"
            value={topicKey}
            onChange={(e) => setTopicKey(e.target.value)}
            placeholder="Topic key"
            className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#141416] border border-[#232326]"
          />
        </div>

        <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 min-h-0">
          <div className="sm:col-span-5 border-r border-[#232326] p-3 space-y-3 overflow-y-auto">
            <form onSubmit={handleCreateFolder} className="flex gap-1.5">
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder..."
                className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-[#141416] border border-[#232326] text-xs"
              />
              <button
                type="submit"
                aria-label="Add folder"
                className="p-1.5 rounded-lg bg-[#1C1C1F] border border-[#232326] cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
              </button>
            </form>

            <form onSubmit={handleCreateFile} className="flex gap-1.5">
              <input
                value={newFileName}
                onChange={(e) => setNewFileName(e.target.value)}
                placeholder="New note..."
                className="flex-1 min-w-0 px-2.5 py-1 rounded-lg bg-[#141416] border border-[#232326] text-xs"
              />
              <button
                type="submit"
                aria-label="Add note"
                className="p-1.5 rounded-lg bg-[#2563EB] text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </form>

            {loading ? (
              <p className="text-xs text-[#71717A]">Loading notes...</p>
            ) : (
              <div className="space-y-1 text-xs">
                {folders.map((f) => (
                  <div
                    key={f._id}
                    className="px-2 py-1.5 rounded-lg text-[#A1A1AA] flex items-center gap-2"
                  >
                    <Folder className="w-3.5 h-3.5 text-[#EAB308]" />
                    <span className="truncate">{f.name}</span>
                  </div>
                ))}
                {files.map((file) => (
                  <div
                    key={file._id}
                    className={`px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer ${
                      activeFile?._id === file._id
                        ? "bg-[#1C1C1F] text-[#F4F4F5]"
                        : "text-[#A1A1AA] hover:bg-[#141416]"
                    }`}
                    onClick={() => {
                      setActiveFile(file);
                      setContent(file.content || "");
                    }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">{file.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteFile(file._id);
                      }}
                      aria-label={`Delete ${file.name}`}
                      className="text-[#71717A] hover:text-[#EF4444]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {folders.length === 0 && files.length === 0 && (
                  <p className="text-[#71717A] pt-2">No notes in this topic yet.</p>
                )}
              </div>
            )}
          </div>

          <div className="sm:col-span-7 p-3 flex flex-col gap-2 min-h-0">
            {activeFile ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold truncate">
                    {activeFile.name}
                  </span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveFile}
                    className="px-3 py-1 rounded-lg bg-[#2563EB] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                  >
                    {saving ? "Saving..." : "Save"}
                  </button>
                </div>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="flex-1 w-full p-3 rounded-lg bg-[#141416] border border-[#232326] text-xs font-mono text-[#F4F4F5] resize-none focus:outline-none"
                  placeholder="Write your notes here..."
                />
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-[#71717A]">
                Select or create a note to edit.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default NoteSpaceDrawer;
