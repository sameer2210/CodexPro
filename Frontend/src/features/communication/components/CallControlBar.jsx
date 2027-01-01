import { Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";
import React from "react";

export default function CallControlBar({
  isMuted = false,
  isVideoOff = false,
  showVideoToggle = true,
  onToggleMute,
  onToggleVideo,
  onEndCall,
  extraControls = null,
  className = "",
}) {
  return (
    <div
      className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#18181B]/90 border border-white/15 backdrop-blur-md shadow-lg ${className}`}
    >
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
        className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
          isMuted
            ? "bg-red-500 text-white"
            : "bg-white/10 text-white hover:bg-white/20"
        }`}
      >
        {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
      </button>

      {showVideoToggle && (
        <button
          type="button"
          onClick={onToggleVideo}
          aria-label={isVideoOff ? "Turn camera on" : "Turn camera off"}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isVideoOff
              ? "bg-red-500 text-white"
              : "bg-white/10 text-white hover:bg-white/20"
          }`}
        >
          {isVideoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>
      )}

      {extraControls}

      <button
        type="button"
        onClick={onEndCall}
        aria-label="End call"
        className="h-11 px-5 rounded-full bg-red-600 hover:bg-red-700 text-white font-medium text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
      >
        <PhoneOff className="w-4 h-4" />
        <span className="hidden sm:inline">End</span>
      </button>
    </div>
  );
}
