import aiService from "../services/ai.service.js";
import logger from "../utils/logger.js";

export const generateCodeStream = async (req, res) => {
  try {
    const { dsaType, prompt, language = "javascript" } = req.body || {};
    if (!dsaType || typeof dsaType !== "string" || !dsaType.trim()) {
      return res.status(400).json({
        success: false,
        error: "dsaType is required",
      });
    }

    const userId = req.result?._id || req.user?._id || null;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    const result = await aiService.streamDsaCode({
      dsaType,
      prompt,
      language,
      userId,
      onChunk: (chunkText) => {
        res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
      },
    });

    if (result.blocked) {
      res.write(`data: ${JSON.stringify({ text: result.refusalMessage })}\n\n`);
    }

    return res.end();
  } catch (error) {
    logger.error({ err: error, requestId: req?.id }, "Error generating DSA code");
    if (!res.headersSent) {
      return res.status(503).json({
        success: false,
        error: "AI service is temporarily unavailable.",
      });
    }
    res.write(
      `event: error\ndata: ${JSON.stringify({ error: "Failed to generate code" })}\n\n`,
    );
    return res.end();
  }
};

export default { generateCodeStream };
