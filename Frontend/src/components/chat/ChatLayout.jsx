import React, { useState } from "react";
import { useChatController } from "../../services/chat/chatStore";
import ConversationListPanel from "./ConversationListPanel";
import ActiveConversationPanel from "./ActiveConversationPanel";
import NewChatModal from "./NewChatModal";
import GroupInfoDrawer from "./GroupInfoDrawer";

export default function ChatLayout() {
  const {
    actor,
    conversations,
    activeConversation,
    selectedId,
    selectConversation,
    messagesState,
    typingUsers,
    connectionStatus,
    loadingConversations,
    error,
    searchQuery,
    setSearchQuery,
    activeFilter,
    setActiveFilter,
    sendMessage,
    loadOlderMessages,
    refreshConversations,
    sendTyping,
  } = useChatController();

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const handleRetryMessage = (conversationId, msg) => {
    sendMessage(conversationId, msg.body, msg.clientMessageId);
  };

  const handleCreated = async (conversation) => {
    await refreshConversations();
    if (conversation?._id) {
      await selectConversation(conversation._id);
    }
  };

  return (
    <div className="flex h-full w-full bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] overflow-hidden font-sans">
      {/* Mobile: show list if no conversation selected; Desktop: always visible */}
      <div
        className={`${
          selectedId ? "hidden md:flex" : "flex"
        } w-full md:w-auto h-full`}
      >
        <ConversationListPanel
          conversations={conversations}
          selectedId={selectedId}
          onSelect={(id) => {
            setInfoOpen(false);
            selectConversation(id);
          }}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          onOpenNewChat={() => setNewChatOpen(true)}
          loading={loadingConversations}
          error={error}
          onRetryLoad={refreshConversations}
          connectionStatus={connectionStatus}
          actor={actor}
        />
      </div>

      {/* Mobile: show active panel when selectedId exists; Desktop: always visible */}
      <div
        className={`${
          selectedId ? "flex" : "hidden md:flex"
        } flex-1 min-w-0 h-full`}
      >
        <ActiveConversationPanel
          conversation={activeConversation}
          actor={actor}
          messagesState={messagesState}
          typingUsers={typingUsers}
          onSendMessage={sendMessage}
          onRetryMessage={handleRetryMessage}
          onLoadOlder={loadOlderMessages}
          onTyping={sendTyping}
          onBackMobile={() => selectConversation(null)}
          onToggleInfo={() => setInfoOpen((v) => !v)}
          connectionStatus={connectionStatus}
        />

        <GroupInfoDrawer
          isOpen={infoOpen}
          onClose={() => setInfoOpen(false)}
          conversation={activeConversation}
          actor={actor}
          onUpdated={refreshConversations}
        />
      </div>

      <NewChatModal
        isOpen={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        actor={actor}
        onCreated={handleCreated}
      />
    </div>
  );
}
