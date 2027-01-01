import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Mail,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAppDispatch } from "../../store/hooks";
import { createProject } from "../../store/slices/projectSlice";
import { notify } from "../../lib/notify";
import collabApi from "../../services/collabApi";
import AppShell from "../layout/AppShell";
import Modal from "../ui/Modal";
import Button from "../ui/Button";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getInitials = (firstName, lastName, email) => {
  const parts = [firstName, lastName].filter(Boolean);
  if (parts.length > 0) {
    return parts
      .map((part) => part.trim()[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }
  return (email || "?").trim().slice(0, 2).toUpperCase();
};

const formatDisplayName = (person) => {
  const full = [person?.firstName, person?.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  return full || person?.emailId || "CodeX User";
};

const UserAvatar = ({ person, sizeClass = "w-8 h-8 text-[11px]" }) => {
  if (person?.profileImage) {
    return (
      <img
        src={person.profileImage}
        alt={formatDisplayName(person)}
        className={`${sizeClass} rounded-full object-cover border border-[var(--cx-border-default)] shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-full bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] flex items-center justify-center font-semibold text-[var(--cx-text-primary)] shrink-0`}
      aria-hidden="true"
    >
      {getInitials(person?.firstName, person?.lastName, person?.emailId)}
    </div>
  );
};

const CreateProject = () => {
  const [spaceName, setSpaceName] = useState("");
  const [description, setDescription] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [friends, setFriends] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selectedInvitees, setSelectedInvitees] = useState([]);
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inviteSummary, setInviteSummary] = useState(null);

  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Load accepted friends for quick invite suggestions
  useEffect(() => {
    let active = true;
    collabApi
      .listFriends()
      .then((res) => {
        if (!active) return;
        const accepted = Array.isArray(res?.accepted) ? res.accepted : [];
        setFriends(
          accepted
            .map((entry) => entry?.peer)
            .filter(Boolean)
            .map((peer) => ({ ...peer, isFriend: true })),
        );
      })
      .catch(() => {
        // Non-blocking: search and email invitations still work
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced user search
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError("");
      setIsSearching(false);
      return;
    }

    let active = true;
    setIsSearching(true);
    setSearchError("");

    const timer = setTimeout(async () => {
      try {
        const res = await collabApi.searchUsers(trimmed);
        if (!active) return;
        const users = Array.isArray(res?.users) ? res.users : [];
        setSearchResults(
          users.map((u) => ({
            ...u,
            isFriend: u?.relation?.status === "accepted",
          })),
        );
      } catch (err) {
        if (!active) return;
        setSearchError(
          err?.response?.data?.message || "Failed to search CodeX users",
        );
        setSearchResults([]);
      } finally {
        if (active) setIsSearching(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const selectedKeys = useMemo(() => {
    const keys = new Set();
    for (const item of selectedInvitees) {
      if (item._id) keys.add(`id:${String(item._id)}`);
      if (item.emailId) keys.add(`email:${item.emailId.toLowerCase()}`);
    }
    return keys;
  }, [selectedInvitees]);

  const isSelected = (person) => {
    if (person?._id && selectedKeys.has(`id:${String(person._id)}`)) return true;
    if (
      person?.emailId &&
      selectedKeys.has(`email:${person.emailId.toLowerCase()}`)
    ) {
      return true;
    }
    return false;
  };

  const handleAddInvitee = (person) => {
    if (!person || isSelected(person)) return;
    setFormError("");
    setSelectedInvitees((prev) => [...prev, person]);
  };

  const handleAddByEmail = () => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!EMAIL_REGEX.test(normalized)) {
      setFormError("Enter a valid email address to invite.");
      return;
    }
    if (selectedKeys.has(`email:${normalized}`)) {
      setFormError("This person is already selected.");
      return;
    }
    setFormError("");
    setSelectedInvitees((prev) => [
      ...prev,
      {
        emailId: normalized,
        firstName: "",
        lastName: "",
        isEmailOnly: true,
      },
    ]);
    setSearchQuery("");
  };

  const handleRemoveInvitee = (target) => {
    setSelectedInvitees((prev) =>
      prev.filter((item) => {
        if (target._id && item._id) {
          return String(item._id) !== String(target._id);
        }
        return (
          (item.emailId || "").toLowerCase() !==
          (target.emailId || "").toLowerCase()
        );
      }),
    );
  };

  const canInviteTypedEmail = useMemo(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmed)) return false;
    return !selectedKeys.has(`email:${trimmed}`);
  }, [searchQuery, selectedKeys]);

  const displayedCandidates = useMemo(() => {
    if (searchQuery.trim().length >= 2) return searchResults;
    return friends.slice(0, 6);
  }, [searchQuery, searchResults, friends]);

  const handleClose = () => {
    if (isSubmitting) return;
    navigate("/dashboard");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = spaceName.trim();
    if (!trimmedName) {
      setFormError("Collaboration space name is required.");
      return;
    }

    setFormError("");
    setInviteSummary(null);
    setIsSubmitting(true);

    try {
      const createdProject = await dispatch(
        createProject({ projectName: trimmedName }),
      ).unwrap();

      const projectId = createdProject?._id || createdProject?.id;
      if (!projectId) {
        throw new Error("Workspace was created without a valid project ID.");
      }

      const roomRes = await collabApi.ensureProjectRoom(projectId);
      const roomId = roomRes?.room?._id;
      if (!roomId) {
        throw new Error("Unable to initialize the collaboration room.");
      }

      if (!isMountedRef.current) return;

      if (selectedInvitees.length === 0) {
        notify.success("Collaboration space created");
        navigate(`/collab/${roomId}`);
        return;
      }

      const results = await Promise.allSettled(
        selectedInvitees.map(async (invitee) => {
          const payload =
            invitee.isFriend && invitee._id
              ? { inviteeUserId: invitee._id }
              : { inviteeEmail: invitee.emailId };
          await collabApi.createInvitation(roomId, payload);
          return invitee;
        }),
      );

      if (!isMountedRef.current) return;

      const succeeded = [];
      const failed = [];

      results.forEach((result, idx) => {
        const invitee = selectedInvitees[idx];
        if (result.status === "fulfilled") {
          succeeded.push(invitee);
        } else {
          const reason =
            result.reason?.response?.data?.message ||
            result.reason?.message ||
            "Failed to send invitation";
          failed.push({ invitee, reason });
        }
      });

      if (failed.length === 0) {
        notify.success(
          `Collaboration space created and ${succeeded.length} invitation${succeeded.length === 1 ? "" : "s"} sent`,
        );
        navigate(`/collab/${roomId}`);
        return;
      }

      setInviteSummary({
        roomId,
        succeededCount: succeeded.length,
        failed,
      });
      notify.error(
        `Space created, but ${failed.length} invitation${failed.length === 1 ? "" : "s"} could not be sent.`,
      );
    } catch (err) {
      if (!isMountedRef.current) return;
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to create collaboration space";
      setFormError(msg);
      notify.error(msg);
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <AppShell
      eyebrow="Collaboration"
      title="Create Collaboration Space"
      subtitle="Start a shared space, invite people, and collaborate in real time."
      showHeaderUtilities={false}
      maxWidthClass="max-w-4xl"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={handleClose}
          disabled={isSubmitting}
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
          Back to Dashboard
        </Button>
      }
    >
      <div className="min-h-[52vh] flex items-center justify-center rounded-[20px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)]/40 p-8 text-center">
        <div className="max-w-md space-y-3">
          <div className="mx-auto w-11 h-11 rounded-2xl bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] flex items-center justify-center">
            <Users className="w-5 h-5 text-[var(--cx-text-primary)]" />
          </div>
          <h2 className="text-base font-semibold text-[var(--cx-text-primary)]">
            Collaboration Space Setup
          </h2>
          <p className="text-xs text-[var(--cx-text-secondary)]">
            Use the popup card to name your space, select collaborators, and send invitations.
          </p>
        </div>
      </div>

      <Modal
        isOpen
        onClose={handleClose}
        title="Create Collaboration Space"
        subtitle="Name your shared workspace, invite collaborators, and launch right into live coding."
        ariaLabel="Create Collaboration Space"
        maxWidthClass="max-w-2xl"
      >
        {inviteSummary ? (
          <div className="space-y-4">
            <div
              role="alert"
              className="rounded-[14px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] p-4 space-y-2.5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--cx-text-primary)]">
                <Sparkles className="w-4 h-4 text-[var(--cx-accent-lime)]" />
                Collaboration space created with partial invitation failures
              </div>
              <p className="text-xs text-[var(--cx-text-secondary)]">
                {inviteSummary.succeededCount > 0
                  ? `${inviteSummary.succeededCount} invitation${inviteSummary.succeededCount === 1 ? "" : "s"} sent successfully. `
                  : ""}
                The following {inviteSummary.failed.length} invitation
                {inviteSummary.failed.length === 1 ? "" : "s"} could not be delivered:
              </p>
              <ul className="space-y-1.5 pt-1">
                {inviteSummary.failed.map(({ invitee, reason }, idx) => (
                  <li
                    key={`${invitee._id || invitee.emailId || idx}`}
                    className="text-xs rounded-[10px] border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-[var(--cx-status-error)] flex items-center justify-between gap-3"
                  >
                    <span className="font-medium truncate">
                      {formatDisplayName(invitee)}
                    </span>
                    <span className="text-[11px] shrink-0">{reason}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <Button variant="outline" size="sm" onClick={handleClose}>
                Back to Dashboard
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate(`/collab/${inviteSummary.roomId}`)}
              >
                Enter Collaboration Space
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {formError && (
              <div
                role="alert"
                className="rounded-[12px] border border-[#EF4444]/35 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs text-[var(--cx-status-error)]"
              >
                {formError}
              </div>
            )}

            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="collab-space-name"
                  className="block text-xs font-semibold text-[var(--cx-text-primary)] mb-1.5"
                >
                  Collaboration Space Name
                </label>
                <input
                  id="collab-space-name"
                  type="text"
                  value={spaceName}
                  onChange={(e) => {
                    setSpaceName(e.target.value);
                    if (formError) setFormError("");
                  }}
                  placeholder="e.g. Graph Algorithms Pairing, Interview Prep Pod"
                  maxLength={100}
                  disabled={isSubmitting}
                  className="w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)] transition-colors"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="collab-space-description"
                  className="block text-xs font-semibold text-[var(--cx-text-secondary)] mb-1.5"
                >
                  Description{" "}
                  <span className="font-normal text-[var(--cx-text-muted)]">
                    (Optional)
                  </span>
                </label>
                <textarea
                  id="collab-space-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What are you building or practicing together?"
                  rows={2}
                  maxLength={280}
                  disabled={isSubmitting}
                  className="w-full px-3.5 py-2.5 rounded-[12px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)] transition-colors resize-none"
                />
              </div>
            </div>

            {/* Invite People */}
            <div className="space-y-3 pt-1 border-t border-[var(--cx-border-subtle)]">
              <div className="flex items-center justify-between gap-2 pt-2">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--cx-text-primary)] flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5" />
                    Invite People
                  </h3>
                  <p className="text-[11px] text-[var(--cx-text-secondary)] mt-0.5">
                    Search CodeX users by name or email, or pick from your friends.
                  </p>
                </div>
                {selectedInvitees.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-[var(--cx-text-primary)]">
                    {selectedInvitees.length} selected
                  </span>
                )}
              </div>

              {/* Search Input */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[var(--cx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && canInviteTypedEmail) {
                        e.preventDefault();
                        handleAddByEmail();
                      }
                    }}
                    placeholder="Search by name or email..."
                    aria-label="Search CodeX users by name or email"
                    disabled={isSubmitting}
                    className="w-full pl-9 pr-3 py-2 rounded-[11px] bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] outline-none focus:border-[var(--cx-border-strong)] transition-colors"
                  />
                </div>
                {canInviteTypedEmail && (
                  <button
                    type="button"
                    onClick={handleAddByEmail}
                    disabled={isSubmitting}
                    className="px-3 py-2 rounded-[11px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-surface)] hover:bg-[var(--cx-bg-elevated)] text-xs font-medium text-[var(--cx-text-primary)] transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Add Email
                  </button>
                )}
              </div>

              {/* Selected Participants */}
              {selectedInvitees.length > 0 && (
                <div
                  className="flex flex-wrap gap-1.5"
                  aria-label="Selected participants"
                >
                  {selectedInvitees.map((person) => {
                    const label = formatDisplayName(person);
                    return (
                      <span
                        key={person._id || person.emailId}
                        className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-full bg-[var(--cx-bg-surface)] border border-[var(--cx-border-default)] text-xs text-[var(--cx-text-primary)]"
                      >
                        <UserAvatar person={person} sizeClass="w-5 h-5 text-[9px]" />
                        <span className="max-w-[160px] truncate font-medium">
                          {label}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveInvitee(person)}
                          disabled={isSubmitting}
                          aria-label={`Remove ${label}`}
                          className="p-0.5 rounded-full hover:bg-[var(--cx-bg-elevated)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] transition-colors cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Search / Friend Results */}
              <div className="rounded-[12px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-surface)]/70 max-h-48 overflow-y-auto divide-y divide-[var(--cx-border-subtle)]">
                {isSearching ? (
                  <div className="py-5 flex items-center justify-center gap-2 text-xs text-[var(--cx-text-secondary)]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Searching CodeX users...
                  </div>
                ) : searchError ? (
                  <div className="py-4 px-3 text-xs text-[var(--cx-status-error)]">
                    {searchError}
                  </div>
                ) : displayedCandidates.length === 0 ? (
                  <div className="py-4 px-3 text-xs text-[var(--cx-text-secondary)] text-center">
                    {searchQuery.trim().length >= 2
                      ? "No matching CodeX users found. You can still invite by entering a valid email above."
                      : "Type at least 2 characters to search users, or enter an email address."}
                  </div>
                ) : (
                  displayedCandidates.map((person) => {
                    const alreadyAdded = isSelected(person);
                    const name = formatDisplayName(person);
                    return (
                      <div
                        key={person._id || person.emailId}
                        className="px-3 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--cx-bg-elevated)]/60 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar person={person} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs font-medium text-[var(--cx-text-primary)] truncate">
                                {name}
                              </p>
                              {person.isFriend && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-default)] text-[var(--cx-text-secondary)] shrink-0">
                                  Friend
                                </span>
                              )}
                            </div>
                            {person.emailId && (
                              <p className="text-[11px] text-[var(--cx-text-secondary)] truncate">
                                {person.emailId}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            alreadyAdded
                              ? handleRemoveInvitee(person)
                              : handleAddInvitee(person)
                          }
                          disabled={isSubmitting}
                          aria-label={
                            alreadyAdded ? `Remove ${name}` : `Select ${name}`
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                            alreadyAdded
                              ? "bg-[var(--cx-accent-lime)] text-black"
                              : "border border-[var(--cx-border-default)] bg-[var(--cx-bg-elevated)] text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)]"
                          }`}
                        >
                          {alreadyAdded ? (
                            <>
                              <Check className="w-3 h-3" />
                              Selected
                            </>
                          ) : (
                            "Add"
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isSubmitting || !spaceName.trim()}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Creating Space...
                  </>
                ) : selectedInvitees.length > 0 ? (
                  <>
                    Create Space & Send Invitations
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </>
                ) : (
                  <>
                    Create Collaboration Space
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
};

export default CreateProject;
