import React from "react";
import Modal from "./Modal";
import Button from "./Button";

const ConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = "Are you sure?",
  description = "",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  isLoading = false,
  danger = false,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title={title}
    subtitle={description}
    maxWidthClass="max-w-md"
  >
    <div className="flex items-center justify-end gap-2.5 pt-2">
      <Button variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
        {cancelLabel}
      </Button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={isLoading}
        className={`h-9 px-5 rounded-full text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer ${
          danger
            ? "bg-[var(--cx-status-error)] text-white hover:opacity-90"
            : "bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] hover:bg-[var(--cx-cta-hover-bg)]"
        }`}
      >
        {isLoading ? "Processing..." : confirmLabel}
      </button>
    </div>
  </Modal>
);

export { ConfirmModal };
export default ConfirmModal;
