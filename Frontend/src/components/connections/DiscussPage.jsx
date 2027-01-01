import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import axiosClient from "../../utils/axiosClient";
import { useToast } from "../../hooks/useToast";
import { useSelector } from "react-redux";
import {
  getValidAcademyToken,
  getValidTeamToken,
} from "../../api/authTokens";
import { useAuth } from "../../context/AuthContext";
import { initializeSocket, getSocket } from "../../utils/socket";

import Chat from "../../components/discuss/Chat";

// Components
import CommunityDiscovery from "../../components/discuss/CommunityDiscovery";
import DiscussHeader from "../../components/discuss/DiscussHeader";
import DiscussionCard from "../../components/discuss/DiscussionCard";
import DiscussSidebar from "../../components/discuss/DiscussSidebar";
import CreateDiscussionModal from "../../components/discuss/CreateDiscussionModal";
import ArenaLayout from "../arena/layout/ArenaLayout";
import AppShell from "../layout/AppShell";
import Button from "../ui/Button";
import Card from "../ui/Card";
import EmptyState from "../ui/EmptyState";
import LoadingSpinner from "../ui/LoadingSpinner";

const DiscussPage = ({ layoutMode = "default" }) => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user: reduxUser, isAuthenticated: reduxIsAuth, token: reduxToken } =
    useSelector((state) => state.auth);
  const { user: academyUser, isAuthenticated: academyAuth } = useAuth();
  const isAuthenticated = Boolean(
    reduxIsAuth || academyAuth || getValidAcademyToken() || getValidTeamToken(),
  );
  const user = academyUser || reduxUser;
  const token = reduxToken || getValidAcademyToken() || getValidTeamToken();

  // State for discussions
  const [discussions, setDiscussions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // State for filters and pagination
  const [selectedCommunity, setSelectedCommunity] = useState("all");
  const [sortBy, setSortBy] = useState("trending");
  const [searchQuery, setSearchQuery] = useState("");

  // State for create discussion modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Initialize socket connection
  const [socketConnected, setSocketConnected] = React.useState(false);

  useEffect(() => {
    if (!isAuthenticated || !token) return;
    const socket = initializeSocket(token);
    if (!socket) return;

    const handleConnect = () => setSocketConnected(true);
    const handleDisconnect = () => setSocketConnected(false);
    const handleConnectError = () => setSocketConnected(false);

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
    };
  }, [token, isAuthenticated]);

  // Socket event handlers
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleNewDiscussion = (discussion) => {
      setDiscussions((prev) => [discussion, ...prev]);
    };

    const handleUpdateDiscussion = (updatedDiscussion) => {
      setDiscussions((prev) =>
        prev.map((d) =>
          d._id === updatedDiscussion._id ? updatedDiscussion : d,
        ),
      );
    };

    const handleDeleteDiscussion = ({ discussionId }) => {
      setDiscussions((prev) => prev.filter((d) => d._id !== discussionId));
    };

    const handleNewComment = (comment) => {
      setDiscussions((prev) =>
        prev.map((d) => {
          if (d._id === comment.discussion) {
            return { ...d, commentCount: (d.commentCount || 0) + 1 };
          }
          return d;
        }),
      );
    };

    const handleUpdateComment = () => {};

    const handleDeleteComment = ({ discussionId }) => {
      setDiscussions((prev) =>
        prev.map((d) => {
          if (d._id === discussionId) {
            return { ...d, commentCount: (d.commentCount || 1) - 1 };
          }
          return d;
        }),
      );
    };

    const handleDiscussionVoted = ({ discussionId, upvotes, downvotes }) => {
      setDiscussions((prev) =>
        prev.map((d) => {
          if (d._id === discussionId) {
            return { ...d, upvotes, downvotes };
          }
          return d;
        }),
      );
    };

    socket.on("new-discussion", handleNewDiscussion);
    socket.on("discussion-updated", handleUpdateDiscussion);
    socket.on("discussion-deleted", handleDeleteDiscussion);
    socket.on("new-comment", handleNewComment);
    socket.on("comment-updated", handleUpdateComment);
    socket.on("comment-deleted", handleDeleteComment);
    socket.on("discussion-voted", handleDiscussionVoted);

    return () => {
      socket.off("new-discussion", handleNewDiscussion);
      socket.off("discussion-updated", handleUpdateDiscussion);
      socket.off("discussion-deleted", handleDeleteDiscussion);
      socket.off("new-comment", handleNewComment);
      socket.off("comment-updated", handleUpdateComment);
      socket.off("comment-deleted", handleDeleteComment);
      socket.off("discussion-voted", handleDiscussionVoted);
    };
  }, [token]);

  // Fetch discussions based on filters
  const isFetchingRef = React.useRef(false);

  useEffect(() => {
    console.log("useEffect triggered: selectedCommunity, sortBy, searchQuery", {
      selectedCommunity,
      sortBy,
      searchQuery,
    });

    if (isFetchingRef.current) {
      console.log("Fetch in progress, skipping new fetch");
      return;
    }

    let isMounted = true;
    let controller = new AbortController();

    const fetchDiscussions = async () => {
      if (!isMounted) return;

      isFetchingRef.current = true;
      setLoading(true);
      setError(null);

      try {
        // Build query parameters
        const params = new URLSearchParams();
        params.append("sortBy", sortBy);

        if (selectedCommunity && selectedCommunity !== "all") {
          params.append("community", selectedCommunity);
        }

        if (searchQuery) {
          params.append("search", searchQuery);
        }

        const response = await axiosClient.get(
          `/discussions?${params.toString()}`,
          {
            signal: controller.signal,
          },
        );

        if (!isMounted) return;

        setDiscussions(response.data.discussions);
      } catch (error) {
        if (!isMounted) return;

        // Don't show error for aborted requests (component unmounted)
        if (error.name === "AbortError") {
          return;
        }

        console.error("Error fetching discussions:", error);
        setError("Failed to load discussions. Please try again.");
        // Removed showToast from dependency and call to avoid re-render loops
        // showToast('Failed to load discussions', 'error');
      } finally {
        if (isMounted) {
          setLoading(false);
          isFetchingRef.current = false;
        }
      }
    };

    fetchDiscussions();

    return () => {
      isMounted = false;
      controller.abort();
      isFetchingRef.current = false;
    };
  }, [selectedCommunity, sortBy, searchQuery]);

  // Reset page when filters change
  useEffect(() => {
    // Pagination removed, no page state reset needed
  }, [selectedCommunity, sortBy, searchQuery]);

  // Handle community change
  const handleCommunityChange = (community) => {
    setSelectedCommunity(community);
  };

  // Pagination removed, so remove handleLoadMore

  // Handle discussion creation
  const handleDiscussionCreated = (newDiscussion) => {
    setDiscussions((prev) => {
      // Avoid duplicate discussions
      if (prev.some((d) => d._id === newDiscussion._id)) {
        console.log(
          "Duplicate discussion creation prevented:",
          newDiscussion._id,
        );
        return prev;
      }
      console.log("Adding new discussion:", newDiscussion._id);
      return [newDiscussion, ...prev];
    });
    // Optionally trigger a re-fetch to sync with backend
    console.log("Triggering discussions re-fetch after creation");
    setTimeout(() => {
      setSelectedCommunity(selectedCommunity); // Trigger useEffect to re-fetch
    }, 1000);
  };

  // Socket event handlers
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const handleNewDiscussion = (discussion) => {
      setDiscussions((prev) => {
        if (prev.some((d) => d._id === discussion._id)) {
          console.log(
            "Duplicate discussion from socket prevented:",
            discussion._id,
          );
          return prev;
        }
        console.log("Adding new discussion from socket:", discussion._id);
        return [discussion, ...prev];
      });
    };

    const handleUpdateDiscussion = (updatedDiscussion) => {
      setDiscussions((prev) =>
        prev.map((d) =>
          d._id === updatedDiscussion._id ? updatedDiscussion : d,
        ),
      );
    };

    const handleDeleteDiscussion = ({ discussionId }) => {
      setDiscussions((prev) => prev.filter((d) => d._id !== discussionId));
    };

    const handleNewComment = (comment) => {
      setDiscussions((prev) =>
        prev.map((d) => {
          if (d._id === comment.discussion) {
            return { ...d, commentCount: (d.commentCount || 0) + 1 };
          }
          return d;
        }),
      );
    };

    const handleUpdateComment = () => {};

    const handleDeleteComment = ({ discussionId }) => {
      setDiscussions((prev) =>
        prev.map((d) => {
          if (d._id === discussionId) {
            return { ...d, commentCount: (d.commentCount || 1) - 1 };
          }
          return d;
        }),
      );
    };

    const handleDiscussionVoted = ({ discussionId, upvotes, downvotes }) => {
      setDiscussions((prev) =>
        prev.map((d) => {
          if (d._id === discussionId) {
            return { ...d, upvotes, downvotes };
          }
          return d;
        }),
      );
    };

    socket.on("new-discussion", handleNewDiscussion);
    socket.on("discussion-updated", handleUpdateDiscussion);
    socket.on("discussion-deleted", handleDeleteDiscussion);
    socket.on("new-comment", handleNewComment);
    socket.on("comment-updated", handleUpdateComment);
    socket.on("comment-deleted", handleDeleteComment);
    socket.on("discussion-voted", handleDiscussionVoted);

    return () => {
      socket.off("new-discussion", handleNewDiscussion);
      socket.off("discussion-updated", handleUpdateDiscussion);
      socket.off("discussion-deleted", handleDeleteDiscussion);
      socket.off("new-comment", handleNewComment);
      socket.off("comment-updated", handleUpdateComment);
      socket.off("comment-deleted", handleDeleteComment);
      socket.off("discussion-voted", handleDiscussionVoted);
    };
  }, [token]);

  // Delete discussion handler
  const handleDeleteDiscussion = async (discussionId) => {
    try {
      await axiosClient.delete(`/discussions/${discussionId}`);
      setDiscussions((prev) => prev.filter((d) => d._id !== discussionId));
      showToast("Discussion deleted successfully", "success");
    } catch (error) {
      console.error("Error deleting discussion:", error);
      showToast(
        error.response?.data?.message || "Failed to delete discussion",
        "error",
      );
    }
  };

  const renderShell = (openMobileSidebar = null) => (
    <AppShell
      eyebrow="Community"
      title="Discussions & Live Chat"
      subtitle="Share problem-solving approaches, interview experiences, and collaborate with peers."
      maxWidthClass="max-w-7xl"
      hideSidebar={layoutMode === "arena"}
      onOpenMobileSidebar={openMobileSidebar}
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={() => navigate("/")}
        >
          Back to Home
        </Button>
      }
    >
      <div className="flex flex-col md:flex-row gap-6">
        {/* Sidebar */}
        <div className="md:w-1/4 lg:w-1/5">
          <DiscussSidebar
            selectedCommunity={selectedCommunity}
            onCommunityChange={handleCommunityChange}
            sortBy={sortBy}
            onSortChange={setSortBy}
          />
        </div>

        {/* Main content */}
        <div className="md:w-3/4 lg:w-4/5 space-y-4">
          <DiscussHeader
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            sortBy={sortBy}
            setSortBy={setSortBy}
            selectedCommunity={selectedCommunity}
            onCreateClick={() => {
              if (!isAuthenticated) {
                showToast("Please log in to create a discussion", "warning");
                navigate("/login");
                return;
              }
              setIsCreateModalOpen(true);
            }}
          />

          {/* Discussions list */}
          {selectedCommunity !== "Live Chat" && (
            <>
              {loading ? (
                <div className="flex justify-center items-center h-64">
                  <LoadingSpinner />
                </div>
              ) : error ? (
                <Card className="p-4 border-[var(--cx-status-error)]/40 bg-red-500/10 text-[var(--cx-status-error)] text-sm">
                  {error}
                </Card>
              ) : discussions.length === 0 ? (
                <EmptyState
                  title="No discussions found"
                  description={
                    searchQuery
                      ? "No discussions match your search criteria."
                      : selectedCommunity !== "all"
                        ? `Be the first to start a discussion in the ${selectedCommunity} community!`
                        : "Be the first to start a discussion!"
                  }
                  action={
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => {
                        if (!isAuthenticated) {
                          showToast(
                            "Please log in to create a discussion",
                            "warning",
                          );
                          navigate("/login");
                          return;
                        }
                        setIsCreateModalOpen(true);
                      }}
                    >
                      Start a Discussion
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {discussions.map((discussion) => (
                    <DiscussionCard
                      key={discussion._id}
                      discussion={discussion}
                      currentUserId={user?._id}
                      onDelete={handleDeleteDiscussion}
                      onSelect={() => navigate(`/discuss/${discussion._id}`)}
                    />
                  ))}
                </div>
              )}
            </>
          )}
          {/* Real-time Chat Section */}
          {selectedCommunity === "Live Chat" && (
            <Card className="p-5 mt-4">
              <h2 className="text-lg font-semibold mb-4 text-[var(--cx-text-primary)]">
                Real-time Chat
              </h2>
              <Chat
                discussionId={selectedCommunity}
                socketConnected={socketConnected}
              />
            </Card>
          )}

          {/* Community User Discovery */}
          <CommunityDiscovery />
        </div>
      </div>

      {/* Create discussion modal */}
      <CreateDiscussionModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onDiscussionCreated={handleDiscussionCreated}
      />
    </AppShell>
  );

  if (layoutMode === "arena") {
    return (
      <ArenaLayout>
        {({ openMobileSidebar }) => renderShell(openMobileSidebar)}
      </ArenaLayout>
    );
  }

  return renderShell();
};

export default DiscussPage;
