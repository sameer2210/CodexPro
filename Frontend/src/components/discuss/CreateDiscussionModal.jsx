import React, { useEffect, useRef, useState } from "react";
import { Loader2, MessageSquarePlus, Send } from "lucide-react";
import axiosClient from "../../utils/axiosClient";
import { useToast } from "../../hooks/useToast";
import Modal from "../ui/Modal";
import Button from "../ui/Button";

const TITLE_MAX_LENGTH = 120;
const CONTENT_MAX_LENGTH = 4000;

const INITIAL_FORM = {
  title: "",
  content: "",
  community: "global",
  tags: "",
};

const CreateDiscussionModal = ({ isOpen, onClose, onDiscussionCreated }) => {
  const { showToast } = useToast();
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const titleInputRef = useRef(null);
  const previousFocusRef = useRef(null);

  // Save trigger focus and focus title input when opening; restore focus on close
  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement;
      setFormError("");
      const timer = setTimeout(() => {
        titleInputRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
    if (
      previousFocusRef.current &&
      typeof previousFocusRef.current.focus === "function"
    ) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
    return undefined;
  }, [isOpen]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (formError) setFormError("");
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSafeClose = () => {
    if (isSubmitting) return;
    setFormError("");
    onClose?.();
  };

  const canSubmit =
    !isSubmitting &&
    formData.title.trim().length > 0 &&
    formData.content.trim().length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedTitle = formData.title.trim();
    const trimmedContent = formData.content.trim();

    if (!trimmedTitle || !trimmedContent) {
      const msg = "Title and description are required.";
      setFormError(msg);
      showToast(msg, "error");
      return;
    }

    setIsSubmitting(true);
    setFormError("");

    try {
      const tagsArray = formData.tags
        ? formData.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean)
            .slice(0, 8)
        : [];

      const response = await axiosClient.post("/discussions", {
        title: trimmedTitle,
        content: trimmedContent,
        community: formData.community,
        tags: tagsArray,
      });

      showToast("Discussion created successfully", "success");
      onDiscussionCreated?.(response.data.discussion);
      setFormData(INITIAL_FORM);
      onClose?.();
    } catch (error) {
      const msg =
        error?.response?.data?.message || "Failed to create discussion";
      setFormError(msg);
      showToast(msg, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleSafeClose}
      title="Create New Discussion"
      subtitle="Ask a question, share an approach, or start a conversation with the CodeX community."
      ariaLabel="Create New Discussion"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-[12px] border border-[#EF4444]/35 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs text-[var(--cx-status-error)]"
          >
            {formError}
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="discussion-title"
              className="text-xs font-semibold text-[var(--cx-text-primary)]"
            >
              Title <span className="text-[var(--cx-status-error)]">*</span>
            </label>
            <span className="text-[11px] font-mono text-[var(--cx-text-muted)]">
              {formData.title.length}/{TITLE_MAX_LENGTH}
            </span>
          </div>
          <input
            ref={titleInputRef}
            type="text"
            id="discussion-title"
            name="title"
            value={formData.title}
            onChange={handleChange}
            maxLength={TITLE_MAX_LENGTH}
            disabled={isSubmitting}
            placeholder="e.g. How to optimize DP state transitions for Tree Diameter?"
            className="w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)] transition-colors disabled:opacity-60"
            required
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="discussion-content"
              className="text-xs font-semibold text-[var(--cx-text-primary)]"
            >
              Description <span className="text-[var(--cx-status-error)]">*</span>
            </label>
            <span className="text-[11px] font-mono text-[var(--cx-text-muted)]">
              {formData.content.length}/{CONTENT_MAX_LENGTH}
            </span>
          </div>
          <textarea
            id="discussion-content"
            name="content"
            value={formData.content}
            onChange={handleChange}
            maxLength={CONTENT_MAX_LENGTH}
            disabled={isSubmitting}
            placeholder="Share context, constraints, your current approach, or code snippets..."
            rows={6}
            className="w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs leading-relaxed text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)] transition-colors resize-y min-h-[132px] disabled:opacity-60"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="discussion-community"
              className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
            >
              Community
            </label>
            <select
              id="discussion-community"
              name="community"
              value={formData.community}
              onChange={handleChange}
              disabled={isSubmitting}
              className="w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] outline-none focus:border-[var(--cx-border-strong)] transition-colors disabled:opacity-60"
            >
              <option value="global">Global</option>
              <option value="dsa">DSA</option>
              <option value="india">India</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="discussion-tags"
              className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
            >
              Tags{" "}
              <span className="font-normal text-[var(--cx-text-muted)]">
                (comma separated)
              </span>
            </label>
            <input
              type="text"
              id="discussion-tags"
              name="tags"
              value={formData.tags}
              onChange={handleChange}
              disabled={isSubmitting}
              placeholder="algorithms, trees, dynamic-programming"
              className="w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)] transition-colors disabled:opacity-60"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--cx-border-subtle)] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <span className="text-[11px] text-[var(--cx-text-muted)] inline-flex items-center gap-1.5">
            <MessageSquarePlus className="w-3.5 h-3.5" />
            Visible to the selected CodeX community
          </span>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSafeClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!canSubmit}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5 mr-1.5" />
                  Create Discussion
                </>
              )}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default CreateDiscussionModal;
