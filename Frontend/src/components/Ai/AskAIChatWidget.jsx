import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import { apiFetch } from "../../api/config";
import { getAcademyToken, getTeamToken } from "../../api/authTokens";

const QUICK_PROMPTS = [
  "Explain two-pointer vs sliding window",
  "How do I structure a system design answer?",
  "Help me debug time limit exceeded",
];

const extractSseChunkText = (payload) => {
  if (!payload || payload.trim() === "[DONE]") return "";
  const trimmed = payload.trim();
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      return (
        parsed?.text ||
        parsed?.delta ||
        parsed?.candidates?.[0]?.content?.parts?.[0]?.text ||
        ""
      );
    } catch {
      return payload;
    }
  }
  return payload;
};

const AskAIChatWidget = ({ isOpen, onOpen, onClose, initialPrompt = "" }) => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const abortControllerRef = useRef(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => textareaRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    if (initialPrompt && isOpen) {
      setInput(initialPrompt);
    }
  }, [initialPrompt, isOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const stopStreaming = () => {
    requestSeqRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((m, idx) =>
        idx === prev.length - 1 ? { ...m, streaming: false } : m,
      ),
    );
  };

  const handleNewChat = () => {
    stopStreaming();
    setMessages([]);
    setErrorMsg(null);
    setLastFailedPrompt(null);
  };

  const sendPrompt = async (rawText, { isRetry = false } = {}) => {
    const text = (rawText ?? input).trim();
    if (!text || isStreaming) return;

    const userMsg = { role: "user", parts: [{ text }] };
    const nextMessages = isRetry ? messages : [...messages, userMsg];
    if (!isRetry) {
      setMessages(nextMessages);
      setInput("");
    }
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setIsStreaming(true);

    const hasToken = Boolean(getAcademyToken() || getTeamToken());
    if (!hasToken) {
      setErrorMsg("Please sign in to use CodeX AI.");
      setLastFailedPrompt(text);
      setIsStreaming(false);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const reqSeq = ++requestSeqRef.current;

    try {
      const response = await apiFetch("/ai/chat", {
        method: "POST",
        signal: controller.signal,
        body: JSON.stringify({ messages: nextMessages }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || `Request failed (${response.status})`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        const data = await response.json();
        const reply =
          data?.reply || data?.message || data?.text || "Response received.";
        setMessages((prev) => [
          ...prev,
          { role: "model", parts: [{ text: reply }] },
        ]);
        setIsStreaming(false);
        return;
      }

      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let firstChunk = true;

      setMessages((prev) => [
        ...prev,
        { role: "model", parts: [{ text: "" }], streaming: true },
      ]);

      const appendChunk = (chunkText) => {
        if (!chunkText || reqSeq !== requestSeqRef.current) return;
        setMessages((prev) => {
          const copy = [...prev];
          const last = copy[copy.length - 1];
          if (last && last.role === "model") {
            copy[copy.length - 1] = {
              ...last,
              parts: [
                {
                  text: (firstChunk ? "" : last.parts[0].text) + chunkText,
                },
              ],
            };
          }
          return copy;
        });
        firstChunk = false;
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        for (const evt of events) {
          for (const line of evt.split("\n")) {
            if (!line.startsWith("data: ")) continue;
            const payload = line.slice(6).replace(/\r$/, "");
            if (payload.trim() === "[DONE]") break;
            appendChunk(extractSseChunkText(payload));
          }
        }
      }

      if (buffer.trim()) {
        for (const line of buffer.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6).replace(/\r$/, "");
          if (payload.trim() !== "[DONE]") {
            appendChunk(extractSseChunkText(payload));
          }
        }
      }

      setMessages((prev) =>
        prev.map((m, idx) =>
          idx === prev.length - 1 ? { ...m, streaming: false } : m,
        ),
      );
    } catch (err) {
      if (err?.name !== "AbortError") {
        setErrorMsg(err?.message || "Failed to connect to CodeX AI.");
        setLastFailedPrompt(text);
        setMessages((prev) =>
          prev.filter(
            (m, idx) =>
              !(idx === prev.length - 1 && m.role === "model" && !m.parts?.[0]?.text),
          ),
        );
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendPrompt();
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label="Ask CodeX AI"
        title="Ask CodeX AI (⌘J)"
        className="fixed bottom-6 right-6 z-40 h-[44px] min-w-[54px] px-4 rounded-full bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-default)] shadow-[var(--cx-shadow-float)] text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] hover:border-[var(--cx-border-strong)] inline-flex items-center justify-center gap-1.5 text-[14px] font-medium leading-[18px] transition-all cursor-pointer"
      >
        <Sparkles className="w-4 h-4 text-[var(--cx-text-primary)]" />
        <span className="hidden sm:inline">Ask AI</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Ask CodeX AI"
      className="fixed bottom-4 right-4 z-40 w-[404px] h-[440px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-32px)] max-sm:inset-0 max-sm:w-auto max-sm:h-auto max-sm:max-w-none max-sm:max-h-none max-sm:rounded-none max-sm:border-0 rounded-[16px] bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-default)] shadow-[var(--cx-shadow-float)] flex flex-col overflow-hidden font-sans"
    >
      {/* Header Toolbar */}
      <div className="h-12 px-3.5 border-b border-[var(--cx-border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[var(--cx-accent-lime)] text-[#0E0E10] flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <span className="text-sm font-semibold text-[var(--cx-text-primary)]">
            Ask CodeX
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleNewChat}
            title="New chat"
            aria-label="New chat"
            className="p-1.5 rounded-[8px] text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <Link
            to="/doubt-ai"
            title="Open full Doubt AI"
            aria-label="Open full Doubt AI"
            className="p-1.5 rounded-[8px] text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)]"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            title="Hide chat"
            aria-label="Hide chat"
            className="p-1.5 rounded-[8px] text-[var(--cx-text-muted)] hover:text-[var(--cx-text-primary)] hover:bg-[var(--cx-hover-bg)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Messages / Empty State */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center gap-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--cx-text-primary)]">
                How can CodeX help?
              </h3>
              <p className="text-xs text-[var(--cx-text-muted)] mt-1">
                Ask about algorithms, debugging, or system design.
              </p>
            </div>
            <div className="space-y-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendPrompt(prompt)}
                  className="w-full text-left px-3 py-2 rounded-[10px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)] hover:bg-[var(--cx-hover-bg)] text-xs font-medium text-[var(--cx-text-secondary)] hover:text-[var(--cx-text-primary)] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-[14px] text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === "user"
                    ? "bg-[var(--cx-accent-lime)] text-[#0E0E10] font-medium"
                    : "bg-[var(--cx-bg-elevated)] border border-[var(--cx-border-subtle)] text-[var(--cx-text-primary)]"
                }`}
              >
                {msg.parts?.[0]?.text || (msg.streaming ? "Thinking…" : "")}
              </div>
            </div>
          ))
        )}
        {errorMsg && (
          <div className="px-3 py-2 rounded-[10px] border border-red-500/30 bg-red-500/10 text-xs text-[var(--cx-status-error)] flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            {lastFailedPrompt && (
              <button
                type="button"
                onClick={() => sendPrompt(lastFailedPrompt, { isRetry: true })}
                className="px-2 py-0.5 rounded bg-red-500/20 hover:bg-red-500/30 font-medium shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 border-t border-[var(--cx-border-subtle)] bg-[var(--cx-bg-elevated)]">
        <div className="flex items-end gap-2 rounded-[12px] border border-[var(--cx-border-default)] bg-[var(--cx-bg-canvas)] px-3 py-2 focus-within:border-[var(--cx-border-strong)]">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask CodeX anything"
            rows={1}
            disabled={isStreaming}
            className="flex-1 bg-transparent border-none outline-none resize-none text-[16px] leading-6 text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)] max-h-24 disabled:opacity-60"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              aria-label="Stop generating"
              title="Stop generating"
              className="p-2 rounded-[8px] bg-[var(--cx-status-error)] text-white cursor-pointer shrink-0"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => sendPrompt()}
              disabled={!input.trim()}
              aria-label="Send message"
              className="p-2 rounded-[8px] bg-[var(--cx-cta-bg)] text-[var(--cx-cta-text)] disabled:opacity-40 cursor-pointer transition-opacity shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};

export default AskAIChatWidget;
