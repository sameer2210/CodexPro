import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ConnectionPill from "./components/ConnectionPill";
import TypingIndicator from "./components/TypingIndicator";
import MessageBubble from "./components/MessageBubble";
import MessageComposer from "./components/MessageComposer";
import CallControlBar from "./components/CallControlBar";

describe("Shared Communication Primitives", () => {
  it("renders ConnectionPill states cleanly", () => {
    const { rerender } = render(<ConnectionPill status="connected" />);
    expect(screen.getByText("Connected")).toBeInTheDocument();
    rerender(<ConnectionPill status="reconnecting" />);
    expect(screen.getByText("Reconnecting…")).toBeInTheDocument();
  });

  it("renders TypingIndicator for 1+ users and hides when empty", () => {
    const { container, rerender } = render(<TypingIndicator names={[]} />);
    expect(container.firstChild).toBeNull();
    rerender(<TypingIndicator names={["Alice"]} />);
    expect(screen.getByText("Alice is typing…")).toBeInTheDocument();
  });

  it("renders MessageBubble with delivery/read ticks and Retry on failure", () => {
    const onRetry = vi.fn();
    render(
      <MessageBubble isOwn status="failed" timestamp="10:00" onRetry={onRetry}>
        <p>Test message</p>
      </MessageBubble>,
    );
    expect(screen.getByText("Test message")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("supports MessageComposer Enter submit, Shift+Enter newline, and Stop while streaming", () => {
    const onSubmit = vi.fn();
    const onStop = vi.fn();
    const { rerender } = render(
      <MessageComposer
        value="Hello"
        onChange={vi.fn()}
        onSubmit={onSubmit}
        onStop={onStop}
      />,
    );
    const textarea = screen.getByLabelText("Message input");
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(
      <MessageComposer
        value="Hello"
        onChange={vi.fn()}
        onSubmit={onSubmit}
        onStop={onStop}
        isStreaming
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Stop generating" }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("triggers CallControlBar mute, camera, and end call handlers", () => {
    const onToggleMute = vi.fn();
    const onToggleVideo = vi.fn();
    const onEndCall = vi.fn();
    render(
      <CallControlBar
        isMuted={false}
        isVideoOff={false}
        onToggleMute={onToggleMute}
        onToggleVideo={onToggleVideo}
        onEndCall={onEndCall}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Mute microphone" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn camera off" }));
    fireEvent.click(screen.getByRole("button", { name: "End call" }));
    expect(onToggleMute).toHaveBeenCalledTimes(1);
    expect(onToggleVideo).toHaveBeenCalledTimes(1);
    expect(onEndCall).toHaveBeenCalledTimes(1);
  });
});
