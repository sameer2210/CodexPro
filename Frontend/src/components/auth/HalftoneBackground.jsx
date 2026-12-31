import { useEffect, useRef, useState } from "react";
import {
  HALFTONE_PALETTE,
  VIDEO_SRC,
  VideoHalftoneRenderer,
} from "./halftoneRenderer";

/**
 * Full-viewport Loopsii-inspired halftone background driven by the original
 * footer-dual.mp4 (4-column RGB + depth/alpha mask) video asset.
 * Synchronizes canvas rendering to decoded video frames via
 * requestVideoFrameCallback (with requestAnimationFrame fallback), keeps the
 * <video> compositor-active (opacity: 0.02, 2x2px), pauses when hidden,
 * respects prefers-reduced-motion, and cleans up all resources on unmount.
 */
const HalftoneBackground = () => {
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const [canvasUnavailable, setCanvasUnavailable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return undefined;

    let ctx = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }

    if (!ctx) {
      setCanvasUnavailable(true);
      return undefined;
    }

    const renderer = new VideoHalftoneRenderer();
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;

    const reducedMotionQuery =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    const supportsRVFC = typeof video.requestVideoFrameCallback === "function";

    let isReducedMotion = Boolean(reducedMotionQuery?.matches);
    let rafId = null;
    let rvfcId = null;
    let lastTimestamp = null;
    let elapsedSec = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const pointer = { x: -9999, y: -9999, active: false };

    const safePlayVideo = () => {
      if (isReducedMotion || document.visibilityState === "hidden") return;
      if (video.paused === false) return;
      const playPromise = video.play?.();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          /* retry on canplay or first pointer interaction */
        });
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderer.render(ctx, video, width, height, pointer, elapsedSec, isReducedMotion);
    };

    const onVideoFrame = (now) => {
      if (document.visibilityState === "hidden" || isReducedMotion) {
        rvfcId = null;
        return;
      }
      if (lastTimestamp !== null) {
        elapsedSec += Math.min(0.1, (now - lastTimestamp) / 1000);
      }
      lastTimestamp = now;
      renderer.render(ctx, video, width, height, pointer, elapsedSec, false);
      rvfcId = video.requestVideoFrameCallback(onVideoFrame);
    };

    const tickRAF = (timestamp) => {
      if (document.visibilityState === "hidden" || isReducedMotion) {
        lastTimestamp = null;
        rafId = null;
        return;
      }

      if (lastTimestamp !== null) {
        elapsedSec += Math.min(0.1, (timestamp - lastTimestamp) / 1000);
      }
      lastTimestamp = timestamp;

      if (video.readyState >= 2 && video.paused) {
        safePlayVideo();
      }

      renderer.render(ctx, video, width, height, pointer, elapsedSec, false);
      rafId = window.requestAnimationFrame(tickRAF);
    };

    const startLoop = () => {
      lastTimestamp = null;
      if (isReducedMotion) {
        video.pause?.();
        renderer.render(ctx, video, width, height, pointer, 0, true);
        return;
      }

      safePlayVideo();

      if (supportsRVFC) {
        if (rvfcId === null) {
          rvfcId = video.requestVideoFrameCallback(onVideoFrame);
        }
      }
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tickRAF);
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (rvfcId !== null && typeof video.cancelVideoFrameCallback === "function") {
        video.cancelVideoFrameCallback(rvfcId);
        rvfcId = null;
      }
      video.pause?.();
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleMotionChange = (e) => {
      isReducedMotion = e.matches;
      stopLoop();
      startLoop();
    };

    const handlePointerMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    const handleVideoReady = () => {
      safePlayVideo();
      renderer.render(ctx, video, width, height, pointer, elapsedSec, isReducedMotion);
    };

    const handleFirstGesture = () => {
      safePlayVideo();
    };

    resize();
    startLoop();

    video.addEventListener("loadeddata", handleVideoReady);
    video.addEventListener("canplay", handleVideoReady);
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("pointerdown", handleFirstGesture, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    reducedMotionQuery?.addEventListener?.("change", handleMotionChange);

    return () => {
      stopLoop();
      video.removeEventListener("loadeddata", handleVideoReady);
      video.removeEventListener("canplay", handleVideoReady);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("pointerdown", handleFirstGesture);
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedMotionQuery?.removeEventListener?.("change", handleMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none"
      style={{ backgroundColor: HALFTONE_PALETTE.periwinkle }}
    >
      <video
        ref={videoRef}
        src={VIDEO_SRC}
        muted
        loop
        playsInline
        autoPlay
        preload="auto"
        data-testid="halftone-video"
        style={{
          position: "fixed",
          left: 0,
          top: 0,
          width: "4px",
          height: "4px",
          opacity: 0.01,
          zIndex: 20,
          pointerEvents: "none",
        }}
      />
      {!canvasUnavailable && (
        <canvas
          ref={canvasRef}
          data-testid="halftone-canvas"
          className="block w-full h-full relative z-10"
        />
      )}
    </div>
  );
};

export default HalftoneBackground;
