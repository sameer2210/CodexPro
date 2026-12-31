/**
 * Original Loopsii footer-dual.mp4 video-to-halftone canvas renderer.
 *
 * Asset layout (3400227 bytes, 4-column packed sprite + mask):
 *   Col 1 [0.00..0.25]: Left character RGB
 *   Col 2 [0.25..0.50]: Left character grayscale alpha/depth mask
 *   Col 3 [0.50..0.75]: Right character RGB
 *   Col 4 [0.75..1.00]: Right character grayscale alpha/depth mask
 *
 * Samples the offscreen video frame on a fixed dot-matrix grid and quantizes
 * masked foreground pixels into Loopsii's sage/peach/cream palette.
 */

export const HALFTONE_PALETTE = {
  periwinkle: "#B2CCF6",
  dotBlue: "#9CBBF0",
  sage: "#8AA88E",
  peach: "#F5B59C",
  cream: "#EEF2F0",
};

export const VIDEO_SRC = "/video/footer-dual.mp4";

export class VideoHalftoneRenderer {
  constructor() {
    this.sampleW = 480;
    this.sampleH = 270;
    this.offCanvas = document.createElement("canvas");
    this.offCanvas.width = this.sampleW;
    this.offCanvas.height = this.sampleH;
    this.offCtx = this.offCanvas.getContext("2d", { willReadFrequently: true });
    this.hasVideoFrame = false;
  }

  /**
   * Renders one frame of the periwinkle dot-matrix background and, when video
   * frames are ready, both quantized characters from footer-dual.mp4.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {HTMLVideoElement|null} video
   * @param {number} width - CSS pixel width
   * @param {number} height - CSS pixel height
   * @param {{ x: number, y: number, active: boolean }} pointer
   * @param {number} timeSec
   * @param {boolean} reducedMotion
   */
  render(ctx, video, width, height, pointer, timeSec, reducedMotion = false) {
    // 1. Clear previous frame & fill base periwinkle
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = HALFTONE_PALETTE.periwinkle;
    ctx.fillRect(0, 0, width, height);

    const isMobile = width < 640;
    const isTablet = width >= 640 && width < 1024;
    const gridStep = isMobile ? 10 : 8;
    const bgDotRadius = isMobile ? 1.15 : 1.25;

    // 2. Uniformly spaced periwinkle-blue background dot matrix
    ctx.fillStyle = HALFTONE_PALETTE.dotBlue;
    ctx.beginPath();
    for (let y = gridStep * 0.5; y < height; y += gridStep) {
      for (let x = gridStep * 0.5; x < width; x += gridStep) {
        ctx.moveTo(x + bgDotRadius, y);
        ctx.arc(x, y, bgDotRadius, 0, Math.PI * 2);
      }
    }
    ctx.fill();

    // Protect mobile usability: keep only dotted periwinkle background <640px
    if (isMobile) return;

    // 3. Draw current video frame to offscreen sampler if ready
    if (
      video &&
      video.readyState >= 2 &&
      video.videoWidth > 0 &&
      video.videoHeight > 0 &&
      this.offCtx
    ) {
      this.offCtx.drawImage(video, 0, 0, this.sampleW, this.sampleH);
      this.hasVideoFrame = true;
    }

    if (!this.hasVideoFrame || !this.offCtx) return;

    const frameData = this.offCtx.getImageData(0, 0, this.sampleW, this.sampleH).data;

    // Character destination boxes flanking the centered auth card
    const charH = isTablet ? Math.min(height * 0.52, 420) : Math.min(height * 0.68, 560);
    // Each column in the 4-col video has ~0.44 aspect ratio (16:9 / 4)
    const charW = charH * 0.46;
    const marginX = isTablet ? 8 : Math.max(20, width * 0.045);
    const destY = (height - charH) * 0.52;

    // Left character: RGB col 0 [0..0.25], Mask col 1 [0.25..0.50]
    this._drawQuantizedColumn(ctx, frameData, {
      rgbColOffset: 0,
      maskColOffset: 0.25,
      colWidthFrac: 0.25,
      destX: marginX,
      destY,
      destW: charW,
      destH: charH,
      gridStep,
      pointer,
      timeSec,
      reducedMotion,
    });

    // Right character: RGB col 2 [0.50..0.75], Mask col 3 [0.75..1.00]
    this._drawQuantizedColumn(ctx, frameData, {
      rgbColOffset: 0.5,
      maskColOffset: 0.75,
      colWidthFrac: 0.25,
      destX: width - marginX - charW,
      destY,
      destW: charW,
      destH: charH,
      gridStep,
      pointer,
      timeSec,
      reducedMotion,
    });
  }

  _drawQuantizedColumn(ctx, frameData, opts) {
    const {
      rgbColOffset,
      maskColOffset,
      colWidthFrac,
      destX,
      destY,
      destW,
      destH,
      gridStep,
      pointer,
      timeSec,
      reducedMotion,
    } = opts;

    const startX = Math.floor(destX / gridStep) * gridStep + gridStep * 0.5;
    const startY = Math.floor(destY / gridStep) * gridStep + gridStep * 0.5;
    const endX = destX + destW;
    const endY = destY + destH;

    const cellSize = gridStep * 0.86;
    const halfCell = cellSize * 0.5;

    for (let gy = startY; gy < endY; gy += gridStep) {
      const v = (gy - destY) / destH;
      const srcY = Math.min(this.sampleH - 1, Math.max(0, Math.floor(v * this.sampleH)));

      for (let gx = startX; gx < endX; gx += gridStep) {
        const uRaw = (gx - destX) / destW;
        // Inset by 2% from column boundaries to prevent adjacent RGB/mask column bleed
        const u = 0.02 + uRaw * 0.96;
        const rgbX = Math.min(
          this.sampleW - 1,
          Math.max(0, Math.floor((rgbColOffset + u * colWidthFrac) * this.sampleW)),
        );
        const maskX = Math.min(
          this.sampleW - 1,
          Math.max(0, Math.floor((maskColOffset + u * colWidthFrac) * this.sampleW)),
        );

        const mIdx = (srcY * this.sampleW + maskX) * 4;
        const maskVal = frameData[mIdx]; // grayscale depth/alpha mask (0 = bg, 255 = fg)
        if (maskVal < 40) continue;

        const rIdx = (srcY * this.sampleW + rgbX) * 4;
        const r = frameData[rIdx];
        const b = frameData[rIdx + 2];

        // Use grayscale depth value to subtly modulate cell scale for 3D volume
        const depthFactor = 0.72 + 0.28 * (maskVal / 255);
        const scaledCell = cellSize * depthFactor;
        const halfScaled = scaledCell * 0.5;

        // Pointer-reactive subtle fluid displacement (matches Loopsii footer interaction)
        let drawX = gx;
        let drawY = gy;
        if (!reducedMotion && pointer?.active) {
          const dx = gx - pointer.x;
          const dy = gy - pointer.y;
          const distSq = dx * dx + dy * dy;
          const radius = 110;
          if (distSq > 1 && distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            const force = (1 - dist / radius) * 16;
            drawX += (dx / dist) * force;
            drawY += (dy / dist) * force;
          }
        }

        // Classify warm skin/cream highlights vs sage clothing/chair
        const isWarmTone = r > b + 16 && r > 105;
        if (isWarmTone) {
          ctx.fillStyle = HALFTONE_PALETTE.peach;
          ctx.fillRect(drawX - halfScaled, drawY - halfScaled, scaledCell, scaledCell);
        } else {
          ctx.fillStyle = HALFTONE_PALETTE.sage;
          ctx.fillRect(drawX - halfScaled, drawY - halfScaled, scaledCell, scaledCell);

          // Loopsii signature tiny cream '+' / dot highlight inside sage cells
          const shimmer = reducedMotion
            ? 1
            : 0.75 + 0.25 * Math.sin(timeSec * 3.5 + gx * 0.1 + gy * 0.1);
          const dotSize = Math.max(1.4, gridStep * 0.22 * depthFactor * shimmer);
          ctx.fillStyle = HALFTONE_PALETTE.cream;
          ctx.fillRect(drawX - dotSize * 0.5, drawY - dotSize * 0.5, dotSize, dotSize);
        }
      }
    }
  }
}
