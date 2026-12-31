import {
  ChatBubbleLeftRightIcon,
  PaperAirplaneIcon,
  SignalIcon,
  SignalSlashIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { getSocket } from "../../utils/socket";
import AppShell from "../layout/AppShell";
import Badge from "../ui/Badge";
import Button from "../ui/Button";

// --- BUILT-IN SOUND SYNTHESIZER ---
const playSound = (type) => {
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioCtx.createOscillator();
  const gainNode = audioCtx.createGain();
  oscillator.connect(gainNode);
  gainNode.connect(audioCtx.destination);
  if (type === "send") {
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(400, audioCtx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(
      800,
      audioCtx.currentTime + 0.1,
    );
    gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(
      0.001,
      audioCtx.currentTime + 0.1,
    );
    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.1);
  } else if (type === "receive") {
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(600, audioCtx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(
      300,
      audioCtx.currentTime + 0.2,
    );
    gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(
      0.001,
      audioCtx.currentTime + 0.2,
    );
    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.2);
  }
};

const PLACEHOLDERS = [
  "Ask me why the chicken crossed the road...",
  "Summoning digital demons...",
  "Type something intelligent (or don't)...",
  "Calculating the meaning of life...",
  "Beep boop? Beep boop!",
];

const QUICK_PROMPTS = [
  "Reset my password",
  "Invite a new team member",
  "Billing and invoices help",
  "Report a bug in a project",
  "Best practices for code review",
];

const Help = () => {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 0,
      sender: "bot",
      text: "Hello, human! I am the AI of CodeX. How can I help you today?",
      seed: "bot-start",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const idRef = useRef(1);
  const [placeholder, setPlaceholder] = useState(PLACEHOLDERS[0]);

  const cyclePlaceholder = () => {
    const random =
      PLACEHOLDERS[Math.floor(Math.random() * PLACEHOLDERS.length)];
    setPlaceholder(random);
  };

  useEffect(() => {
    const s = getSocket();
    if (!s) {
      setConnected(false);
      return;
    }

    setSocket(s);
    setConnected(s.connected);

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onAiResponse = (data) => {
      playSound("receive");
      const text =
        data?.response || data?.message || JSON.stringify(data || "");
      setMessages((m) => [
        ...m,
        {
          id: idRef.current++,
          sender: "bot",
          text,
          seed: Math.random().toString(),
        },
      ]);
      setSending(false);
    };

    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    s.on("ai-response", onAiResponse);

    return () => {
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.off("ai-response", onAiResponse);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  // Mock response if socket is not connected for demo purposes
  const handleSend = () => {
    const text = input.trim();
    if (!text) return;

    playSound("send");
    setMessages((m) => [
      ...m,
      {
        id: idRef.current++,
        sender: "user",
        text,
        seed: "user",
      },
    ]);
    setInput("");
    setSending(true);
    cyclePlaceholder();

    if (socket && connected) {
      socket.emit("ai-message", text);
    } else {
      // Simulation for when backend is offline
      setTimeout(() => {
        playSound("receive");
        setMessages((m) => [
          ...m,
          {
            id: idRef.current++,
            sender: "bot",
            text: `I'm currently in offline demo mode since I can't reach the server. You said: "${text}". Try running the backend server!`,
            seed: Math.random().toString(),
          },
        ]);
        setSending(false);
      }, 1500);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleQuickPrompt = (prompt) => {
    setInput(prompt);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <AppShell
      eyebrow="Help Center"
      title="Support & Guidance"
      subtitle="Ask questions, troubleshoot issues, and get quick answers from the CodeX assistant."
      maxWidthClass="max-w-5xl"
      actions={
        <Badge
          variant={connected ? "lime" : "error"}
          className="inline-flex items-center gap-1.5 px-3 py-1.5"
        >
          {connected ? (
            <SignalIcon className="w-3.5 h-3.5" />
          ) : (
            <SignalSlashIcon className="w-3.5 h-3.5" />
          )}
          {connected ? "System Online" : "System Offline"}
        </Badge>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Quick Prompts */}
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => handleQuickPrompt(prompt)}
              className="px-3.5 py-1.5 rounded-full text-xs font-medium tracking-wide transition-colors border bg-[var(--cx-bg-canvas-muted)] border-[var(--cx-border-subtle)] text-[var(--cx-text-secondary)] hover:bg-[var(--cx-bg-nav-hover)] hover:text-[var(--cx-text-primary)]"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Messages Area */}
        <div className="rounded-[20px] border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas-muted)] p-4 sm:p-6 h-[56vh] overflow-y-auto custom-scrollbar">
          <div className="flex flex-col gap-5">
            {messages.map((m) => (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                key={m.id}
                className={`flex items-end gap-3 ${
                  m.sender === "user" ? "flex-row-reverse" : ""
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-full flex-shrink-0 border overflow-hidden ${
                    m.sender === "user"
                      ? "border-[var(--cx-border-strong)] bg-[var(--cx-accent-lime)]"
                      : "border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas)]"
                  }`}
                >
                  <img
                    src={`https://api.dicebear.com/9.x/bottts-neutral/svg?seed=${m.sender === "user" ? "Felix" : m.seed}`}
                    alt="avatar"
                    className="w-full h-full"
                  />
                </div>

                <div
                  className={`max-w-[80%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                    m.sender === "user"
                      ? "bg-[var(--cx-accent-lime)] text-[#0E0E10] font-medium rounded-br-md border border-black/10"
                      : "bg-[var(--cx-bg-canvas)] text-[var(--cx-text-primary)] border border-[var(--cx-border-subtle)] rounded-bl-md shadow-[var(--cx-shadow-xs)]"
                  }`}
                >
                  {m.text}
                </div>
              </motion.div>
            ))}

            {/* Typing Indicator */}
            {sending && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex items-end gap-3"
              >
                <div className="w-9 h-9 rounded-full flex-shrink-0 border border-[var(--cx-border-subtle)] bg-[var(--cx-bg-canvas)] overflow-hidden">
                  <img
                    src="https://api.dicebear.com/9.x/bottts-neutral/svg?seed=thinking"
                    alt="thinking"
                    className="w-full h-full"
                  />
                </div>
                <div className="px-4 py-3.5 rounded-2xl rounded-bl-md bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-subtle)] flex gap-1.5">
                  <motion.div
                    animate={{ y: [0, -4, 0] }}
                    transition={{ repeat: Infinity, duration: 0.6, delay: 0 }}
                    className="w-1.5 h-1.5 rounded-full bg-[var(--cx-text-muted)]"
                  />
                  <motion.div
                    animate={{ y: [0, -4, 0] }}
                    transition={{ repeat: Infinity, duration: 0.6, delay: 0.2 }}
                    className="w-1.5 h-1.5 rounded-full bg-[var(--cx-text-muted)]"
                  />
                  <motion.div
                    animate={{ y: [0, -4, 0] }}
                    transition={{ repeat: Infinity, duration: 0.6, delay: 0.4 }}
                    className="w-1.5 h-1.5 rounded-full bg-[var(--cx-text-muted)]"
                  />
                </div>
              </motion.div>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area */}
        <div className="p-2 rounded-[16px] bg-[var(--cx-bg-canvas)] border border-[var(--cx-border-default)] focus-within:border-[var(--cx-border-strong)] shadow-[var(--cx-shadow-xs)] flex items-center gap-2 transition-colors">
          <div className="p-2.5 rounded-xl bg-[var(--cx-accent-sky-soft)] text-[var(--cx-text-primary)]">
            <SparklesIcon className="w-5 h-5" />
          </div>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={cyclePlaceholder}
            placeholder={placeholder}
            rows={1}
            className="flex-1 bg-transparent border-none outline-none resize-none py-2.5 px-2 text-sm text-[var(--cx-text-primary)] placeholder:text-[var(--cx-text-muted)]"
          />
          <Button
            variant="primary"
            size="md"
            onClick={handleSend}
            disabled={sending}
            aria-label="Send message"
            className="px-3.5"
          >
            <PaperAirplaneIcon className="w-4 h-4 -rotate-45" />
          </Button>
        </div>
      </div>
    </AppShell>
  );
};

export default Help;
